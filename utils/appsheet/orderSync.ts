// 寮アプリの弁当注文（1人1日分）を AppSheet の「注文」「注文詳細」シートに反映する。サーバー専用。
//
// 寮アプリの注文の今の内容に AppSheet 側をそろえる（何度実行しても同じ結果になる）:
//   ・注文が空（取消）なら、寮アプリが作った「注文」行とその「注文詳細」行を削除する
//   ・注文があれば「注文」行を1つだけ用意し（なければ作り、あれば総計を更新）、
//     「注文詳細」はメニューごとに1行になるよう、足す・数量を更新する・消す
// 寮アプリが作った行は「作成者」がサービスアカウントのメールアドレスであることで見分ける。
// 「注文」行は「注文詳細」がないと AppSheet に表示されないため、必ず両方を書く。

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  cachedWithFallback,
  ORDER_CHECK_WAIT_MS,
  fetchAppSheetClubsCached,
  fetchAppSheetMenuCached,
  fetchAppSheetStudentsCached,
  fetchHolidayDates,
  serviceAccountEmail,
} from './client'
import {
  deleteRowsById,
  insertRow,
  newAppSheetId,
  readTable,
  requireColumns,
  rowIndexesWhere,
  toSheetDate,
  toSheetDateTime,
  updateRowById,
  verifyRows,
  type SheetTable,
} from './sheetTable'
import { fetchActiveOrder } from '@/utils/bento/orders'
import { gradeFromEnrollmentYear } from '@/utils/bento/schedule'

const ORDER_COLUMNS = ['ID注文', 'ID生徒', '作成日時', '編集日時', '作成者', '注文対象日', '注文対象月', '注文者名', '所属寮', '学年', '部活', '総計']
const DETAIL_COLUMNS = ['ID注文詳細', 'ID注文', 'IDメニュー', '注文者名', '作成日時', '編集日時', '作成者', '注文対象日', '注文対象月', '祝日判定フラグ', 'メニュー名', '数量', '適用単価', '小計（税込）']

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} が設定されていません`)
  return value
}

// 注文を受け付ける直前の「タブレットからすでに注文しているか」の確認用（app/actions/bentoOrder.ts）。
// 受付開始直後に注文が集中しても読み取りの上限に当たらないよう、サーバー1台あたり20秒だけ覚えておく。
// 上限に当たって読めないときは、前に読めた内容で確かめる（cachedWithFallback）。
// そのため、タブレットで注文した直後に寮アプリからも注文すると、二重注文を見逃すことがある（まれなので許す）
export const readOrdersTableForCheck = cachedWithFallback(20 * 1000, ORDER_CHECK_WAIT_MS, async () => {
  const orders = await readTable(requireEnv('APPSHEET_SHEET_ID_ORDERS'), '注文')
  requireColumns(orders, ORDER_COLUMNS)
  return orders
})

export async function readOrderTables(): Promise<{ orders: SheetTable; details: SheetTable }> {
  const [orders, details] = await Promise.all([
    readTable(requireEnv('APPSHEET_SHEET_ID_ORDERS'), '注文'),
    readTable(requireEnv('APPSHEET_SHEET_ID_ORDER_DETAILS'), '注文詳細'),
  ])
  requireColumns(orders, ORDER_COLUMNS)
  requireColumns(details, DETAIL_COLUMNS)
  return { orders, details }
}

// AppSheet の「注文対象日」は 'YYYY/MM/DD'
function sheetDate(dateStr: string): string {
  return dateStr.replace(/-/g, '/')
}

// 同じ生徒・同じ日に、寮アプリ以外（タブレットなど）から入った注文があるか
export function hasOtherOrder(
  orders: SheetTable,
  appsheetStudentId: string,
  orderDate: string,
  ownEmail: string,
): boolean {
  return orders.rows.some(r =>
    r['ID生徒'] === appsheetStudentId &&
    r['注文対象日'] === sheetDate(orderDate) &&
    r['作成者'] !== ownEmail,
  )
}

export type SyncResult = { appsheetOrderId: string | null; detailIdsByMenu: Record<string, string> }

export async function syncOrderToAppSheet(
  admin: SupabaseClient,
  studentId: string,
  orderDate: string,
): Promise<SyncResult> {
  const { data: student, error } = await admin
    .from('students')
    .select('appsheet_id')
    .eq('id', studentId)
    .single()
  if (error || !student?.appsheet_id) throw new Error('生徒が弁当の名簿と照合されていません')

  const ownEmail = serviceAccountEmail()
  const [active, { orders, details }] = await Promise.all([
    fetchActiveOrder(admin, studentId, orderDate),
    readOrderTables(),
  ])

  // 寮アプリが作ったこの生徒・この日の「注文」行（通常は0か1行）
  const ownOrders = orders.rows.filter(r =>
    r['ID生徒'] === student.appsheet_id &&
    r['注文対象日'] === sheetDate(orderDate) &&
    r['作成者'] === ownEmail,
  )

  // これから触る行（寮アプリの注文行とその注文詳細）が読み込んだ位置のままかを、シートごとに1回で確かめる。
  // 以降の更新・削除は手元の表を同じように動かすため、行ごとの確認はしない（読み取り回数の上限対策）
  const ownOrderIds = ownOrders.map(o => o['ID注文'])
  await Promise.all([
    verifyRows(orders, rowIndexesWhere(orders, 'ID注文', ownOrderIds)),
    verifyRows(details, rowIndexesWhere(details, 'ID注文', ownOrderIds)),
  ])
  const verified = { verified: true }

  // 取消：注文詳細 → 注文 の順に消す
  if (active.length === 0) {
    await deleteRowsById(details, 'ID注文', ownOrderIds, verified)
    await deleteRowsById(orders, 'ID注文', ownOrderIds, verified)
    return { appsheetOrderId: null, detailIdsByMenu: {} }
  }

  const [appsheetStudents, clubs, menu, holidays] = await Promise.all([
    fetchAppSheetStudentsCached(),
    fetchAppSheetClubsCached(),
    fetchAppSheetMenuCached(),
    fetchHolidayDates(),
  ])
  const appsheetStudent = appsheetStudents.find(s => s.id === student.appsheet_id)
  if (!appsheetStudent) throw new Error('名簿に生徒が見つかりません')
  const clubName = clubs.find(c => c.id === appsheetStudent.clubId)?.name ?? ''
  const menuNames = new Map(menu.map(m => [m.id, m.name]))

  const now = toSheetDateTime()
  const month = orderDate.slice(0, 7).replace('-', '/')
  const total = active.reduce((sum, r) => sum + r.quantity * r.unit_price, 0)
  const grade = gradeFromEnrollmentYear(appsheetStudent.enrollmentYear)

  // 何かの理由で寮アプリの「注文」行が2つ以上あれば、1つに戻す
  const [keep, ...extras] = ownOrders
  if (extras.length > 0) {
    const extraIds = extras.map(o => o['ID注文'])
    await deleteRowsById(details, 'ID注文', extraIds, verified)
    await deleteRowsById(orders, 'ID注文', extraIds, verified)
  }

  const orderValues = {
    '編集日時': now,
    '注文者名': appsheetStudent.name,
    '所属寮': appsheetStudent.dormitory,
    '学年': grade,
    '部活': clubName,
    '総計': total,
  }

  let orderId: string
  if (keep) {
    orderId = keep['ID注文']
    await updateRowById(orders, 'ID注文', orderId, orderValues, verified)
  } else {
    orderId = newAppSheetId(new Set(orders.rows.map(r => r['ID注文'])))
    await insertRow(orders, {
      'ID注文': orderId,
      'ID生徒': appsheetStudent.id,
      '作成日時': now,
      '作成者': ownEmail,
      '注文対象日': toSheetDate(orderDate),
      '注文対象月': month,
      ...orderValues,
    })
  }

  // 注文詳細をメニューごとに1行へそろえる
  const existingDetails = details.rows.filter(r => r['ID注文'] === orderId)
  const keptByMenu = new Map<string, string>()
  const toDelete: string[] = []
  for (const d of existingDetails) {
    const wanted = active.some(a => a.menu_item === d['IDメニュー'])
    if (wanted && !keptByMenu.has(d['IDメニュー'])) keptByMenu.set(d['IDメニュー'], d['ID注文詳細'])
    else toDelete.push(d['ID注文詳細'])
  }
  await deleteRowsById(details, 'ID注文詳細', toDelete, verified)

  const detailIds = new Set(details.rows.map(r => r['ID注文詳細']))
  const detailIdsByMenu: Record<string, string> = {}
  for (const item of active) {
    const values = {
      '編集日時': now,
      '注文者名': appsheetStudent.name,
      '数量': item.quantity,
      '適用単価': item.unit_price,
      '小計（税込）': item.quantity * item.unit_price,
    }
    const existingId = keptByMenu.get(item.menu_item)
    if (existingId) {
      await updateRowById(details, 'ID注文詳細', existingId, values, verified)
      detailIdsByMenu[item.menu_item] = existingId
    } else {
      const detailId = newAppSheetId(detailIds)
      detailIds.add(detailId)
      await insertRow(details, {
        'ID注文詳細': detailId,
        'ID注文': orderId,
        'IDメニュー': item.menu_item,
        '作成日時': now,
        '作成者': ownEmail,
        '注文対象日': toSheetDate(orderDate),
        '注文対象月': month,
        '祝日判定フラグ': holidays.has(orderDate),
        'メニュー名': menuNames.get(item.menu_item) ?? '',
        ...values,
      })
      detailIdsByMenu[item.menu_item] = detailId
    }
  }

  return { appsheetOrderId: orderId, detailIdsByMenu }
}
