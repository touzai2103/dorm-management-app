// 先生が自分で当直を記録・取り消しできる期間の決まり（画面とサーバーで同じものを使う）
//
// ・今月の今日までの日
// ・翌月の3日までは前の月の日も（月末の押し忘れを拾うため）
// ・未来の日、締めた月は不可（直すのは管理者）
// ・今日（今夜）の分は正午から。0時過ぎや翌朝に、昨夜の分を間違えて今日の行に記録しないため

import { PREV_MONTH_GRACE_DAYS } from './constants'
import { addMonths, dayOf, monthOf } from './dates'

// 先生が記録できる月（新しい順）。締めた月はこのあと除く
export function teacherOpenMonths(today: string): string[] {
  const current = monthOf(today)
  return dayOf(today) <= PREV_MONTH_GRACE_DAYS ? [current, addMonths(current, -1)] : [current]
}

// 今日の分を記録できるようになる時刻（日本時間）
export const TONIGHT_OPENS_HOUR = 12

// 締められるのは終わった月だけ（途中で締めると、残りの日を先生が記録できなくなる）
export function canCloseMonth(month: string, today: string): boolean {
  return month < monthOf(today)
}

export function canTeacherEdit(
  date: string,
  today: string,
  closedMonths: ReadonlySet<string>,
  hour: number,
): boolean {
  if (date > today) return false
  if (date === today && hour < TONIGHT_OPENS_HOUR) return false
  const month = monthOf(date)
  if (closedMonths.has(month)) return false
  return teacherOpenMonths(today).includes(month)
}
