import Link from 'next/link'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { redirect } from 'next/navigation'
import MealCalendar from '@/app/components/MealCalendar'
import type { TodayBento } from '@/app/components/TodayBentoDigest'
import JSTClock from '@/app/components/JSTClock'
import AddToHomeButton from '@/app/components/AddToHomeButton'
import { isBentoOrderOpen } from '@/utils/bento/schedule'
import { summarize } from '@/utils/bento/orders'
import { isBentoEnabledFor } from '@/utils/bento/availability'
import { fetchTodayBento } from '@/utils/bento/todayBento'
import { resolveByLineUserId } from '@/utils/studentLineLink'
import { fetchDutyTeacher } from '@/utils/duty/server'
import { loadTeacherDutySummary } from '@/utils/duty/teacherView'
import { fetchClosures, fetchRoomInfo } from '@/utils/closures/server'
import { residenceOf } from '@/utils/closures/rules'

function getJSTToday(): string {
  const jst = new Date(Date.now() + 9 * 60 * 60 * 1000)
  return jst.toISOString().split('T')[0]
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().split('T')[0]
}

// ログイン中の生徒ごとに内容が変わるため、ビルド時に作らず毎回その場で作る
export const dynamic = 'force-dynamic'

export default async function Home() {
  const adminClient = createAdminClient()
  let studentId: string

  // 開発プレビュー用バイパス（.env.local の DEV_PREVIEW_STUDENT_ID が設定されている場合のみ）
  const devStudentId = process.env.NODE_ENV === 'development'
    ? process.env.DEV_PREVIEW_STUDENT_ID
    : undefined

  if (devStudentId) {
    studentId = devStudentId
  } else {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) redirect('/login')

    const envAdminUids = (process.env.ADMIN_AUTH_UIDS ?? '')
      .split(',').map(s => s.trim()).filter(Boolean)
    if (envAdminUids.includes(user.id)) redirect('/admin')

    const [{ data: adminRecord }, { data: authLink }, { data: pendingAdmin }] = await Promise.all([
      adminClient.from('admins').select('auth_uid').eq('auth_uid', user.id).maybeSingle(),
      supabase.from('student_auth_links').select('student_id').eq('auth_uid', user.id).single(),
      adminClient.from('pending_admins').select('auth_uid').eq('auth_uid', user.id).maybeSingle(),
    ])

    if (adminRecord) redirect('/admin')
    if (authLink) {
      studentId = authLink.student_id
    } else {
      if (pendingAdmin) redirect('/pending')
      // 在籍に戻された寮生はLINEアカウントで元のデータにつなぎ直す。削除された寮生は登録画面で案内を出す
      const lineLink = await resolveByLineUserId(adminClient, user)
      if (lineLink.kind === 'blocked') redirect('/register')
      if (lineLink.kind !== 'relinked') redirect('/onboarding')
      studentId = lineLink.studentId
    }
  }

  const today = getJSTToday()
  const loadedAt = Date.now()
  const endDate = addDays(today, 14)

  const [{ data: student }, { data: declarations }, { data: bentoRows }, bentoEnabled, dutyTeacher, closures, room] = await Promise.all([
    adminClient.from('students').select('name, dormitory, club, appsheet_id').eq('id', studentId).single(),
    adminClient.from('meal_declarations').select('date, breakfast, dinner')
      .eq('student_id', studentId)
      .gte('date', today)
      .lte('date', endDate),
    // 明日の弁当注文（「昼食」ボタンに件数・金額を出す）
    adminClient.from('bento_orders').select('quantity, unit_price')
      .eq('student_id', studentId)
      .eq('order_date', addDays(today, 1))
      .neq('status', 'cancelled'),
    isBentoEnabledFor(adminClient, studentId),
    // 当直ありの先生だけ（部活が「教師」で、管理者がオンにした人）
    fetchDutyTeacher(adminClient, studentId),
    fetchClosures(adminClient, today, endDate),
    fetchRoomInfo(adminClient, studentId),
  ])
  const duty = dutyTeacher ? await loadTeacherDutySummary(adminClient, dutyTeacher, today) : null
  // 弁当注文が公開されていない生徒には昼食ボタンを出さない
  const bento = bentoEnabled
    ? {
        isOpen: isBentoOrderOpen(),
        ordered: bentoRows && bentoRows.length > 0 ? summarize(bentoRows) : null,
      }
    : null

  // 今日の弁当の注文（AppSheetを正とする。管理者の修正・タブレットからの注文も出る）。
  // AppSheetの読み込みは時間がかかることがあるため、待たずに画面を出し、届いたら今日の行に差し込む
  const todayBento: Promise<TodayBento | null> | null =
    bento && student?.appsheet_id ? fetchTodayBento(student.appsheet_id, today) : null

  const declarationMap: Record<string, { breakfast: boolean; dinner: boolean }> = {}
  declarations?.forEach(d => {
    declarationMap[d.date] = {
      breakfast: d.breakfast ?? false,
      dinner: d.dinner ?? false,
    }
  })

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <div className="max-w-lg mx-auto">
        <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20">
          <div className="flex items-center gap-2">
            {student && (
              <p className="text-sm font-medium text-gray-700 flex-1 min-w-0 truncate">
                {student.name} · {student.dormitory}
              </p>
            )}
            <div className="shrink-0">
              <JSTClock />
            </div>
            <Link
              href="/guide/student"
              className="shrink-0 rounded-full border border-gray-400 px-3 py-1.5 text-xs text-gray-600 hover:border-gray-600 hover:text-gray-800 hover:bg-gray-100 active:scale-95 active:bg-gray-200 transition-all"
              aria-label="使い方ガイド"
            >
              使い方ガイド
            </Link>
          </div>
        </header>

        <div className="px-4 py-3 bg-blue-50 border-b border-blue-100 flex items-center justify-between gap-3">
          {/* 朝食・夕食の締切と弁当の受付時間は別ルールなので、分けて書く（弁当の行は公開されている生徒だけ） */}
          <p className="text-xs text-blue-700 leading-relaxed">
            朝食・夕食：2日前の24時まで申告
            {bento && (
              <>
                <br />
                弁当：前日の18時〜24時に注文
              </>
            )}
          </p>
          <AddToHomeButton variant="student" />
        </div>

        {duty && (
          <Link
            href="/duty"
            className="px-4 py-2.5 bg-purple-50 border-b border-purple-100 flex items-center gap-3 hover:bg-purple-100 active:bg-purple-200 transition-colors duration-100"
          >
            <span className="text-xs font-bold text-purple-700 shrink-0">当直</span>
            <span className="text-xs text-purple-700 flex-1 min-w-0">
              今月 {duty.monthNights}泊
            </span>
            {duty.missingCount > 0 && (
              <span className="text-xs rounded-full bg-amber-500 px-2 py-0.5 font-medium text-white shrink-0">
                未記録 {duty.missingCount}件
              </span>
            )}
            <span className="text-xs font-bold rounded-full bg-purple-600 px-3 py-1 text-white shadow-sm shrink-0">当直を記録 ›</span>
          </Link>
        )}

        <MealCalendar
          studentId={studentId}
          declarations={declarationMap}
          loadedAt={loadedAt}
          today={today}
          bento={bento}
          todayBento={todayBento}
          closures={closures}
          residence={residenceOf(student?.dormitory, room?.building, student?.club)}
        />
      </div>
    </div>
  )
}
