// 閉寮の決まり。画面とサーバー、食事・当直・弁当のすべてで、この判断を使う。
//
// ・食事は1食ごとに止まる
// ・当直の夜は、その日の夕食と翌日の朝食が両方止まる夜だけ閉寮とする
// ・弁当は、朝食も夕食も止まる日だけ止める（閉める日・開ける日は注文できる）
// ・期間が重なっているときは、どれか1つでも閉まっていれば閉寮とする

import { DUTY_TEACHER_CLUB } from '@/utils/duty/constants'

export type ClosureDorm = 'joshi' | 'um' | 'nihongi'
export type Meal = 'breakfast' | 'dinner'

export const CLOSURE_DORMS: { code: ClosureDorm; label: string }[] = [
  { code: 'joshi', label: '女子寮' },
  { code: 'um', label: 'コーポUM' },
  { code: 'nihongi', label: 'コーポ二本木' },
]

export function closureDormLabel(code: string): string {
  return CLOSURE_DORMS.find(d => d.code === code)?.label ?? code
}

export function isClosureDorm(value: unknown): value is ClosureDorm {
  return CLOSURE_DORMS.some(d => d.code === value)
}

export type ClosurePeriod = {
  dorms: ClosureDorm[]
  close_date: string
  close_breakfast: boolean // 閉める日の朝食を出す
  open_date: string
  open_breakfast: boolean // 開ける日の朝食から出す（false なら夕食から）
}

export type Closure = ClosurePeriod & { id: string; name: string }

// 生徒の住む場所。男子寮でどちらの建物か分からない人と先生は 'male'（両方閉まるときだけ止まる）
export type Residence = ClosureDorm | 'male'

// 先生には部屋を登録しないので、以前の建物の値が残っていても使わない（club を渡せないところでは fetchBuildings が先生を除く）
export function residenceOf(dormitory: string | null | undefined, building: string | null | undefined, club?: string | null): Residence {
  if (dormitory === '女子寮') return 'joshi'
  if (club === DUTY_TEACHER_CLUB) return 'male'
  return building === 'um' || building === 'nihongi' ? building : 'male'
}

function shiftDate(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

// 1食を並べて比べられる形にする（日付のあとに、朝食は0・夕食は1）
function slot(date: string, meal: Meal): string {
  return `${date}${meal === 'breakfast' ? 0 : 1}`
}

// 閉まっている最初の食事と、開いてから最初に出す食事
function firstClosed(c: ClosurePeriod): string {
  return slot(c.close_date, c.close_breakfast ? 'dinner' : 'breakfast')
}
function firstOpen(c: ClosurePeriod): string {
  return slot(c.open_date, c.open_breakfast ? 'breakfast' : 'dinner')
}

export function isValidPeriod(c: ClosurePeriod): boolean {
  return firstClosed(c) < firstOpen(c)
}

function closuresAt<T extends ClosurePeriod>(closures: T[], dorm: ClosureDorm, date: string, meal: Meal): T[] {
  const s = slot(date, meal)
  return closures.filter(c => c.dorms.includes(dorm) && firstClosed(c) <= s && s < firstOpen(c))
}

export function isMealClosed(closures: ClosurePeriod[], who: Residence, date: string, meal: Meal): boolean {
  if (who === 'male') return isMealClosed(closures, 'um', date, meal) && isMealClosed(closures, 'nihongi', date, meal)
  return closuresAt(closures, who, date, meal).length > 0
}

// その日に止まる食事に付いている閉寮の名前（重なっていれば最初のもの）。止まらない日は null
export function closureNameOn(closures: Closure[], who: Residence, date: string): string | null {
  for (const meal of ['breakfast', 'dinner'] as const) {
    if (!isMealClosed(closures, who, date, meal)) continue
    return closuresAt(closures, who === 'male' ? 'um' : who, date, meal)[0]?.name ?? null
  }
  return null
}

// 朝食も夕食も止まる日か（弁当を止める日）
export function isWholeDayClosed(closures: ClosurePeriod[], who: Residence, date: string): boolean {
  return isMealClosed(closures, who, date, 'breakfast') && isMealClosed(closures, who, date, 'dinner')
}

// 当直の要らない夜か（date は泊まる夜の日付）
export function isNightClosed(closures: ClosurePeriod[], dorm: ClosureDorm, date: string): boolean {
  return isMealClosed(closures, dorm, date, 'dinner') && isMealClosed(closures, dorm, shiftDate(date, 1), 'breakfast')
}

// ---- 1つの期間で止まる範囲（登録する前の確認と、一覧の表示に使う）----

export type Range = { from: string; to: string }

export function mealRange(c: ClosurePeriod): { from: string; fromMeal: Meal; to: string; toMeal: Meal } {
  return {
    from: c.close_date,
    fromMeal: c.close_breakfast ? 'dinner' : 'breakfast',
    to: c.open_breakfast ? shiftDate(c.open_date, -1) : c.open_date,
    toMeal: c.open_breakfast ? 'dinner' : 'breakfast',
  }
}

// 止まる当直の夜。閉める日の夜から、開ける日の前の夜まで（開ける日の朝食を出すなら、その前の夜は当直が要る）
export function nightRange(c: ClosurePeriod): Range | null {
  if (!c.dorms.some(d => d !== 'joshi')) return null
  const to = shiftDate(c.open_date, c.open_breakfast ? -2 : -1)
  return c.close_date <= to ? { from: c.close_date, to } : null
}

export function bentoRange(c: ClosurePeriod): Range | null {
  const from = c.close_breakfast ? shiftDate(c.close_date, 1) : c.close_date
  const to = shiftDate(c.open_date, -1)
  return from <= to ? { from, to } : null
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

// 12/29（火）
export function formatClosureDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return `${m}/${d}（${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}）`
}

export function mealLabel(meal: Meal): string {
  return meal === 'breakfast' ? '朝食' : '夕食'
}

// 12/29（火）夕食 〜 1/4（月）朝食
export function formatMealRange(c: ClosurePeriod): string {
  const r = mealRange(c)
  return `${formatClosureDate(r.from)}${mealLabel(r.fromMeal)} 〜 ${formatClosureDate(r.to)}${mealLabel(r.toMeal)}`
}

export function formatRange(r: Range | null, suffix = ''): string {
  if (!r) return 'なし'
  const from = `${formatClosureDate(r.from)}${suffix}`
  return r.from === r.to ? from : `${from} 〜 ${formatClosureDate(r.to)}${suffix}`
}
