import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import AdminMgmt from './components/AdminMgmt'
import StudentRows from './components/StudentRows'
import StickyDateTable from './components/StickyDateTable'
import DeletedStudentsSection from './components/DeletedStudentsSection'
import { fetchBuildings, fetchClosures } from '@/utils/closures/server'
import { isMealClosed, residenceOf, type Meal } from '@/utils/closures/rules'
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

// 今日・明日のまとめの食数。閉寮で止まる食事は、数の代わりに灰色の「閉寮」
function MealCount({ count, className }: { count: number | null; className: string }) {
  if (count === null) {
    return <span className="inline-block rounded-lg bg-gray-200 px-2 py-1 text-sm font-medium text-gray-600 leading-none">閉寮</span>
  }
  return <span className={`inline-block font-bold text-gray-800 leading-none ${className}`}>{count}</span>
}

// 一覧表の合計のマス
function TotalCount({ count }: { count: number | null }) {
  if (count === null) return <span className="flex-1 text-center text-xs text-gray-500">閉</span>
  return <span className={`flex-1 text-center ${count > 0 ? 'text-gray-800 font-bold' : 'text-gray-400'}`}>{count}</span>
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

  const [students, deletedStudents, { data: declarations }, closures, buildings] = await Promise.all([
    fetchEnrolledStudentsInListOrder(adminClient),
    fetchDeletedStudentsInListOrder(adminClient),
    adminClient
      .from('meal_declarations')
      .select('student_id, date, breakfast, dinner')
      .gte('date', today)
      .lte('date', endDate),
    fetchClosures(adminClient, today, endDate),
    fetchBuildings(adminClient),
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
  // 閉寮で止まる食事は、数にも未申告にも入れない
  const residences = Object.fromEntries(allStudents.map(s => [s.id, residenceOf(s.dormitory, buildings.get(s.id))]))
  // 寮の全員の食事が止まるときは null（数の代わりに「閉寮」と出す）。男子寮は、UM・二本木の両方が閉まるとき
  function countMeal(dorm: string, dStudents: typeof allStudents, date: string, meal: Meal): number | null {
    if (isMealClosed(closures, residenceOf(dorm, null), date, meal)) return null
    return dStudents.filter(s => declMap.get(`${s.id}:${date}`)?.[meal] && !isMealClosed(closures, residences[s.id], date, meal)).length
  }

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
    ...['合計', ...allStudents.map(s => s.name), ...clubHeaderLabels].map(estimateTextWidth),
    // 左上の見出し：寮の名前（text-lg なので約1.5倍）と、その下の人数
    ...sortedDormEntries.map(({ name, students: dStudents }) =>
      Math.max(Math.ceil(estimateTextWidth(name) * 1.5), estimateTextWidth(`${dStudents.length}人`))
    ),
  ) + 24

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      {/* 上向きの影：端末によってヘッダーの上にすき間ができても、下を流れる行を見せない */}
      <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 shadow-[0_-40px_0_#ebe7df] flex items-center gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
          {/* 弁当注文の管理は、右側の補助ボタン（ガイド・CSVなど）とは別の役割の機能なので左に分けて目立たせる */}
          <Link
            href="/admin/bento"
            className="shrink-0 rounded-full bg-orange-600 px-3 sm:px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-orange-700 active:scale-95 active:bg-orange-800 transition-all"
          >
            弁当注文の管理
          </Link>
          <Link
            href="/admin/duty"
            className="shrink-0 rounded-full bg-purple-600 px-3 sm:px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-purple-700 active:scale-95 active:bg-purple-800 transition-all"
          >
            当直
          </Link>
          <Link
            href="/admin/settings"
            className="shrink-0 rounded-full bg-gray-600 px-3 sm:px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-gray-700 active:scale-95 active:bg-gray-800 transition-all"
          >
            設定
          </Link>
          {(unsentBentoCount ?? 0) > 0 && (
            <Link href="/admin/bento" className="text-xs bg-red-600 text-white rounded-full px-2 py-0.5 font-medium shrink-0 active:scale-95 active:bg-red-800 transition-all duration-100">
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
          <Link
            href="/guide/staff"
            className="rounded-full border border-gray-400 px-3 py-1.5 text-xs text-gray-600 hover:border-gray-600 hover:text-gray-800 hover:bg-gray-100 active:scale-95 active:bg-gray-200 transition-all"
            aria-label="使い方ガイド"
          >
            使い方ガイド
          </Link>
          {/* CSV出力（/api/admin/csv）は使われていないため休眠中。再開するときはここにボタンを戻す */}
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
                  const bf = countMeal(dorm, dStudents, date, 'breakfast')
                  const dn = countMeal(dorm, dStudents, date, 'dinner')
                  return (
                    <div key={dorm} className="border-t border-gray-100 pt-3 mt-3">
                      <div className="text-xs text-gray-400 mb-2">{dorm}</div>
                      <div className="grid grid-cols-2 text-center">
                        <div>
                          <MealCount count={bf} className="text-4xl" />
                          <div className="text-xs text-gray-400 mt-1">朝食</div>
                        </div>
                        <div>
                          <MealCount count={dn} className="text-4xl" />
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
                    const bf = countMeal(dorm, dStudents, date, 'breakfast')
                    const dn = countMeal(dorm, dStudents, date, 'dinner')
                    return (
                      <div key={dorm} className="flex items-baseline gap-3 whitespace-nowrap">
                        <span className="text-xs text-gray-400">{dorm}</span>
                        <span className="text-xs text-gray-400">朝食</span>
                        <MealCount count={bf} className="text-3xl" />
                        <span className="text-xs text-gray-400">夕食</span>
                        <MealCount count={dn} className="text-3xl" />
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>

        {sortedDormEntries.map(({ name: dormitory, students: dStudents }) => (
          <StickyDateTable
            key={dormitory}
            title={dormitory}
            subtitle={`${dStudents.length}人`}
            nameColWidth={nameColWidth}
            dateCount={dates.length}
            dateHeaders={dates.map(date => {
              const { short, dow } = formatDateLabel(date)
              return (
                <th
                  key={date}
                  className={`bg-gray-50 border-b border-r border-gray-200 px-0 py-1.5 text-center font-medium ${
                    dow === '土' ? 'text-blue-500' : dow === '日' ? 'text-red-500' : 'text-gray-500'
                  }`}
                >
                  <div className="font-bold text-sm">{short}</div>
                  <div className="text-[10px]">({dow})</div>
                  {/* 下の ●・✕ と縦の位置がそろうよう、セルと同じ並べ方（左右に均等、間に区切り）にする */}
                  <div className="flex items-center w-full mt-1 text-gray-400 font-normal">
                    <span className="flex-1 text-center">朝</span>
                    <span className="text-gray-300">|</span>
                    <span className="flex-1 text-center">夕</span>
                  </div>
                </th>
              )
            })}
          >
            <tr className="bg-gray-50">
              <td
                style={{ width: nameColWidth, minWidth: nameColWidth }}
                className="sticky left-0 z-10 bg-gray-50 border-b-2 border-r border-gray-200 px-3 py-2 font-bold text-gray-600 whitespace-nowrap text-right"
              >
                合計
              </td>
              {dates.map(date => {
                const bf = countMeal(dormitory, dStudents, date, 'breakfast')
                const dn = countMeal(dormitory, dStudents, date, 'dinner')
                return (
                  <td key={date} className="border-b-2 border-r border-gray-200 p-0 text-center">
                    <div className="flex justify-center items-center w-full py-2 text-base">
                      <TotalCount count={bf} />
                      <span className="text-gray-300">|</span>
                      <TotalCount count={dn} />
                    </div>
                  </td>
                )
              })}
            </tr>
            <StudentRows
              students={dStudents}
              declMap={declRecord}
              closures={closures}
              residences={residences}
              dates={dates}
              nameColWidth={nameColWidth}
            />
          </StickyDateTable>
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
