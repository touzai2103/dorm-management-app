'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { isAdmin } from '@/utils/isAdmin'
import { fetchAppSheetStudents } from '@/utils/appsheet/client'
import { syncRooms } from '@/utils/appsheet/roomSync'
import { retryUnsent } from '@/utils/bento/sendQueue'
import { isMissing } from '@/utils/closures/server'
import type { BentoMode } from '@/utils/bento/availability'

export type BentoActionState = { error?: string } | null

async function checkAdmin(): Promise<boolean> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  return isAdmin(user.id)
}

// 管理者が候補から選んで1人ずつ紐づける。
// mode='change' は紐づけ済みの生徒の紐づけ先を変更する（自動紐づけが誤っていた場合）。
// 自動紐づけは画面を開くたびに走るため、誤りは「解除」ではなく正しい相手への「変更」で直す。
export async function linkStudentManually(
  studentId: string,
  appsheetId: string,
  mode: 'link' | 'change' = 'link',
): Promise<BentoActionState> {
  if (!(await checkAdmin())) return { error: '権限がありません' }
  if (!studentId || !appsheetId) return { error: '名簿から生徒を選んでください' }

  const admin = createAdminClient()

  let appsheetStudents
  try {
    appsheetStudents = await fetchAppSheetStudents()
  } catch (e) {
    console.error('[linkStudentManually] AppSheet read error:', e)
    return { error: '弁当注文アプリの名簿を読み込めませんでした。' }
  }
  const target = appsheetStudents.find(s => s.id === appsheetId)
  if (!target || !target.isEnrolled) return { error: '名簿で在籍中の生徒ではありません' }

  const { data: existing, error: existingError } = await admin
    .from('students')
    .select('id')
    .eq('appsheet_id', appsheetId)
    .limit(1)
  if (existingError) return { error: '保存に失敗しました。もう一度お試しください。' }
  if (existing && existing.length > 0) return { error: 'この名簿の生徒は、すでに別の生徒と照合されています' }

  let query = admin
    .from('students')
    .update({ appsheet_id: appsheetId })
    .eq('id', studentId)
  query = mode === 'link' ? query.is('appsheet_id', null) : query.not('appsheet_id', 'is', null)
  const { data: updated, error } = await query.select('id')
  if (error) {
    console.error('[linkStudentManually] update error:', JSON.stringify(error))
    return { error: '保存に失敗しました。もう一度お試しください。' }
  }
  if (!updated || updated.length === 0) {
    return { error: '照合の状態が変わっています。画面を更新してください。' }
  }

  // 照合できた相手の部屋を取り込む（待たせない。失敗しても毎日の取り込みで入る）
  after(async () => {
    // 照合先を変えたときは、前の相手から取り込んだ部屋を「取り込み済み」のままにしない
    if (mode === 'change') await admin.from('students').update({ room_synced_at: null }).eq('id', studentId)
    await syncRooms(admin, studentId)
  })

  revalidatePath('/admin/bento')
  return null
}

// 紐づけの解除（AppSheetで在籍でなくなった生徒向け）
export async function unlinkStudent(studentId: string): Promise<BentoActionState> {
  if (!(await checkAdmin())) return { error: '権限がありません' }

  const admin = createAdminClient()
  const { error } = await admin
    .from('students')
    .update({ appsheet_id: null })
    .eq('id', studentId)
  if (error) {
    console.error('[unlinkStudent] update error:', JSON.stringify(error))
    return { error: '取り消しに失敗しました。もう一度お試しください。' }
  }
  // 名簿とつながらなくなったので、部屋は詳細画面で直せるようにする（値は残す）。列がまだないときは何もしない
  const { error: roomError } = await admin.from('students').update({ room_synced_at: null }).eq('id', studentId)
  if (roomError && !isMissing(roomError)) console.error('[unlinkStudent] room update error:', JSON.stringify(roomError))

  revalidatePath('/admin/bento')
  return null
}

// AppSheetへ送れていない弁当注文をまとめて送り直す
export async function retryBentoSends(): Promise<BentoActionState & { message?: string }> {
  if (!(await checkAdmin())) return { error: '権限がありません' }
  try {
    const { succeeded, failed } = await retryUnsent(createAdminClient())
    revalidatePath('/admin/bento')
    revalidatePath('/admin')
    return failed > 0
      ? { error: `${succeeded}件を送信しました。${failed}件はまだ送れていません。` }
      : { message: `${succeeded}件を送信しました。` }
  } catch (e) {
    console.error('[retryBentoSends]', e)
    return { error: '再送に失敗しました。時間をおいてもう一度お試しください。' }
  }
}

// 弁当注文の公開設定を変える（off / selected / all）
export async function setBentoMode(mode: BentoMode): Promise<BentoActionState> {
  if (!(await checkAdmin())) return { error: '権限がありません' }
  if (!['off', 'selected', 'all'].includes(mode)) return { error: '設定の値が正しくありません' }

  const { error } = await createAdminClient()
    .from('bento_settings')
    .upsert({ id: 1, mode, updated_at: new Date().toISOString() })
  if (error) {
    console.error('[setBentoMode]', JSON.stringify(error))
    return { error: '設定を保存できませんでした。もう一度お試しください。' }
  }
  revalidatePath('/admin/bento')
  revalidatePath('/')
  return null
}

// 「選んだ生徒だけ」のときに注文できる生徒を切り替える
export async function setStudentBentoEnabled(studentId: string, enabled: boolean): Promise<BentoActionState> {
  if (!(await checkAdmin())) return { error: '権限がありません' }

  const admin = createAdminClient()
  const { error } = enabled
    ? await admin.from('bento_enabled_students').upsert({ student_id: studentId })
    : await admin.from('bento_enabled_students').delete().eq('student_id', studentId)
  if (error) {
    console.error('[setStudentBentoEnabled]', JSON.stringify(error))
    return { error: '設定を保存できませんでした。もう一度お試しください。' }
  }
  revalidatePath('/admin/bento')
  return null
}
