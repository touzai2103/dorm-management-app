'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { fetchStudentMenuForOrder, serviceAccountEmail } from '@/utils/appsheet/client'
import { hasOtherOrder, readOrdersTableForCheck } from '@/utils/appsheet/orderSync'
import { enqueue, processWithRetry } from '@/utils/bento/sendQueue'
import { bentoTargetDate, isBentoOrderOpen } from '@/utils/bento/schedule'
import { checkBentoEligibility, getCurrentBentoStudent } from '@/utils/bento/student'
import { replaceOrder, type BentoOrderItem } from '@/utils/bento/orders'
import { isBentoEnabledFor } from '@/utils/bento/availability'
import { fetchClosures, fetchResidence } from '@/utils/closures/server'
import { isWholeDayClosed } from '@/utils/closures/rules'

export type BentoOrderResult =
  | { ok: true }
  | { ok: false; error: string; unavailableMenuIds?: string[] }

const MAX_QUANTITY_PER_MENU = 10

// 翌日分の注文を、渡された内容に置き換える（空なら取消）。
// 受付時間・名簿の状態・メニューの有効性・単価は、すべてサーバー側で確かめ直す。
export async function saveBentoOrder(
  requested: { menuId: string; quantity: number }[],
): Promise<BentoOrderResult> {
  if (!isBentoOrderOpen()) {
    return { ok: false, error: '受付時間外です。弁当の注文は18時から24時までです。' }
  }

  const admin = createAdminClient()
  const student = await getCurrentBentoStudent(admin)
  if (!student) return { ok: false, error: 'ログインし直してください。' }
  if (!(await isBentoEnabledFor(admin, student.id))) {
    return { ok: false, error: '弁当の注文は、現在このアプリでは受け付けていません。' }
  }

  const quantities = new Map<string, number>()
  for (const { menuId, quantity } of requested) {
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY_PER_MENU) {
      return { ok: false, error: `数量は0〜${MAX_QUANTITY_PER_MENU}で指定してください。` }
    }
    if (quantity > 0) quantities.set(menuId, (quantities.get(menuId) ?? 0) + quantity)
  }

  try {
    const targetDate = bentoTargetDate()
    // 閉寮の日は注文を受け付けない（閉寮が登録される前にした注文の取り消しだけはできる）
    if (quantities.size > 0) {
      const [closures, residence] = await Promise.all([fetchClosures(admin, targetDate, targetDate), fetchResidence(admin, student.id)])
      if (isWholeDayClosed(closures, residence, targetDate)) {
        return { ok: false, error: '閉寮のため、この日の弁当は注文できません。' }
      }
    }
    const [eligibility, ordersTable] = await Promise.all([
      checkBentoEligibility(student),
      readOrdersTableForCheck(),
    ])
    if (!eligibility.ok) return { ok: false, error: eligibility.reason }

    // タブレット（AppSheet）からすでに注文している場合は、二重注文にならないよう受け付けない
    if (hasOtherOrder(ordersTable, eligibility.appsheetStudent.id, targetDate, serviceAccountEmail())) {
      return {
        ok: false,
        error: '明日の弁当は、すでにタブレットから注文されています。変更・取消は寮の管理者に連絡してください。',
      }
    }

    let items: BentoOrderItem[] = []
    if (quantities.size > 0) {
      // 送信直前にメニューを確かめ、無効になったメニューは受け付けない（読み取りの上限対策で20秒だけ覚えたものを使う）
      const menu = new Map((await fetchStudentMenuForOrder()).map(m => [m.id, m]))
      const unavailable = [...quantities.keys()].filter(id => !menu.has(id))
      if (unavailable.length > 0) {
        return {
          ok: false,
          error: '注文できなくなったメニューがあります。選び直してください。',
          unavailableMenuIds: unavailable,
        }
      }
      items = [...quantities].map(([menuId, quantity]) => ({
        menuId,
        quantity,
        unitPrice: menu.get(menuId)!.studentPrice!,
      }))
    }

    await replaceOrder(admin, student.id, targetDate, items)
    await enqueue(admin, student.id, targetDate)

    // AppSheet への送信は、生徒に結果を返したあとで行う（生徒を待たせない。失敗は管理者画面で再送できる）
    const studentId = student.id
    after(async () => {
      try {
        await processWithRetry(createAdminClient(), studentId, targetDate)
      } catch (e) {
        console.error('[saveBentoOrder] send error:', e)
      }
    })
  } catch (e) {
    console.error('[saveBentoOrder]', e)
    return { ok: false, error: '注文を保存できませんでした。時間をおいてもう一度お試しください。' }
  }

  revalidatePath('/')
  revalidatePath('/bento')
  return { ok: true }
}
