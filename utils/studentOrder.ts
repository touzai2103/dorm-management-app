import type { SupabaseClient } from '@supabase/supabase-js'

export type StudentListItem = {
  id: string
  name: string
  dormitory: string
  enrollment_year: number | null
}

// 管理画面の一覧と同じ表示順（女子寮 → 男子寮、各寮内は入学年度 → ふりがな）
export async function fetchEnrolledStudentsInListOrder(
  client: SupabaseClient
): Promise<StudentListItem[]> {
  const { data } = await client
    .from('students')
    .select('id, name, dormitory, enrollment_year')
    .eq('is_enrolled', true)
    .order('enrollment_year', { ascending: true })
    .order('furigana', { ascending: true })
  const students = (data ?? []) as StudentListItem[]
  return [
    ...students.filter(s => s.dormitory === '女子寮'),
    ...students.filter(s => s.dormitory === '男子寮'),
  ]
}

// 削除済み（卒業・退寮）の生徒。入学年度の新しい順 → ふりがな、入学年度なし（教師）は最後
export async function fetchDeletedStudentsInListOrder(
  client: SupabaseClient
): Promise<StudentListItem[]> {
  const { data } = await client
    .from('students')
    .select('id, name, dormitory, enrollment_year')
    .eq('is_enrolled', false)
    .order('enrollment_year', { ascending: false, nullsFirst: false })
    .order('furigana', { ascending: true })
  return (data ?? []) as StudentListItem[]
}
