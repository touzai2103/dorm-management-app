import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { readAll } from '@/utils/supabase/readAll'
import StudentRows from '@/app/admin/components/StudentRows'
import StickyDateTable from '@/app/admin/components/StickyDateTable'
import FitText from '@/app/components/FitText'
import { closedHalfClass } from '@/app/admin/components/closedHalf'
import AdminHeader from '@/app/admin/components/AdminHeader'
import { fetchAdminBadges } from '@/utils/adminBadges'
import { getAdminRole } from '@/utils/isAdmin'
import { fetchBuildings, fetchClosures } from '@/utils/closures/server'
import { isMealClosed, residenceOf, type Meal } from '@/utils/closures/rules'
import { fetchEnrolledStudentsInListOrder } from '@/utils/studentOrder'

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

  const [{ data: { user } }, badges] = await Promise.all([supabase.auth.getUser(), fetchAdminBadges(adminClient)])
  if (!user) redirect('/login')
  if (!(await getAdminRole(user.id))) redirect('/')

  const today = getJSTToday()
  const dates = Array.from({ length: 15 }, (_, i) => addDays(today, i))
  const endDate = dates[dates.length - 1]

  const [students, declarations, closures, buildings] = await Promise.all([
    fetchEnrolledStudentsInListOrder(adminClient),
    readAll<{ student_id: string; date: string; breakfast: boolean | null; dinner: boolean | null }>((from, to) =>
      adminClient.from('meal_declarations')
        .select('student_id, date, breakfast, dinner')
        .gte('date', today)
        .lte('date', endDate)
        .order('date').order('student_id')
        .range(from, to)),
    fetchClosures(adminClient, today, endDate),
    fetchBuildings(adminClient),
  ])

  const declMap = new Map(
    declarations.map(d => [`${d.student_id}:${d.date}`, d])
  )
  const declRecord: Record<string, { breakfast: boolean; dinner: boolean }> = {}
  declarations.forEach(d => {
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
      <AdminHeader active="meals" badges={badges} />

      <div className="px-4 pt-6 pb-4 space-y-6">
        {/* モバイルのみ表示：今日・明日のサマリー */}
        <div className="md:hidden grid grid-cols-2 gap-3">
          {[today, addDays(today, 1)].map((date, i) => {
            const { short, dow } = formatDateLabel(date)
            return (
              <div key={date} className="bg-white rounded-2xl shadow-sm p-4">
                <div className="flex items-center gap-2 mb-3">
                  <div className={`w-12 h-12 px-1 rounded-full flex items-center justify-center text-base font-bold shrink-0 ${
                    i === 0 ? 'bg-blue-500 text-white' : 'bg-gray-200 text-gray-600'
                  }`}>
                    <FitText>{i === 0 ? '今日' : '明日'}</FitText>
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col items-center">
                    {/* 「12/22」のような長い日付や、文字を大きくする設定のスマホでも、カードからはみ出さないように縮める */}
                    <FitText className="text-[min(7.4vw,2.25rem)] font-bold text-gray-900 leading-none">{short}</FitText>
                    <div className="text-sm text-gray-500 mt-1">({dow})</div>
                  </div>
                </div>
                {sortedDormEntries.map(({ name: dorm, students: dStudents }) => {
                  const bf = countMeal(dorm, dStudents, date, 'breakfast')
                  const dn = countMeal(dorm, dStudents, date, 'dinner')
                  return (
                    <div key={dorm} className="border-t border-gray-100 pt-3 mt-3">
                      <div className="text-xs text-gray-400 mb-2">{dorm}</div>
                      <div className="grid grid-cols-2 gap-x-3 text-center">
                        <div>
                          <div className="flex min-h-9 items-center"><FitText className="text-4xl leading-none"><MealCount count={bf} className="" /></FitText></div>
                          <div className="text-xs text-gray-400 mt-1">朝食</div>
                        </div>
                        <div>
                          <div className="flex min-h-9 items-center"><FitText className="text-4xl leading-none"><MealCount count={dn} className="" /></FitText></div>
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
                        {bf === null && dn === null ? <MealCount count={null} className="" /> : (
                          <>
                            <span className="text-xs text-gray-400">朝食</span>
                            <MealCount count={bf} className="text-3xl" />
                            <span className="text-xs text-gray-400">夕食</span>
                            <MealCount count={dn} className="text-3xl" />
                          </>
                        )}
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
                if (bf === null && dn === null) {
                  return <td key={date} className="border-b-2 border-r border-gray-200 bg-gray-200 p-0 text-center text-xs text-gray-500">閉寮</td>
                }
                return (
                  <td key={date} className={`border-b-2 border-r border-gray-200 p-0 text-center ${closedHalfClass(bf === null, dn === null)}`}>
                    <div className="flex justify-center items-center w-full py-2 text-base">
                      <TotalCount count={bf} />
                      <span className={bf === null || dn === null ? 'invisible' : 'text-gray-300'}>|</span>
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

        {closures.length > 0 && (
          <p className="text-xs text-gray-700 leading-relaxed">閉寮の食事は灰色の「閉寮」になり、合計にも「未申告」にも入りません。</p>
        )}
      </div>
    </div>
  )
}
