// 当直で使う日付の計算（日本時間）。日付は 'YYYY-MM-DD'、月は 'YYYY-MM' の文字列で扱う。

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

export function jstToday(): string {
  const jst = new Date(Date.now() + 9 * 60 * 60 * 1000)
  return jst.toISOString().split('T')[0]
}

// 日本時間の今の時（0〜23）
export function jstHour(): number {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCHours()
}

export function monthOf(date: string): string {
  return date.slice(0, 7)
}

export function isMonth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1 + n, 1))
  return dt.toISOString().slice(0, 7)
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export function datesOfMonth(month: string): string[] {
  return Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
}

export function firstDate(month: string): string {
  return `${month}-01`
}

export function lastDate(month: string): string {
  return `${month}-${String(daysInMonth(month)).padStart(2, '0')}`
}

export function weekdayOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
}

export function dayOf(date: string): number {
  return Number(date.slice(8, 10))
}

// 12/21（日）
export function formatMonthDay(date: string): string {
  const [, m, d] = date.split('-').map(Number)
  return `${m}/${d}（${weekdayOf(date)}）`
}

// 2026年12月
export function formatMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${y}年${m}月`
}

// 印刷する紙の期間：R8年12月1日〜12月31日分（令和の年で書く）
export function formatWarekiPeriod(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `R${y - 2018}年${m}月1日〜${m}月${daysInMonth(month)}日分`
}

// 土曜は青、日曜は赤（カレンダーの慣習）
export function weekdayColor(date: string): string {
  const w = weekdayOf(date)
  return w === '土' ? 'text-blue-500' : w === '日' ? 'text-red-500' : 'text-gray-500'
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
