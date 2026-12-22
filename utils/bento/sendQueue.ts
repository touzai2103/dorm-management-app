// 弁当注文の AppSheet への送信待ちを管理する（bento_sync_queue）。サーバー専用。
//
// 流れ:
//   1. 注文・変更・取消のたびに enqueue() で「送信待ち」にする
//   2. processQueueItem() が送信中の印をつけてから AppSheet に反映する（同時に2つ走らないように）
//   3. 成功したら done、失敗したら failed にする。送信中に注文が変わっていたら、もう一度送る
// 失敗したものは、管理者が管理画面の「弁当」の再送ボタンで送り直す。

import type { SupabaseClient } from '@supabase/supabase-js'
import { syncOrderToAppSheet } from '@/utils/appsheet/orderSync'

// 送信中のまま止まったもの（サーバーが途中で止まった等）は、この時間が過ぎたら取り直してよい
const STALE_SENDING_MS = 2 * 60 * 1000
const MAX_RERUNS = 3

export type QueueItem = {
  student_id: string
  order_date: string
  status: 'pending' | 'sending' | 'done' | 'failed'
  attempts: number
  last_error: string | null
  requested_at: string
  updated_at: string
}

export async function enqueue(admin: SupabaseClient, studentId: string, orderDate: string) {
  const now = new Date().toISOString()
  const { error } = await admin.from('bento_sync_queue').upsert({
    student_id: studentId,
    order_date: orderDate,
    status: 'pending',
    last_error: null,
    requested_at: now,
    updated_at: now,
  })
  if (error) throw new Error(`送信待ちの登録に失敗しました: ${error.message}`)
}

// 送信中の印をつける。ほかの処理がすでに送信中なら null
async function claim(admin: SupabaseClient, studentId: string, orderDate: string): Promise<QueueItem | null> {
  const staleBefore = new Date(Date.now() - STALE_SENDING_MS).toISOString()
  const { data, error } = await admin
    .from('bento_sync_queue')
    .update({ status: 'sending', updated_at: new Date().toISOString() })
    .eq('student_id', studentId)
    .eq('order_date', orderDate)
    .or(`status.in.(pending,failed),and(status.eq.sending,updated_at.lt."${staleBefore}")`)
    .select()
  if (error) throw new Error(`送信待ちの取得に失敗しました: ${error.message}`)
  return (data?.[0] as QueueItem | undefined) ?? null
}

async function markOrders(
  admin: SupabaseClient,
  studentId: string,
  orderDate: string,
  values: Record<string, unknown>,
) {
  await admin
    .from('bento_orders')
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq('student_id', studentId)
    .eq('order_date', orderDate)
    .neq('status', 'cancelled')
}

// 1人1日分の注文を AppSheet に送る。成功したら true
export async function processQueueItem(
  admin: SupabaseClient,
  studentId: string,
  orderDate: string,
): Promise<boolean> {
  for (let run = 0; run < MAX_RERUNS; run++) {
    const item = await claim(admin, studentId, orderDate)
    if (!item) return false

    try {
      const result = await syncOrderToAppSheet(admin, studentId, orderDate)

      // 送信中に注文が変わっていなければ完了にする（変わっていたら pending に戻してもう一度送る）
      const { data: finished } = await admin
        .from('bento_sync_queue')
        .update({ status: 'done', last_error: null, attempts: 0, updated_at: new Date().toISOString() })
        .eq('student_id', studentId)
        .eq('order_date', orderDate)
        .eq('requested_at', item.requested_at)
        .select('student_id')

      if (finished && finished.length > 0) {
        // 送った内容を注文の行に控える
        const { data: rows } = await admin
          .from('bento_orders')
          .select('id, menu_item')
          .eq('student_id', studentId)
          .eq('order_date', orderDate)
          .neq('status', 'cancelled')
        for (const row of rows ?? []) {
          await admin
            .from('bento_orders')
            .update({
              status: 'sent',
              appsheet_order_id: result.appsheetOrderId,
              appsheet_detail_id: result.detailIdsByMenu[row.menu_item] ?? null,
              error_message: null,
              updated_at: new Date().toISOString(),
            })
            .eq('id', row.id)
        }
        return true
      }

      await admin
        .from('bento_sync_queue')
        .update({ status: 'pending', updated_at: new Date().toISOString() })
        .eq('student_id', studentId)
        .eq('order_date', orderDate)
        .eq('status', 'sending')
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      console.error('[bento sendQueue] sync failed:', studentId, orderDate, message)
      await admin
        .from('bento_sync_queue')
        .update({
          status: 'failed',
          attempts: item.attempts + 1,
          last_error: message,
          updated_at: new Date().toISOString(),
        })
        .eq('student_id', studentId)
        .eq('order_date', orderDate)
      await markOrders(admin, studentId, orderDate, { status: 'failed', error_message: message })
      return false
    }
  }
  return false
}

// 注文直後の送信。失敗したら間をあけて数回やり直す（読み取り回数の上限に当たったときに備えて長めに待つ）。
// 送れたら、ほかに送れずに残っている注文も少しずつ送る（18時台の集中で失敗したものを自然に解消するため）
export async function processWithRetry(admin: SupabaseClient, studentId: string, orderDate: string) {
  // 回数の上限は1分ごとに元に戻るので、最後は60秒あける（生徒には先に返事をしているので、待っても影響しない）
  const waits = [0, 3000, 10000, 30000, 60000]
  for (const wait of waits) {
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
    if (await processQueueItem(admin, studentId, orderDate)) {
      await drainQueue(admin, 3)
      return
    }
    // ほかの処理が送信中、またはもう送れているなら任せる
    const { data } = await admin
      .from('bento_sync_queue')
      .select('status')
      .eq('student_id', studentId)
      .eq('order_date', orderDate)
      .maybeSingle()
    if (!data || data.status === 'done' || data.status === 'sending') return
  }
}

// 送れずに残っている注文を古い順に最大 limit 件送る。1件でも失敗したらそこでやめる（上限に当たっている可能性が高いため）
export async function drainQueue(admin: SupabaseClient, limit: number) {
  const { data } = await admin
    .from('bento_sync_queue')
    .select('student_id, order_date')
    .in('status', ['pending', 'failed'])
    .order('requested_at', { ascending: true })
    .limit(limit)
  for (const item of data ?? []) {
    if (!(await processQueueItem(admin, item.student_id, item.order_date))) return
  }
}

// 送れていないもの（失敗・送信待ちのまま止まっているもの）
export async function fetchUnsentItems(admin: SupabaseClient): Promise<QueueItem[]> {
  const { data, error } = await admin
    .from('bento_sync_queue')
    .select('*')
    .neq('status', 'done')
    .order('order_date', { ascending: false })
  if (error) throw new Error(`送信待ちの取得に失敗しました: ${error.message}`)
  return (data ?? []) as QueueItem[]
}

// 送れていないものをまとめて送り直す（直近に登録されたばかりで送信中のものは除く）
export async function retryUnsent(admin: SupabaseClient): Promise<{ succeeded: number; failed: number }> {
  const items = await fetchUnsentItems(admin)
  let succeeded = 0
  let failed = 0
  for (const item of items) {
    if (await processQueueItem(admin, item.student_id, item.order_date)) succeeded++
    else failed++
  }
  return { succeeded, failed }
}
