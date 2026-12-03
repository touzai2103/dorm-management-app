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

// 一覧の部活見出し・行アクセントの色分け（色覚多様性に配慮した識別用カラーパレット、CLUB_ORDERと同じ固定順）
// 「無所属」はグループではなく「色なし」の扱いとして中立グレーにしている
export const CLUB_COLORS: Record<string, string> = {
  '無所属': '#898781',
  '野球部': '#2a78d6',
  '男子バレー部': '#eb6834',
  '女子バレー部': '#1baf7a',
  '男子バスケ部': '#eda100',
  '女子バスケ部': '#e87ba4',
  '弓道部': '#008300',
  '剣道部': '#4a3aa7',
  '教師': '#e34948',
}
export const DEFAULT_CLUB_COLOR = '#898781'

// 部活見出し行の背景（CLUB_COLORSを白に対して約15%混ぜた不透明色）
// 見出しのsticky先頭セルとスクロールする残りのセルが重なっても色が濃くならないよう、
// 半透明ではなく不透明の色を使っている
export const CLUB_TINTS: Record<string, string> = {
  '無所属': '#ededec',
  '野球部': '#dfebf9',
  '男子バレー部': '#fce9e1',
  '女子バレー部': '#ddf3eb',
  '男子バスケ部': '#fcf1d9',
  '女子バスケ部': '#fcebf1',
  '弓道部': '#d9edd9',
  '剣道部': '#e4e2f2',
  '教師': '#fbe4e4',
}
export const DEFAULT_CLUB_TINT = '#ededec'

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
