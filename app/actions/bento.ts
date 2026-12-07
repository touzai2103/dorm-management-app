'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { isAdmin } from '@/utils/isAdmin'
import { fetchAppSheetStudents } from '@/utils/appsheet/client'

export type BentoActionState = { error?: string } | null

async function checkAdmin(): Promise<boolean> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  return isAdmin(user.id)
}

// 管理者が候補から選んで1人ずつ紐づける。
// mode='change' は紐づけ済みの生徒の紐づけ先を変更する（自動紐づけが誤っていた場合）。
// 自動紐づけは画面を開くたびに走るため、誤りは「解除」ではなく正しい相手への「変更」で直す。
export async function linkStudentManually(
  studentId: string,
  appsheetId: string,
  mode: 'link' | 'change' = 'link',
): Promise<BentoActionState> {
  if (!(await checkAdmin())) return { error: '権限がありません' }
  if (!studentId || !appsheetId) return { error: '生徒を選んでください' }

  const admin = createAdminClient()

  let appsheetStudents
  try {
    appsheetStudents = await fetchAppSheetStudents()
  } catch (e) {
    console.error('[linkStudentManually] AppSheet read error:', e)
    return { error: 'AppSheetの生徒を読み込めませんでした。' }
  }
  const target = appsheetStudents.find(s => s.id === appsheetId)
  if (!target || !target.isEnrolled) return { error: 'AppSheetで在籍中の生徒ではありません' }

  const { data: existing, error: existingError } = await admin
    .from('students')
    .select('id')
    .eq('appsheet_id', appsheetId)
    .limit(1)
  if (existingError) return { error: '紐づけに失敗しました。もう一度お試しください。' }
  if (existing && existing.length > 0) return { error: 'このAppSheetの生徒はすでに別の生徒に紐づいています' }

  let query = admin
    .from('students')
    .update({ appsheet_id: appsheetId })
    .eq('id', studentId)
  query = mode === 'link' ? query.is('appsheet_id', null) : query.not('appsheet_id', 'is', null)
  const { data: updated, error } = await query.select('id')
  if (error) {
    console.error('[linkStudentManually] update error:', JSON.stringify(error))
    return { error: '紐づけに失敗しました。もう一度お試しください。' }
  }
  if (!updated || updated.length === 0) {
    return { error: '紐づけの状態が変わっています。画面を更新してください。' }
  }

  revalidatePath('/admin/bento')
  return null
}

// 紐づけの解除（AppSheetで在籍でなくなった生徒向け）
export async function unlinkStudent(studentId: string): Promise<BentoActionState> {
  if (!(await checkAdmin())) return { error: '権限がありません' }

  const { error } = await createAdminClient()
    .from('students')
    .update({ appsheet_id: null })
    .eq('id', studentId)
  if (error) {
    console.error('[unlinkStudent] update error:', JSON.stringify(error))
    return { error: '解除に失敗しました。もう一度お試しください。' }
  }

  revalidatePath('/admin/bento')
  return null
}
