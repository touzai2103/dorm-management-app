import Link from 'next/link'
import { redirect } from 'next/navigation'
import BackLink from '@/app/components/BackLink'
import DutyDayButtons from '@/app/components/DutyDayButtons'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { buildCells, emptyDay } from '@/utils/duty/cells'
import { PREV_MONTH_GRACE_DAYS } from '@/utils/duty/constants'
import { addDays, addMonths, datesOfMonth, dayOf, formatMonth, isMonth, jstHour, jstToday, monthOf, weekdayColor, weekdayOf } from '@/utils/duty/dates'
import { canTeacherEdit, TONIGHT_OPENS_HOUR } from '@/utils/duty/rules'
import { fetchClosedMonths, fetchDutyTeacher, fetchFirstDutyDate, fetchMonthRecords, teacherLabel } from '@/utils/duty/server'

// ログイン中の先生ごとに内容が変わるため、毎回その場で作る
export const dynamic = 'force-dynamic'

async function currentStudentId(): Promise<string | null> {
  const devStudentId = process.env.NODE_ENV === 'development' ? process.env.DEV_PREVIEW_STUDENT_ID : undefined
  if (devStudentId) return devStudentId
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: link } = await supabase
    .from('student_auth_links')
    .select('student_id')
    .eq('auth_uid', user.id)
    .maybeSingle()
  return link?.student_id ?? null
}

// 先生の当直のページ。今月の日付が並び、まとめて記録できる（翌月3日までは前の月も）
export default async function DutyPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const [studentId, { m }] = await Promise.all([currentStudentId(), searchParams])
  if (!studentId) redirect('/')

  const admin = createAdminClient()
  const teacher = await fetchDutyTeacher(admin, studentId)
  if (!teacher) redirect('/')

  const today = jstToday()
  const yesterday = addDays(today, -1)
  const hour = jstHour()
  const thisMonth = monthOf(today)
  const tonightLocked = hour < TONIGHT_OPENS_HOUR
  // 毎月1日の正午前は、記録するのは昨夜（前の月の末日）の分なので、最初から前の月を開く
  const defaultMonth = dayOf(today) === 1 && tonightLocked ? addMonths(thisMonth, -1) : thisMonth
  // 見られるのは今月まで（未来の月は出さない）
  const month = isMonth(m) && m <= thisMonth ? m : defaultMonth

  const [records, closed, firstDate] = await Promise.all([
    fetchMonthRecords(admin, month),
    fetchClosedMonths(admin, [month]),
    fetchFirstDutyDate(admin),
  ])
  // 使い始めた日より前の空きは「未記録」として目立たせない
  const startedAt = firstDate ?? today
  const cells = buildCells(records ?? [])
  const mine = (records ?? []).filter(r => r.teacher_student_id === teacher.id)
  const isClosed = closed.has(month)
  const dates = datesOfMonth(month).filter(d => d <= today).reverse()
  // 今夜の分が正午待ちなだけなら「期間を過ぎた」とは言わない
  const anyEditable = dates.some(d => canTeacherEdit(d, today, closed, d === today ? TONIGHT_OPENS_HOUR : hour))

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <div className="max-w-lg mx-auto">
        <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
          <BackLink href="/" />
          <h1 className="text-base font-bold text-gray-900 flex-1">当直の記録</h1>
        </header>

        <div className="p-4 space-y-4">
          <nav className="flex items-center justify-between gap-2" aria-label="月の切り替え">
            <Link
              href={`/duty?m=${addMonths(month, -1)}`}
              className="rounded-full border border-gray-500 bg-white/70 px-3 py-1.5 text-xs text-gray-700 hover:bg-white active:scale-95 active:bg-gray-200 transition-all duration-100"
            >
              ‹ 前の月
            </Link>
            <span className="text-base font-bold text-gray-900">{formatMonth(month)}</span>
            {month < thisMonth ? (
              <Link
                href={`/duty?m=${addMonths(month, 1)}`}
                className="rounded-full border border-gray-500 bg-white/70 px-3 py-1.5 text-xs text-gray-700 hover:bg-white active:scale-95 active:bg-gray-200 transition-all duration-100"
              >
                次の月 ›
              </Link>
            ) : (
              <span className="px-3 py-1.5 text-xs text-transparent select-none" aria-hidden="true">次の月 ›</span>
            )}
          </nav>

          <section className="bg-white rounded-xl shadow-sm px-4 py-3 space-y-1">
            <p className="text-sm text-gray-800">
              {teacherLabel(teacher.name)}の{formatMonth(month)}の当直：
              <span className="font-bold text-purple-700"> {mine.length}泊</span>
            </p>
            {isClosed ? (
              <p className="text-xs text-gray-500">この月は締められています。直すときは寮の管理者に伝えてください。</p>
            ) : anyEditable ? (
              <p className="text-xs text-gray-500">
                泊まった夜の日付で記録します。記録できるのは今月の分です（毎月{PREV_MONTH_GRACE_DAYS}日までは前の月の分も）。押し間違えたら、もう一度押すと取り消せます。
                {month === thisMonth && dayOf(today) === 1 && '昨夜（前の月の末日）の分は「前の月」で記録します。'}
              </p>
            ) : (
              <p className="text-xs text-gray-500">この月は記録できる期間を過ぎています。直すときは寮の管理者に伝えてください。</p>
            )}
          </section>

          {records === null ? (
            <p role="alert" className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              当直の記録を読み込めませんでした。時間をおいてページを開き直してください。
            </p>
          ) : (
            <ul className="bg-white rounded-xl shadow-sm divide-y divide-gray-100 overflow-hidden">
              {dates.map((date, idx) => {
                const editable = canTeacherEdit(date, today, closed, hour)
                return (
                  <li key={date} className={`px-4 py-3 flex items-center gap-3 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#ebe7df]'}`}>
                    <div className="w-16 shrink-0">
                      <div className="text-lg font-bold text-gray-900 whitespace-nowrap">
                        {Number(date.slice(5, 7))}/{Number(date.slice(8))}
                        <span className={`text-sm ${weekdayColor(date)}`}>({weekdayOf(date)})</span>
                      </div>
                      {/* 泊まった夜の日付で記録するので、翌朝に開いても迷わないよう「今夜」「昨夜」と添える */}
                      {date === today && (
                        <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">今夜</span>
                      )}
                      {date === today && tonightLocked && (
                        <div className="text-[10px] text-gray-500 mt-0.5 whitespace-nowrap">正午から記録</div>
                      )}
                      {date === yesterday && (
                        <span className="text-xs font-semibold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded">昨夜</span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <DutyDayButtons
                        date={date}
                        cells={cells[date] ?? emptyDay()}
                        myId={teacher.id}
                        editable={editable}
                        highlightMissing={editable && date < today && date >= startedAt}
                        opensLater={date === today && tonightLocked}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
