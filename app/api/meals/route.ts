import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { fetchClosures, fetchResidence } from '@/utils/closures/server'
import { isMealClosed } from '@/utils/closures/rules'
import { MAX_MEAL_CHANGES, type MealChange, type MealSaveError, type MealSaveResponse } from '@/utils/mealSave'

// 寮生のホームから、食事の申告を何日分かまとめて保存する。
// サーバーアクションにしないのは、1件ずつ順番にしか送られず、アプリを閉じると順番待ちの分が消えるため。
// ここなら、閉じる直前に送った分（fetch の keepalive）も届く

const MEALS = ['breakfast', 'dinner'] as const

function isPastDeadline(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number)
  // 締切 = 対象日の2日前の24時（日本時間）= UTC では対象日の2日前の15時
  const deadline = new Date(Date.UTC(y, m - 1, d - 2, 15, 0, 0))
  return new Date() > deadline
}

function isRealDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

// 使う項目だけを取り出す（ほかの項目が混ざっていても、データベースには渡さない）
function parseBody(body: unknown): { studentId: string; changes: MealChange[] } | null {
  const { studentId, changes } = (body ?? {}) as { studentId?: unknown; changes?: unknown }
  if (typeof studentId !== 'string' || !Array.isArray(changes)) return null
  if (changes.length === 0 || changes.length > MAX_MEAL_CHANGES) return null

  const parsed: MealChange[] = []
  for (const c of changes) {
    if (!isRealDate(c?.date) || typeof c.breakfast !== 'boolean' || typeof c.dinner !== 'boolean') return null
    if (parsed.some(p => p.date === c.date)) return null
    parsed.push({ date: c.date, breakfast: c.breakfast, dinner: c.dinner })
  }
  return { studentId, changes: parsed }
}

// ログイン中の本人の申告か
async function ownsStudent(studentId: string): Promise<boolean> {
  // 開発プレビュー用バイパス（ホーム画面と同じ。手元の開発サーバーで DEV_PREVIEW_STUDENT_ID の生徒だけ）
  if (process.env.NODE_ENV === 'development' && process.env.DEV_PREVIEW_STUDENT_ID === studentId) return true

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  const { data: authLink } = await supabase
    .from('student_auth_links')
    .select('student_id')
    .eq('auth_uid', user.id)
    .eq('student_id', studentId)
    .maybeSingle()
  return !!authLink
}

export async function POST(request: NextRequest) {
  const input = parseBody(await request.json().catch(() => null))
  if (!input) return NextResponse.json({ error: 'invalid request' }, { status: 400 })
  const { studentId, changes } = input

  const failed: Record<string, MealSaveError> = {}
  const fail = (targets: MealChange[], reason: MealSaveError) => targets.forEach(c => { failed[c.date] = reason })
  const respond = () => NextResponse.json({ failed, savedAt: Date.now() } satisfies MealSaveResponse)

  if (!(await ownsStudent(studentId))) {
    fail(changes, 'auth')
    return respond()
  }

  fail(changes.filter(c => isPastDeadline(c.date)), 'deadline')
  const open = changes.filter(c => !failed[c.date])
  if (open.length === 0) return respond()

  // admin クライアントで RLS をバイパスして保存する
  const admin = createAdminClient()
  const dates = open.map(c => c.date).sort()
  const [{ data: currentRows, error: readError }, closures, residence] = await Promise.all([
    // 変更前の状態（どの食事が変わったか判定するため）
    admin.from('meal_declarations').select('date, breakfast, dinner').eq('student_id', studentId).in('date', dates),
    fetchClosures(admin, dates[0], dates[dates.length - 1]),
    fetchResidence(admin, studentId),
  ])
  if (readError) {
    console.error('[meals] read error:', JSON.stringify(readError))
    fail(open, 'error')
    return respond()
  }
  const currentByDate = new Map((currentRows ?? []).map(r => [r.date as string, r]))
  const isChanged = (c: MealChange, meal: (typeof MEALS)[number]) => c[meal] !== (currentByDate.get(c.date)?.[meal] ?? false)

  // 閉寮で止まっている食事は変えられない（申告は残し、閉寮を取り消したら元に戻るようにする）
  fail(open.filter(c => MEALS.some(meal => isChanged(c, meal) && isMealClosed(closures, residence, c.date, meal))), 'closed')
  const accepted = open.filter(c => !failed[c.date])
  if (accepted.length === 0) return respond()

  const updated_at = new Date().toISOString()
  const { error } = await admin
    .from('meal_declarations')
    .upsert(accepted.map(c => ({ student_id: studentId, ...c, updated_at })), { onConflict: 'student_id,date' })
  if (error) {
    console.error('[meals] upsert error:', JSON.stringify(error))
    fail(accepted, 'error')
    return respond()
  }

  // 生徒が変更した食事のログだけ削除（触っていない食事の管理者ログは残す）
  await Promise.all(MEALS.map(async meal => {
    const changedDates = accepted.filter(c => isChanged(c, meal)).map(c => c.date)
    if (changedDates.length === 0) return
    await admin.from('meal_change_logs').delete().eq('student_id', studentId).eq('meal', meal).in('date', changedDates)
  }))

  return respond()
}
