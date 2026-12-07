// 弁当を注文する生徒の特定と、注文できるかどうかの判定。サーバー専用。

import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/utils/supabase/server'
import { fetchAppSheetStudentsCached, type AppSheetStudent } from '@/utils/appsheet/client'
import { gradeFromEnrollmentYear } from './schedule'

export type BentoStudent = {
  id: string
  name: string
  appsheetId: string | null
}

// ログイン中の生徒（ホーム画面と同じく、開発時は DEV_PREVIEW_STUDENT_ID を優先）
export async function getCurrentBentoStudent(admin: SupabaseClient): Promise<BentoStudent | null> {
  const devStudentId = process.env.NODE_ENV === 'development'
    ? process.env.DEV_PREVIEW_STUDENT_ID
    : undefined

  let studentId = devStudentId
  if (!studentId) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return null
    const { data: link } = await admin
      .from('student_auth_links')
      .select('student_id')
      .eq('auth_uid', user.id)
      .maybeSingle()
    studentId = link?.student_id ?? undefined
  }
  if (!studentId) return null

  const { data: student } = await admin
    .from('students')
    .select('id, name, appsheet_id, is_enrolled')
    .eq('id', studentId)
    .maybeSingle()
  if (!student || student.is_enrolled === false) return null

  return { id: student.id, name: student.name, appsheetId: student.appsheet_id }
}

export type BentoEligibility =
  | { ok: true; appsheetStudent: AppSheetStudent }
  | { ok: false; reason: string }

// AppSheet「生徒用弁当注文フォーム」と同じ条件（在籍中・滞納なし・3年生以下）で注文できるか判定する
export async function checkBentoEligibility(student: BentoStudent): Promise<BentoEligibility> {
  if (!student.appsheetId) {
    return { ok: false, reason: '弁当の名簿との照合がまだ済んでいないため、注文できません。寮の管理者に連絡してください。' }
  }

  const appsheetStudent = (await fetchAppSheetStudentsCached()).find(s => s.id === student.appsheetId)
  if (!appsheetStudent || !appsheetStudent.isEnrolled) {
    return { ok: false, reason: '弁当の名簿で在籍中になっていないため、注文できません。寮の管理者に連絡してください。' }
  }
  if (!appsheetStudent.hasNoArrears) {
    return { ok: false, reason: '現在、弁当を注文できない状態です。寮の管理者に確認してください。' }
  }
  const grade = gradeFromEnrollmentYear(appsheetStudent.enrollmentYear)
  if (grade !== null && grade > 3) {
    return { ok: false, reason: '弁当の注文は3年生までです。' }
  }
  return { ok: true, appsheetStudent }
}
