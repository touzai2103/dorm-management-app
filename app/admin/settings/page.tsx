import Link from 'next/link'
import { redirect } from 'next/navigation'
import AdminHeader from '@/app/admin/components/AdminHeader'
import AdminMgmt from '@/app/admin/components/AdminMgmt'
import DeletedStudentsSection from '@/app/admin/components/DeletedStudentsSection'
import FoldCard from './FoldCard'
import { fetchAdminBadges } from '@/utils/adminBadges'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import ActionLogList from '@/app/admin/components/ActionLogList'
import { fetchActionLogs } from '@/utils/adminLog/server'
import { getAdminRole } from '@/utils/isAdmin'
import { jstToday } from '@/utils/duty/dates'
import { DUTY_TEACHER_CLUB } from '@/utils/duty/constants'
import { fetchAllClosures, fetchBuildings } from '@/utils/closures/server'
import { mealLabel, mealRange, type ClosurePeriod } from '@/utils/closures/rules'
import { fetchDeletedStudentsInListOrder, fetchEnrolledStudentsInListOrder } from '@/utils/studentOrder'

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

// 「12/29 夕食から 1/4 朝食まで」（一覧の1行に収まるよう、曜日は付けない）
function shortRange(c: ClosurePeriod): string {
  const r = mealRange(c)
  const day = (date: string) => date.split('-').slice(1).map(Number).join('/')
  return `${day(r.from)} ${mealLabel(r.fromMeal)}から ${day(r.to)} ${mealLabel(r.toMeal)}まで`
}

export default async function SettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const role = await getAdminRole(user.id)
  if (!role) redirect('/')

  const admin = createAdminClient()
  const today = jstToday()
  const [closures, students, buildings, { data: rooms }, badges, deletedStudents, { data: dbAdmins }, { data: pending }, actionLogs] = await Promise.all([
    fetchAllClosures(admin),
    fetchEnrolledStudentsInListOrder(admin),
    fetchBuildings(admin),
    admin.from('students').select('id, room_number').eq('is_enrolled', true),
    fetchAdminBadges(admin),
    fetchDeletedStudentsInListOrder(admin),
    admin.from('admins').select('auth_uid, name, furigana, role'),
    admin.from('pending_admins')
      .select('auth_uid, name, furigana, phone, requested_at')
      .order('requested_at', { ascending: true }),
    fetchActionLogs(admin, { limit: 100 }),
  ])

  const pendingAdmins = pending ?? []
  // 環境変数で決めた管理者は、画面からは変えられないので出さない
  const envAdminUids = (process.env.ADMIN_AUTH_UIDS ?? '').split(',').map(s => s.trim()).filter(Boolean)
  const managedAdmins = (dbAdmins ?? [])
    .filter(a => !envAdminUids.includes(a.auth_uid))
    .map(a => ({ auth_uid: a.auth_uid, name: a.name ?? null, furigana: a.furigana ?? '', role: a.role as 'admin' | 'viewer' }))
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === 'admin' ? -1 : 1
      return a.furigana.localeCompare(b.furigana, 'ja')
    })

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
      <AdminHeader active="settings" badges={badges} />

      <main className="px-4 py-6 max-w-3xl mx-auto space-y-6">
        <Panel title="寮の運営">
          <MenuLink
            href="/admin/settings/closures"
            title="閉寮"
            note={closures === null
              ? '閉寮を読み込めませんでした'
              : next ? `${next.close_date <= today ? '今の閉寮' : '次の閉寮'}：${shortRange(next)}` : '寮を閉める期間を登録すると、食事・当直・弁当が止まります'}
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

        <FoldCard
          id="staff"
          title="管理者と閲覧者"
          note="承認・権限の変更・削除"
          badge={pendingAdmins.length > 0
            ? <span className="shrink-0 rounded-full bg-amber-500 px-2 py-0.5 text-xs font-medium text-white">承認待ち{pendingAdmins.length}</span>
            : <span className="shrink-0 text-xs text-gray-500">{managedAdmins.length}人</span>}
        >
          <AdminMgmt pendingAdmins={pendingAdmins} managedAdmins={managedAdmins} isViewer={role === 'viewer'} />
        </FoldCard>

        <FoldCard
          id="deleted"
          title="削除済みの生徒"
          note="卒業・退寮した生徒を見る、在籍に戻す"
          badge={<span className="shrink-0 text-xs text-gray-500">{deletedStudents.length}人</span>}
        >
          <DeletedStudentsSection students={deletedStudents} />
        </FoldCard>

        <FoldCard
          id="logs"
          title="操作の履歴"
          note="だれが、いつ、何を変えたか（直近100件）"
        >
          <ActionLogList logs={actionLogs} showTarget />
        </FoldCard>

        <Panel title="それぞれの画面にある設定">
          <div className="divide-y divide-gray-100">
            <MenuLink href="/admin/bento" title="弁当の公開設定" note="「弁当」の画面で決めます" />
            <MenuLink href="/admin/duty#settings" title="当直の謝礼と学校名" note="「当直」の画面で決めます" />
          </div>
        </Panel>
      </main>
    </div>
  )
}
