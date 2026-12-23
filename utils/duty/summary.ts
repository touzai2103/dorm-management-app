// 月の当直を先生ごと・寮ごとに集計する（管理画面の集計と印刷する紙で共通）

import { DUTY_DORMS, type DutyDorm } from './constants'

type RecordLike = { duty_date: string; dorm: DutyDorm; teacher_student_id: string; teacher_name: string; fee_yen: number }

export type TeacherDutyRow = {
  teacherId: string
  name: string
  counts: Record<DutyDorm, number>
  dates: Record<DutyDorm, Set<string>>
  total: number
  fee: number
}

// 並び順はふりがな順（ふりがなが分からない先生＝削除済みなどは名前順で最後）
export function summarizeByTeacher(records: RecordLike[], furiganaOf: Map<string, string>): TeacherDutyRow[] {
  const rows = new Map<string, TeacherDutyRow>()
  for (const r of records) {
    let row = rows.get(r.teacher_student_id)
    if (!row) {
      row = {
        teacherId: r.teacher_student_id,
        name: r.teacher_name,
        counts: { um: 0, nihongi: 0 },
        dates: { um: new Set(), nihongi: new Set() },
        total: 0,
        fee: 0,
      }
      rows.set(r.teacher_student_id, row)
    }
    row.counts[r.dorm]++
    row.dates[r.dorm].add(r.duty_date)
    row.total++
    row.fee += r.fee_yen
  }
  return [...rows.values()].sort((a, b) => {
    const fa = furiganaOf.get(a.teacherId)
    const fb = furiganaOf.get(b.teacherId)
    if (fa && fb) return fa.localeCompare(fb, 'ja')
    if (fa) return -1
    if (fb) return 1
    return a.name.localeCompare(b.name, 'ja')
  })
}

export function dormTotals(rows: TeacherDutyRow[]): Record<DutyDorm, number> {
  const totals = { um: 0, nihongi: 0 } as Record<DutyDorm, number>
  for (const row of rows) for (const { code } of DUTY_DORMS) totals[code] += row.counts[code]
  return totals
}
