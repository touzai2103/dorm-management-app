// 生徒画面に出す弁当の注文履歴を、AppSheet の「注文」「注文詳細」から読む。サーバー専用。
// 管理者が AppSheet で直した注文や、タブレットからの注文もそのまま表示できるよう、AppSheet を正とする。
// 表示用なので、読み取り回数の上限対策として60秒だけキャッシュする（書き込み時は orderSync が毎回読み直す）。

import { cached, serviceAccountEmail } from './client'
import { readOrderTables } from './orderSync'

const readOrderTablesForDisplay = cached(60 * 1000, readOrderTables)

export type AppSheetDayOrder = {
  date: string // 'YYYY-MM-DD'
  items: { menuId: string; name: string; quantity: number; unitPrice: number }[]
  total: number
  fromThisApp: boolean // 寮アプリから入った注文か（false ならタブレットなど）
}

function toIsoDate(value: string): string | null {
  const m = value.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/)
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null
}

function toNumber(value: string): number {
  const n = Number(value.replace(/[,¥円\s]/g, ''))
  return Number.isFinite(n) ? n : 0
}

// fromDate〜toDate（'YYYY-MM-DD'）の、その生徒の注文を日付ごとにまとめて返す（新しい日付順）
export async function fetchStudentOrdersFromAppSheet(
  appsheetStudentId: string,
  fromDate: string,
  toDate: string,
): Promise<AppSheetDayOrder[]> {
  const { orders, details } = await readOrderTablesForDisplay()
  const ownEmail = serviceAccountEmail()

  const orderRows = orders.rows
    .filter(r => r['ID生徒'] === appsheetStudentId)
    .map(r => ({ id: r['ID注文'], date: toIsoDate(r['注文対象日']), fromThisApp: r['作成者'] === ownEmail }))
    .filter((o): o is { id: string; date: string; fromThisApp: boolean } => !!o.date && o.date >= fromDate && o.date <= toDate)

  const detailsByOrder = new Map<string, AppSheetDayOrder['items']>()
  const orderIds = new Set(orderRows.map(o => o.id))
  for (const d of details.rows) {
    if (!orderIds.has(d['ID注文'])) continue
    const items = detailsByOrder.get(d['ID注文']) ?? []
    items.push({
      menuId: d['IDメニュー'],
      name: d['メニュー名'],
      quantity: toNumber(d['数量']),
      unitPrice: toNumber(d['適用単価']),
    })
    detailsByOrder.set(d['ID注文'], items)
  }

  // 同じ日に複数の注文（例: タブレットとアプリ）があればまとめる。注文詳細のない注文は AppSheet にも表示されないので除く
  const byDate = new Map<string, AppSheetDayOrder>()
  for (const o of orderRows) {
    const items = detailsByOrder.get(o.id) ?? []
    if (items.length === 0) continue
    const day = byDate.get(o.date) ?? { date: o.date, items: [], total: 0, fromThisApp: true }
    day.items.push(...items)
    day.total += items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0)
    day.fromThisApp = day.fromThisApp && o.fromThisApp
    byDate.set(o.date, day)
  }
  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date))
}

export type AppSheetOrderLine = {
  appsheetStudentId: string
  menuId: string
  name: string
  quantity: number
}

// その日（'YYYY-MM-DD'）の全員分の注文を、注文詳細の1行ずつで返す（管理画面の今日の弁当のまとめ用）
export async function fetchDayOrderLinesFromAppSheet(date: string): Promise<AppSheetOrderLine[]> {
  const { orders, details } = await readOrderTablesForDisplay()

  const studentByOrder = new Map<string, string>()
  for (const r of orders.rows) {
    if (r['ID注文'] && r['ID生徒'] && toIsoDate(r['注文対象日']) === date) studentByOrder.set(r['ID注文'], r['ID生徒'])
  }

  const lines: AppSheetOrderLine[] = []
  for (const d of details.rows) {
    const studentId = studentByOrder.get(d['ID注文'])
    const quantity = toNumber(d['数量'])
    if (!studentId || quantity <= 0) continue
    lines.push({ appsheetStudentId: studentId, menuId: d['IDメニュー'], name: d['メニュー名'], quantity })
  }
  return lines
}
