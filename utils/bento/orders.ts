// 寮アプリ側の弁当注文（bento_orders）の読み書き。サーバー専用。
//
// 1人の生徒の1日分の注文 ＝ 同じ order_group_id を持つ、取消されていない行の集まり（1行＝1メニュー）。
// 変更するときは、新しい内容の行を足してから古い行を cancelled にする（同じ order_group_id を引き継ぐ）。
// status: pending（AppSheetへ送信待ち）/ sent（送信済み）/ failed（送信失敗）/ cancelled（取消・変更で置き換え済み）

import type { SupabaseClient } from '@supabase/supabase-js'

export type BentoOrderRow = {
  id: string
  order_group_id: string
  student_id: string
  order_date: string
  menu_item: string
  quantity: number
  unit_price: number
  status: 'pending' | 'sent' | 'failed' | 'cancelled'
  created_at: string
}

export type BentoOrderItem = { menuId: string; quantity: number; unitPrice: number }

const COLUMNS = 'id, order_group_id, student_id, order_date, menu_item, quantity, unit_price, status, created_at'

export async function fetchActiveOrder(
  admin: SupabaseClient,
  studentId: string,
  orderDate: string,
): Promise<BentoOrderRow[]> {
  const { data, error } = await admin
    .from('bento_orders')
    .select(COLUMNS)
    .eq('student_id', studentId)
    .eq('order_date', orderDate)
    .neq('status', 'cancelled')
    .order('created_at', { ascending: true })
  if (error) throw new Error(`弁当注文の取得に失敗しました: ${error.message}`)
  return data ?? []
}

export async function fetchActiveOrdersBetween(
  admin: SupabaseClient,
  studentId: string,
  fromDate: string,
  toDate: string,
): Promise<BentoOrderRow[]> {
  const { data, error } = await admin
    .from('bento_orders')
    .select(COLUMNS)
    .eq('student_id', studentId)
    .gte('order_date', fromDate)
    .lte('order_date', toDate)
    .neq('status', 'cancelled')
    .order('order_date', { ascending: false })
    .order('created_at', { ascending: true })
  if (error) throw new Error(`弁当注文の取得に失敗しました: ${error.message}`)
  return data ?? []
}

export function summarize(rows: Pick<BentoOrderRow, 'quantity' | 'unit_price'>[]) {
  return {
    count: rows.reduce((sum, r) => sum + r.quantity, 0),
    total: rows.reduce((sum, r) => sum + r.quantity * r.unit_price, 0),
  }
}

// その日の注文を items の内容に置き換える（items が空なら取消）。
// 戻り値は新しい order_group_id（取消のときは null）
export async function replaceOrder(
  admin: SupabaseClient,
  studentId: string,
  orderDate: string,
  items: BentoOrderItem[],
): Promise<string | null> {
  const current = await fetchActiveOrder(admin, studentId, orderDate)
  const groupId = current[0]?.order_group_id ?? crypto.randomUUID()
  const now = new Date().toISOString()

  let insertedIds: string[] = []
  if (items.length > 0) {
    const { data, error } = await admin
      .from('bento_orders')
      .insert(items.map(item => ({
        order_group_id: groupId,
        student_id: studentId,
        order_date: orderDate,
        menu_item: item.menuId,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        status: 'pending',
      })))
      .select('id')
    if (error) throw new Error(`弁当注文の保存に失敗しました: ${error.message}`)
    insertedIds = (data ?? []).map(r => r.id as string)
  }

  if (current.length > 0) {
    const { error } = await admin
      .from('bento_orders')
      .update({ status: 'cancelled', updated_at: now })
      .in('id', current.map(r => r.id))
    if (error) {
      // 古い行を取り消せなかったときは、二重注文にならないよう今回足した行を取り消して元に戻す
      if (insertedIds.length > 0) {
        await admin.from('bento_orders').update({ status: 'cancelled', updated_at: now }).in('id', insertedIds)
      }
      throw new Error(`弁当注文の変更に失敗しました: ${error.message}`)
    }
  }

  return items.length > 0 ? groupId : null
}
