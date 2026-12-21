// 当直の記録を、日付ごと・寮ごとのマスにまとめる（画面とサーバーで共通）

import { DUTY_DORMS, type DutyDorm } from './constants'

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

// 記録のないマス（日付×寮）の数
// 記録のない日・寮の数。自分がどちらかの寮で記録した日は、もう一方を押せないので数えない
export function countMissing(cells: Record<string, DutyDayCellMap>, dates: string[], myId: string): number {
  let n = 0
  for (const date of dates) {
    const day = cells[date]
    if (DUTY_DORMS.some(({ code }) => day?.[code]?.teacherId === myId)) continue
    for (const { code } of DUTY_DORMS) {
      if (!day?.[code]) n++
    }
  }
  return n
}
