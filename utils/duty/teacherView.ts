// 先生の画面（ホームの今日の行・一覧の上の案内・当直のページ）に出す当直の情報（サーバー専用）

import type { SupabaseClient } from '@supabase/supabase-js'
import { buildCells, countMissing, emptyDay, type DutyDayCellMap } from './cells'
import { datesOfMonth, firstDate, monthOf } from './dates'
import { teacherOpenMonths } from './rules'
import { fetchClosedMonths, fetchFirstDutyDate, fetchRecordsBetween, type DutyTeacher } from './server'

export type TeacherDutySummary = {
  teacherId: string
  todayCells: DutyDayCellMap
  todayEditable: boolean
  monthNights: number
  monthFee: number
  // 記録できる期間（今月、3日までは前の月も）のうち、使い始めた日から昨日までで記録のないマスの数
  missingCount: number
}

export async function loadTeacherDutySummary(
  admin: SupabaseClient,
  teacher: DutyTeacher,
  today: string,
): Promise<TeacherDutySummary | null> {
  const months = teacherOpenMonths(today)
  const oldest = months[months.length - 1]
  const [records, closed, first] = await Promise.all([
    fetchRecordsBetween(admin, firstDate(oldest), today),
    fetchClosedMonths(admin, months),
    fetchFirstDutyDate(admin),
  ])
  if (!records) return null
  const startedAt = first ?? today

  const cells = buildCells(records)
  const thisMonth = monthOf(today)
  const mine = records.filter(r => r.teacher_student_id === teacher.id && monthOf(r.duty_date) === thisMonth)
  const openDates = months
    .filter(m => !closed.has(m))
    .flatMap(datesOfMonth)
    .filter(d => d < today && d >= startedAt)

  return {
    teacherId: teacher.id,
    todayCells: cells[today] ?? emptyDay(),
    todayEditable: !closed.has(thisMonth),
    monthNights: mine.length,
    monthFee: mine.reduce((sum, r) => sum + r.fee_yen, 0),
    missingCount: countMissing(cells, openDates),
  }
}
