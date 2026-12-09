import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import AdminMgmt from './components/AdminMgmt'
import StudentRows from './components/StudentRows'
import DeletedStudentsSection from './components/DeletedStudentsSection'
import { fetchEnrolledStudentsInListOrder, fetchDeletedStudentsInListOrder } from '@/utils/studentOrder'

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

function getJSTToday(): string {
  const jst = new Date(Date.now() + 9 * 60 * 60 * 1000)
  return jst.toISOString().split('T')[0]
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().split('T')[0]
}

function formatDateLabel(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const utcDate = new Date(Date.UTC(y, m - 1, d))
  const dow = WEEKDAYS[utcDate.getUTCDay()]
  return { short: `${m}/${d}`, dow }
}

// 氏名列の幅を見積もる（全角文字は半角よりおおよそ2倍幅として概算）
function estimateTextWidth(text: string): number {
  let width = 0
  for (const ch of text) {
    width += /[\x20-\x7e]/.test(ch) ? 7 : 13
  }
  return width
}

export default async function AdminPage() {
  const supabase = await createClient()
  const adminClient = createAdminClient()

  const [{ data: { user } }, { data: dbAdmins }, { data: pendingAdmins }, { count: unsentBentoCount }] = await Promise.all([
    supabase.auth.getUser(),
    adminClient.from('admins').select('auth_uid, name, furigana, role'),
    adminClient.from('pending_admins')
      .select('auth_uid, name, furigana, phone, requested_at')
      .order('requested_at', { ascending: true }),
    // AppSheetへ送れていない弁当注文の件数（テーブルがまだない環境ではエラーになり、null として扱う）
    adminClient.from('bento_sync_queue').select('*', { count: 'exact', head: true }).eq('status', 'failed'),
  ])
  if (!user) redirect('/login')

  const envAdminUids = (process.env.ADMIN_AUTH_UIDS ?? '')
    .split(',').map(s => s.trim()).filter(Boolean)
  const dbAdminUids = dbAdmins?.map(a => a.auth_uid) ?? []
  const allAdminUids = [...new Set([...envAdminUids, ...dbAdminUids])]

  if (!allAdminUids.includes(user.id)) redirect('/')

  const isCurrentUserViewer =
    !envAdminUids.includes(user.id) &&
    dbAdmins?.find(a => a.auth_uid === user.id)?.role === 'viewer'

  const today = getJSTToday()
  const dates = Array.from({ length: 15 }, (_, i) => addDays(today, i))
  const endDate = dates[dates.length - 1]

  const [students, deletedStudents, { data: declarations }] = await Promise.all([
    fetchEnrolledStudentsInListOrder(adminClient),
    fetchDeletedStudentsInListOrder(adminClient),
    adminClient
      .from('meal_declarations')
      .select('student_id, date, breakfast, dinner')
      .gte('date', today)
      .lte('date', endDate),
  ])

  const managedAdmins = (dbAdmins ?? [])
    .filter(a => !envAdminUids.includes(a.auth_uid))
    .map(a => ({ auth_uid: a.auth_uid, name: a.name ?? null, furigana: a.furigana ?? '', role: a.role as 'admin' | 'viewer' }))
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === 'admin' ? -1 : 1
      return a.furigana.localeCompare(b.furigana, 'ja')
    })

  const declMap = new Map(
    declarations?.map(d => [`${d.student_id}:${d.date}`, d]) ?? []
  )
  const declRecord: Record<string, { breakfast: boolean; dinner: boolean }> = {}
  declarations?.forEach(d => {
    declRecord[`${d.student_id}:${d.date}`] = { breakfast: d.breakfast ?? false, dinner: d.dinner ?? false }
  })

  const allStudents = students
  const maleDorm = allStudents.filter(s => s.dormitory === '男子寮')
  const femaleDorm = allStudents.filter(s => s.dormitory === '女子寮')
  const sortedDormEntries = [
    { name: '女子寮', students: femaleDorm },
    { name: '男子寮', students: maleDorm },
  ]

  // 男子寮・女子寮の表で氏名列の幅が揃うように、両寮分の氏名・部活見出しから共通の幅を算出
  const clubHeaderLabels = sortedDormEntries.flatMap(({ students: dStudents }) => {
    const counts = new Map<string, number>()
    dStudents.forEach(s => counts.set(s.club, (counts.get(s.club) ?? 0) + 1))
    return [...counts.entries()].map(([club, count]) => `${club} ${count}人`)
  })
  const nameColWidth = Math.max(
    60,
    ...['氏名', '合計', ...allStudents.map(s => s.name), ...clubHeaderLabels].map(estimateTextWidth)
  ) + 24

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {/* 弁当注文の管理は、右側の補助ボタン（ガイド・CSVなど）とは別の役割の機能なので左に分けて目立たせる */}
          <Link
            href="/admin/bento"
            className="shrink-0 rounded-full bg-orange-600 px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-orange-700 active:scale-95 active:bg-orange-800 transition-all"
          >
            弁当注文の管理
          </Link>
          {(unsentBentoCount ?? 0) > 0 && (
            <Link href="/admin/bento" className="text-xs bg-red-600 text-white rounded-full px-2 py-0.5 font-medium shrink-0">
              弁当{unsentBentoCount}件送信失敗
            </Link>
          )}
          {(pendingAdmins?.length ?? 0) > 0 && (
            <span className="text-xs bg-amber-500 text-white rounded-full px-2 py-0.5 font-medium shrink-0">
              {pendingAdmins!.length}件承認待ち
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/guide/staff"
            className="rounded-full border border-gray-400 px-3 py-1.5 text-xs text-gray-600 hover:border-gray-600 hover:text-gray-800 hover:bg-gray-100 active:scale-95 active:bg-gray-200 transition-all"
            aria-label="使い方ガイド"
          >
            使い方ガイド
          </a>
          <a
            href="/api/admin/csv"
            className="hidden md:block rounded-full border border-gray-400 px-3 py-1.5 text-xs text-gray-600 hover:border-gray-600 hover:text-gray-800 hover:bg-gray-100 active:scale-95 active:bg-gray-200 transition-all"
          >
            CSV出力
          </a>
        </div>
      </header>

      <div className="px-4 pt-6 pb-4 space-y-6">
        {/* モバイルのみ表示：今日・明日のサマリー */}
        <div className="md:hidden grid grid-cols-2 gap-3">
          {[today, addDays(today, 1)].map((date, i) => {
            const { short, dow } = formatDateLabel(date)
            return (
              <div key={date} className="bg-white rounded-2xl shadow-sm p-4">
                <div className="flex items-center gap-3 mb-3">
                  <div className={`w-14 h-14 rounded-full flex items-center justify-center text-lg font-bold shrink-0 ${
                    i === 0 ? 'bg-blue-500 text-white' : 'bg-gray-200 text-gray-600'
                  }`}>
                    {i === 0 ? '今日' : '明日'}
                  </div>
                  <div className="flex-1 flex flex-col items-center">
                    <div className="text-4xl font-bold text-gray-900 leading-none">{short}</div>
                    <div className="text-sm text-gray-500 mt-1">({dow})</div>
                  </div>
                </div>
                {sortedDormEntries.map(({ name: dorm, students: dStudents }) => {
                  const bf = dStudents.filter(s => declMap.get(`${s.id}:${date}`)?.breakfast).length
                  const dn = dStudents.filter(s => declMap.get(`${s.id}:${date}`)?.dinner).length
                  return (
                    <div key={dorm} className="border-t border-gray-100 pt-3 mt-3">
                      <div className="text-xs text-gray-400 mb-2">{dorm}</div>
                      <div className="grid grid-cols-2 text-center">
                        <div>
                          <div className="text-4xl font-bold text-gray-800 leading-none">{bf}</div>
                          <div className="text-xs text-gray-400 mt-1">朝食</div>
                        </div>
                        <div>
                          <div className="text-4xl font-bold text-gray-800 leading-none">{dn}</div>
                          <div className="text-xs text-gray-400 mt-1">夕食</div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>

        {/* PC・タブレットで表示：今日・明日のサマリーを1行にまとめる */}
        <div className="hidden md:flex bg-white rounded-2xl shadow-sm divide-x divide-gray-100">
          {[today, addDays(today, 1)].map((date, i) => {
            const { short, dow } = formatDateLabel(date)
            return (
              <div key={date} className="flex-1 flex items-center gap-5 px-5 py-4 min-w-0">
                <div className="flex items-center gap-3 shrink-0">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center text-base font-bold ${
                    i === 0 ? 'bg-blue-500 text-white' : 'bg-gray-200 text-gray-600'
                  }`}>
                    {i === 0 ? '今日' : '明日'}
                  </div>
                  <div className="text-3xl font-bold text-gray-900 leading-none whitespace-nowrap">
                    {short}<span className="ml-1 text-sm font-normal text-gray-500">({dow})</span>
                  </div>
                </div>
                <div className="flex flex-1 flex-col items-start gap-2 lg:flex-row lg:items-center lg:justify-around lg:gap-4">
                  {sortedDormEntries.map(({ name: dorm, students: dStudents }) => {
                    const bf = dStudents.filter(s => declMap.get(`${s.id}:${date}`)?.breakfast).length
                    const dn = dStudents.filter(s => declMap.get(`${s.id}:${date}`)?.dinner).length
                    return (
                      <div key={dorm} className="flex items-baseline gap-3 whitespace-nowrap">
                        <span className="text-xs text-gray-400">{dorm}</span>
                        <span className="text-xs text-gray-400">朝食</span>
                        <span className="text-3xl font-bold text-gray-800 leading-none">{bf}</span>
                        <span className="text-xs text-gray-400">夕食</span>
                        <span className="text-3xl font-bold text-gray-800 leading-none">{dn}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>

        {sortedDormEntries.map(({ name: dormitory, students: dStudents }) => (
          <div key={dormitory} className="bg-[#ebe7df] rounded-xl shadow-sm overflow-hidden">
            <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
              <span className="text-sm font-bold text-gray-700">{dormitory}</span>
              <span className="text-xs text-gray-400 ml-2">{dStudents.length}人</span>
            </div>

            <div className="overflow-x-auto">
              <table className="text-xs border-collapse w-full">
                <thead>
                  <tr>
                    <th
                      style={{ width: nameColWidth, minWidth: nameColWidth }}
                      className="sticky left-0 z-10 bg-gray-50 border-b border-r border-gray-100 px-3 py-2 text-left font-medium text-gray-500 whitespace-nowrap"
                    >
                      氏名
                    </th>
                    {dates.map(date => {
                      const { short, dow } = formatDateLabel(date)
                      const isWeekend = dow === '土' || dow === '日'
                      return (
                        <th
                          key={date}
                          className={`border-b border-r border-gray-100 px-1 py-1.5 text-center font-medium min-w-[52px] ${
                            isWeekend ? 'text-blue-400' : 'text-gray-500'
                          }`}
                        >
                          <div className="font-bold text-sm">{short}</div>
                          <div className="text-[10px]">({dow})</div>
                          <div className="flex justify-center gap-0.5 mt-1 text-gray-400 font-normal">
                            <span>朝</span><span>|</span><span>夕</span>
                          </div>
                        </th>
                      )
                    })}
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-gray-50 border-b-2 border-gray-200">
                    <td
                      style={{ width: nameColWidth, minWidth: nameColWidth }}
                      className="sticky left-0 z-10 bg-gray-50 border-r border-gray-200 px-3 py-2 font-bold text-gray-600 whitespace-nowrap"
                    >
                      合計
                    </td>
                    {dates.map(date => {
                      const bf = dStudents.filter(s => declMap.get(`${s.id}:${date}`)?.breakfast).length
                      const dn = dStudents.filter(s => declMap.get(`${s.id}:${date}`)?.dinner).length
                      return (
                        <td key={date} className="border-r border-gray-200 p-0 text-center">
                          <div className="flex justify-center items-center w-full py-2 text-base">
                            <span className={`flex-1 text-center ${bf > 0 ? 'text-gray-800 font-bold' : 'text-gray-400'}`}>{bf}</span>
                            <span className="text-gray-300">|</span>
                            <span className={`flex-1 text-center ${dn > 0 ? 'text-gray-800 font-bold' : 'text-gray-400'}`}>{dn}</span>
                          </div>
                        </td>
                      )
                    })}
                  </tr>
                  <StudentRows
                    students={dStudents}
                    declMap={declRecord}
                    dates={dates}
                    nameColWidth={nameColWidth}
                  />
                </tbody>
              </table>
            </div>
          </div>
        ))}

        <DeletedStudentsSection students={deletedStudents} />

        <AdminMgmt
          pendingAdmins={pendingAdmins ?? []}
          managedAdmins={managedAdmins}
          isViewer={isCurrentUserViewer ?? false}
        />
      </div>
    </div>
  )
}
