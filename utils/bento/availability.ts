// 弁当注文の公開設定（OFF / 選んだ生徒だけ / 全員）。サーバー専用。
// 本番公開時は OFF で出し、試行する生徒だけ → 全員 の順に広げる。

import type { SupabaseClient } from '@supabase/supabase-js'

export type BentoMode = 'off' | 'selected' | 'all'

// 設定が読めない（テーブル未作成など）ときは off として扱う
export async function fetchBentoMode(admin: SupabaseClient): Promise<BentoMode> {
  const { data, error } = await admin.from('bento_settings').select('mode').eq('id', 1).maybeSingle()
  if (error || !data) return 'off'
  return data.mode as BentoMode
}

export async function isBentoEnabledFor(admin: SupabaseClient, studentId: string): Promise<boolean> {
  const mode = await fetchBentoMode(admin)
  if (mode === 'all') return true
  if (mode === 'off') return false
  const { data, error } = await admin
    .from('bento_enabled_students')
    .select('student_id')
    .eq('student_id', studentId)
    .maybeSingle()
  return !error && !!data
}

export async function fetchEnabledStudentIds(admin: SupabaseClient): Promise<string[]> {
  const { data } = await admin.from('bento_enabled_students').select('student_id')
  return (data ?? []).map(r => r.student_id as string)
}
