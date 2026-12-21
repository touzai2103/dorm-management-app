// 管理画面の当直ページ・印刷用ページで使う、月のデータの読み込み（サーバー専用）

import type { SupabaseClient } from '@supabase/supabase-js'
import { DUTY_TEACHER_CLUB } from './constants'
import { fetchMonthInfo, fetchMonthRecords, type DutyMonthInfo, type DutyRecord } from './server'

export type DutyTeacherListItem = { id: string; name: string; furigana: string; dutyEnabled: boolean }

export async function fetchTeachers(admin: SupabaseClient): Promise<DutyTeacherListItem[]> {
  const { data } = await admin
    .from('students')
    .select('id, name, furigana, duty_enabled')
    .eq('club', DUTY_TEACHER_CLUB)
    .eq('is_enrolled', true)
    .order('furigana', { ascending: true })
  return (data ?? []).map(s => ({ id: s.id, name: s.name, furigana: s.furigana ?? '', dutyEnabled: s.duty_enabled === true }))
}

export async function loadAdminMonth(
  admin: SupabaseClient,
  month: string,
): Promise<{ records: DutyRecord[] | null; info: DutyMonthInfo; teachers: DutyTeacherListItem[]; furiganaOf: Map<string, string> }> {
  const [records, info, teachers] = await Promise.all([
    fetchMonthRecords(admin, month),
    fetchMonthInfo(admin, month),
    fetchTeachers(admin),
  ])
  // 削除済みの先生の記録も、ふりがな順に並べられるように名簿から読む
  const ids = [...new Set((records ?? []).map(r => r.teacher_student_id))]
  const furiganaOf = new Map(teachers.map(t => [t.id, t.furigana]))
  const missing = ids.filter(id => !furiganaOf.has(id))
  if (missing.length > 0) {
    const { data } = await admin.from('students').select('id, furigana').in('id', missing)
    for (const s of data ?? []) if (s.furigana) furiganaOf.set(s.id, s.furigana)
  }
  return { records, info, teachers, furiganaOf }
}
