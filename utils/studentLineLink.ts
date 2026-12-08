// 寮生とLINEアカウントの対応（削除された寮生の再登録を止める・「在籍に戻す」のあとに自動でつなぎ直す）。サーバー専用。
//
// LINEユーザーIDは、ログイン用アカウントのメールアドレス（line_<LINEユーザーID>@line.local）から取り出す。
// user_metadata にも入っているが、本人が書き換えられるため照合には使わない。
// Supabase がメールアドレスを小文字にそろえるため、取り出した値は小文字になる（保存も照合も必ずこの関数を通すこと）。

import type { SupabaseClient, User } from '@supabase/supabase-js'

export function lineUserIdOf(user: Pick<User, 'email'> | null | undefined): string | null {
  const m = user?.email?.match(/^line_(.+)@line\.local$/)
  return m ? m[1] : null
}

export type LineLinkResult =
  | { kind: 'relinked'; studentId: string } // 在籍中の寮生（在籍に戻された人）につなぎ直した
  | { kind: 'blocked' } // 削除された寮生のLINEアカウント。登録させない
  | { kind: 'none' }

// まだ寮生とつながっていないログイン中の人を、LINEユーザーIDで寮生のデータと照らし合わせる
export async function resolveByLineUserId(admin: SupabaseClient, user: User): Promise<LineLinkResult> {
  const lineUserId = lineUserIdOf(user)
  if (!lineUserId) return { kind: 'none' }

  const { data: students, error } = await admin
    .from('students')
    .select('id, is_enrolled')
    .eq('line_user_id', lineUserId)
  if (error || !students || students.length === 0) return { kind: 'none' }

  const enrolledIds = students.filter(s => s.is_enrolled).map(s => s.id as string)
  if (enrolledIds.length > 0) {
    const { data: links } = await admin.from('student_auth_links').select('student_id').in('student_id', enrolledIds)
    const linked = new Set((links ?? []).map(l => l.student_id as string))
    const unlinked = enrolledIds.filter(id => !linked.has(id))
    if (unlinked.length === 1) {
      const { error: linkError } = await admin.from('student_auth_links').insert({
        student_id: unlinked[0],
        auth_uid: user.id,
        provider: 'line',
      })
      if (!linkError) return { kind: 'relinked', studentId: unlinked[0] }
      console.error('[studentLineLink] relink error:', JSON.stringify(linkError))
    }
  }

  return students.some(s => !s.is_enrolled) ? { kind: 'blocked' } : { kind: 'none' }
}

// 新規登録の入力内容が、削除された寮生と同じか（LINEユーザーID、または氏名と電話番号の両方が一致）。
// LINEユーザーIDを残す前に削除された寮生や、別のLINEアカウントで登録し直す場合に備えて、氏名・電話番号でも確かめる
export async function matchesDeletedStudent(
  admin: SupabaseClient,
  lineUserId: string | null,
  name: string,
  phone: string,
): Promise<boolean> {
  const byLine = lineUserId
    ? admin.from('students').select('id').eq('is_enrolled', false).eq('line_user_id', lineUserId).limit(1)
    : null
  const byNamePhone = admin.from('students').select('id').eq('is_enrolled', false).eq('name', name).eq('phone', phone).limit(1)
  const [lineRes, namePhoneRes] = await Promise.all([byLine, byNamePhone])
  return (lineRes?.data?.length ?? 0) > 0 || (namePhoneRes.data?.length ?? 0) > 0
}

export const DELETED_STUDENT_MESSAGE =
  'この登録は、以前に管理者が削除しています。登録し直すには、寮の先生に連絡してください。'
