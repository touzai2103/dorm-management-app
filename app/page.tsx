import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { redirect } from 'next/navigation'
import { signOut } from '@/app/actions/auth'
import MealCalendar from '@/app/components/MealCalendar'
import JSTClock from '@/app/components/JSTClock'
import AddToHomeButton from '@/app/components/AddToHomeButton'
import { isBentoOrderOpen } from '@/utils/bento/schedule'
import { summarize } from '@/utils/bento/orders'
import { isBentoEnabledFor } from '@/utils/bento/availability'

function getJSTToday(): string {
  const jst = new Date(Date.now() + 9 * 60 * 60 * 1000)
  return jst.toISOString().split('T')[0]
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().split('T')[0]
}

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
    if (!authLink) {
      if (pendingAdmin) redirect('/pending')
      redirect('/onboarding')
    }

    studentId = authLink.student_id
  }

  const today = getJSTToday()
  const endDate = addDays(today, 14)

  const [{ data: student }, { data: declarations }, { data: bentoRows }, bentoEnabled] = await Promise.all([
    adminClient.from('students').select('name, dormitory').eq('id', studentId).single(),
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
  ])
  // 弁当注文が公開されていない生徒には昼食ボタンを出さない
  const bento = bentoEnabled
    ? {
        isOpen: isBentoOrderOpen(),
        ordered: bentoRows && bentoRows.length > 0 ? summarize(bentoRows) : null,
      }
    : null

  const declarationMap: Record<string, { breakfast: boolean; dinner: boolean }> = {}
  declarations?.forEach(d => {
    declarationMap[d.date] = {
      breakfast: d.breakfast ?? false,
      dinner: d.dinner ?? false,
    }
  })

  return (
    <div className="min-h-screen bg-gray-50 animate-page-in">
      <div className="max-w-lg mx-auto">
        <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-10">
          <div className="flex items-center gap-2">
            {student && (
              <p className="text-sm font-medium text-gray-700 flex-1 min-w-0 truncate">
                {student.name} · {student.dormitory}
              </p>
            )}
            <div className="shrink-0">
              <JSTClock />
            </div>
            <a
              href="/guide/student"
              className="shrink-0 rounded-full border border-gray-400 px-3 py-1.5 text-xs text-gray-600 hover:border-gray-600 hover:text-gray-800 hover:bg-gray-100 active:scale-95 active:bg-gray-200 transition-all"
              aria-label="使い方ガイド"
            >
              使い方ガイド
            </a>
            <form action={signOut} className="shrink-0">
              <button
                type="submit"
                className="rounded-full border border-gray-400 px-3 py-1.5 text-xs text-gray-600 hover:border-gray-600 hover:text-gray-800 hover:bg-gray-100 active:scale-95 active:bg-gray-200 transition-all"
              >
                ログアウト
              </button>
            </form>
          </div>
        </header>

        <div className="px-4 py-3 bg-blue-50 border-b border-blue-100 flex items-center justify-between gap-3">
          <p className="text-xs text-blue-700">
            締切は2日前の0時です。<br></br>締切後は変更できません。
          </p>
          <AddToHomeButton variant="student" />
        </div>

        <MealCalendar
          studentId={studentId}
          declarations={declarationMap}
          today={today}
          bento={bento}
        />
      </div>
    </div>
  )
}
