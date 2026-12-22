import Link from 'next/link'
import { redirect } from 'next/navigation'
import BackLink from '@/app/components/BackLink'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { getAdminRole } from '@/utils/isAdmin'
import { jstToday } from '@/utils/duty/dates'
import { DUTY_TEACHER_CLUB } from '@/utils/duty/constants'
import { fetchAllClosures, fetchBuildings } from '@/utils/closures/server'
import { formatMealRange, mealRange } from '@/utils/closures/rules'
import { fetchEnrolledStudentsInListOrder } from '@/utils/studentOrder'

export const dynamic = 'force-dynamic'

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
        <h2 className="text-sm font-bold text-gray-700">{title}</h2>
      </div>
      {children}
    </section>
  )
}

function MenuLink({ href, title, note, badge }: { href: string; title: string; note: string; badge?: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 active:bg-gray-200 transition-colors duration-100">
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-bold text-gray-800">{title}</span>
        <span className="block text-xs text-gray-500 mt-0.5">{note}</span>
      </span>
      {badge && <span className="shrink-0 rounded-lg bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-700">{badge}</span>}
      <span className="shrink-0 text-gray-400" aria-hidden="true">›</span>
    </Link>
  )
}

export default async function SettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  if (!(await getAdminRole(user.id))) redirect('/')

  const admin = createAdminClient()
  const today = jstToday()
  const [closures, students, buildings, { data: rooms }] = await Promise.all([
    fetchAllClosures(admin),
    fetchEnrolledStudentsInListOrder(admin),
    fetchBuildings(admin),
    admin.from('students').select('id, room_number').eq('is_enrolled', true),
  ])

  // 今日より後まで続く閉寮を、近い順に
  const upcoming = (closures ?? [])
    .filter(c => !c.cancelled_at && mealRange(c).to >= today)
    .sort((a, b) => a.close_date.localeCompare(b.close_date))
  const next = upcoming[0]

  // 部屋番号（男子寮は建物も）が入っていない生徒。先生は任意なので出さない
  const hasRoom = new Set((rooms ?? []).filter(r => r.room_number).map(r => r.id as string))
  const missingRoom = students.filter(s =>
    s.club !== DUTY_TEACHER_CLUB && (!hasRoom.has(s.id) || (s.dormitory === '男子寮' && !buildings.has(s.id))))

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
        <BackLink href="/admin" />
        <h1 className="text-base font-bold text-gray-900">設定</h1>
      </header>

      <main className="px-4 py-6 max-w-3xl mx-auto space-y-6">
        <Panel title="寮の運営">
          <MenuLink
            href="/admin/settings/closures"
            title="閉寮"
            note={closures === null
              ? '閉寮を読み込めませんでした'
              : next ? `${next.name}：${formatMealRange(next)}` : '寮を閉める期間を登録すると、食事・当直・弁当が止まります'}
            badge={upcoming.length > 0 ? `予定${upcoming.length}件` : undefined}
          />
        </Panel>

        <Panel title="部屋が登録されていない生徒">
          {missingRoom.length === 0 ? (
            <p className="px-4 py-3 text-sm text-gray-500">全員の部屋が登録されています。</p>
          ) : (
            <>
              <p className="px-4 py-3 text-xs text-gray-500 border-b border-gray-100">
                弁当注文アプリの名簿と照合できた生徒の部屋は、毎日自動で入ります。ここに残っている生徒は、名前を押して建物と部屋番号を入れてください。
              </p>
              <ul className="divide-y divide-gray-100">
                {missingRoom.map(s => (
                  <li key={s.id}>
                    <Link href={`/admin/students/${s.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 active:bg-gray-200 transition-colors duration-100">
                      <span className="flex-1 min-w-0 truncate text-sm text-gray-800">{s.name}</span>
                      <span className="shrink-0 text-xs text-gray-500">{s.dormitory}</span>
                      <span className="shrink-0 text-gray-400" aria-hidden="true">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        <Panel title="それぞれの画面にある設定">
          <div className="divide-y divide-gray-100">
            <MenuLink href="/admin/bento" title="弁当の公開設定" note="「弁当注文の管理」の画面で決めます" />
            <MenuLink href="/admin/duty#settings" title="当直の謝礼と学校名" note="「当直」の画面の下で決めます" />
          </div>
        </Panel>
      </main>
    </div>
  )
}
