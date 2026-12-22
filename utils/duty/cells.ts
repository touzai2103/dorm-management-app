// 当直の記録を、日付ごと・寮ごとのマスにまとめる（画面とサーバーで共通）

import { DUTY_DORMS, type DutyDorm } from './constants'
import { isNightClosed, type ClosurePeriod } from '@/utils/closures/rules'

type RecordLike = { id: string; duty_date: string; dorm: DutyDorm; teacher_student_id: string; teacher_name: string }

export type DutyCell = { recordId: string; teacherId: string; teacherName: string } | null
export type DutyDayCellMap = Record<DutyDorm, DutyCell>

export function emptyDay(): DutyDayCellMap {
  return { um: null, nihongi: null }
}

export function buildCells(records: RecordLike[]): Record<string, DutyDayCellMap> {
  const byDate: Record<string, DutyDayCellMap> = {}
  for (const r of records) {
    const day = (byDate[r.duty_date] ??= emptyDay())
    day[r.dorm] = { recordId: r.id, teacherId: r.teacher_student_id, teacherName: r.teacher_name }
  }
  return byDate
}

// 記録のない日・寮。だれが見ても同じになるよう、自分がもう一方の寮で記録した日の空きも数える。
// 閉寮で当直の要らない夜は数えない
export function listMissing(
  cells: Record<string, DutyDayCellMap>,
  dates: string[],
  closures: ClosurePeriod[],
): { date: string; dorm: DutyDorm }[] {
  return dates.flatMap(date =>
    DUTY_DORMS
      .filter(({ code }) => !cells[date]?.[code] && !isNightClosed(closures, code, date))
      .map(({ code }) => ({ date, dorm: code })),
  )
}

export function countMissing(cells: Record<string, DutyDayCellMap>, dates: string[], closures: ClosurePeriod[]): number {
  return listMissing(cells, dates, closures).length
}
