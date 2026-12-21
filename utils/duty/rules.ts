// 先生が自分で当直を記録・取り消しできる期間の決まり（画面とサーバーで同じものを使う）
//
// ・今月の今日までの日
// ・翌月の3日までは前の月の日も（月末の押し忘れを拾うため）
// ・未来の日、締めた月は不可（直すのは管理者）

import { PREV_MONTH_GRACE_DAYS } from './constants'
import { addMonths, dayOf, monthOf } from './dates'

// 先生が記録できる月（新しい順）。締めた月はこのあと除く
export function teacherOpenMonths(today: string): string[] {
  const current = monthOf(today)
  return dayOf(today) <= PREV_MONTH_GRACE_DAYS ? [current, addMonths(current, -1)] : [current]
}

export function canTeacherEdit(date: string, today: string, closedMonths: ReadonlySet<string>): boolean {
  if (date > today) return false
  const month = monthOf(date)
  if (closedMonths.has(month)) return false
  return teacherOpenMonths(today).includes(month)
}
