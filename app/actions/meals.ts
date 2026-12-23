'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { fetchClosures, fetchResidence } from '@/utils/closures/server'
import { isMealClosed } from '@/utils/closures/rules'

function isPastDeadline(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number)
  // 締切 = 対象日の2日前 0:00 JST = UTC 15:00:00（前日）
  const deadline = new Date(Date.UTC(y, m - 1, d - 2, 15, 0, 0))
  return new Date() > deadline
}

// 保存できたかを画面に返す（失敗したら画面側でトグルを元に戻して知らせる）
export type MealSaveResult = { ok: true } | { ok: false; reason: 'deadline' | 'closed' | 'auth' | 'error' }

export async function upsertMealDeclaration(
  studentId: string,
  date: string,
  breakfast: boolean,
  dinner: boolean
): Promise<MealSaveResult> {
  if (isPastDeadline(date)) return { ok: false, reason: 'deadline' }

  // 開発プレビュー用バイパス（ホーム画面と同じ。手元の開発サーバーで DEV_PREVIEW_STUDENT_ID の生徒だけ）
  const isDevPreview = process.env.NODE_ENV === 'development' && !!process.env.DEV_PREVIEW_STUDENT_ID &&
    process.env.DEV_PREVIEW_STUDENT_ID === studentId

  if (!isDevPreview) {
    // ログインユーザーの確認と studentId の所有権チェック
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false, reason: 'auth' }

    const { data: authLink } = await supabase
      .from('student_auth_links')
      .select('student_id')
      .eq('auth_uid', user.id)
      .eq('student_id', studentId)
      .single()

    if (!authLink) return { ok: false, reason: 'auth' }
  }

  // admin クライアントで RLS をバイパスして upsert
  const admin = createAdminClient()

  // 変更前の状態を取得（どの食事が変わったか判定するため）
  const { data: current } = await admin
    .from('meal_declarations')
    .select('breakfast, dinner')
    .eq('student_id', studentId)
    .eq('date', date)
    .maybeSingle()

  // 閉寮で止まっている食事は変えられない（申告は残し、閉寮を取り消したら元に戻るようにする）
  const [closures, residence] = await Promise.all([fetchClosures(admin, date, date), fetchResidence(admin, studentId)])
  if (
    (breakfast !== (current?.breakfast ?? false) && isMealClosed(closures, residence, date, 'breakfast')) ||
    (dinner !== (current?.dinner ?? false) && isMealClosed(closures, residence, date, 'dinner'))
  ) return { ok: false, reason: 'closed' }

  const { error } = await admin
    .from('meal_declarations')
    .upsert(
      { student_id: studentId, date, breakfast, dinner, updated_at: new Date().toISOString() },
      { onConflict: 'student_id,date' }
    )

  if (error) {
    console.error('[meals] upsert error:', JSON.stringify(error))
    return { ok: false, reason: 'error' }
  }

  // 生徒が変更した食事のログだけ削除（触っていない食事の管理者ログは残す）
  const changedMeals: string[] = []
  if (breakfast !== (current?.breakfast ?? false)) changedMeals.push('breakfast')
  if (dinner !== (current?.dinner ?? false)) changedMeals.push('dinner')
  if (changedMeals.length > 0) {
    await admin.from('meal_change_logs').delete()
      .eq('student_id', studentId)
      .eq('date', date)
      .in('meal', changedMeals)
  }

  revalidatePath('/')
  revalidatePath('/admin')
  return { ok: true }
}
