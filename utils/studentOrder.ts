import type { SupabaseClient } from '@supabase/supabase-js'

export type StudentListItem = {
  id: string
  name: string
  dormitory: string
  enrollment_year: number | null
  club: string
}

// 一覧の部活見出しの表示順（登録フォームの選択肢と同じ順）
export const CLUB_ORDER = ['無所属', '野球部', '男子バレー部', '女子バレー部', '男子バスケ部', '女子バスケ部', '弓道部', '剣道部', '教師']

function groupByClubOrder<T extends { club: string }>(students: T[]): T[] {
  const known = CLUB_ORDER.flatMap(club => students.filter(s => s.club === club))
  const rest = students.filter(s => !CLUB_ORDER.includes(s.club))
  return [...known, ...rest]
}

// 管理画面の一覧と同じ表示順（女子寮 → 男子寮、各寮内は部活 → 入学年度 → ふりがな）
export async function fetchEnrolledStudentsInListOrder(
  client: SupabaseClient
): Promise<StudentListItem[]> {
  const { data } = await client
    .from('students')
    .select('id, name, dormitory, enrollment_year, club')
    .eq('is_enrolled', true)
    .order('enrollment_year', { ascending: true })
    .order('furigana', { ascending: true })
  const students = (data ?? []) as StudentListItem[]
  return [
    ...groupByClubOrder(students.filter(s => s.dormitory === '女子寮')),
    ...groupByClubOrder(students.filter(s => s.dormitory === '男子寮')),
  ]
}

// 削除済み（卒業・退寮）の生徒。入学年度の新しい順 → ふりがな、入学年度なし（教師）は最後
export async function fetchDeletedStudentsInListOrder(
  client: SupabaseClient
): Promise<StudentListItem[]> {
  const { data } = await client
    .from('students')
    .select('id, name, dormitory, enrollment_year, club')
    .eq('is_enrolled', false)
    .order('enrollment_year', { ascending: false, nullsFirst: false })
    .order('furigana', { ascending: true })
  return (data ?? []) as StudentListItem[]
}
