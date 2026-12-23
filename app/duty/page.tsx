import Link from 'next/link'
import { redirect } from 'next/navigation'
import BackLink from '@/app/components/BackLink'
import DutyDayButtons from '@/app/components/DutyDayButtons'
import DutyToast from '@/app/components/DutyToast'
import { fetchClosures } from '@/utils/closures/server'
import { closureNameOn, isNightClosed } from '@/utils/closures/rules'
import { fetchTeachers } from '@/utils/duty/adminData'
import { shortTeacherNames } from '@/utils/duty/names'
import { DUTY_DORMS } from '@/utils/duty/constants'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { buildCells, countMissing, emptyDay } from '@/utils/duty/cells'
import { addDays, addMonths, datesOfMonth, dayOf, firstDate, formatMonth, isMonth, jstHour, jstToday, lastDate, monthOf, weekdayOf } from '@/utils/duty/dates'
import { canTeacherEdit, TONIGHT_OPENS_HOUR } from '@/utils/duty/rules'
import { fetchClosedMonths, fetchDutyTeacher, fetchFirstDutyDate, fetchMonthRecords } from '@/utils/duty/server'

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

  const [records, closed, startDate, closures, teachers] = await Promise.all([
    fetchMonthRecords(admin, month),
    fetchClosedMonths(admin, [month]),
    fetchFirstDutyDate(admin),
    fetchClosures(admin, firstDate(month), addDays(lastDate(month), 1)),
    fetchTeachers(admin),
  ])
  // 使い始めた日より前の空きは「未記録」として目立たせない
  const startedAt = startDate ?? today
  const cells = buildCells(records ?? [])
  // 名簿から外れた先生の記録もあるので、名簿と記録の両方の名前で、同じ名字がいるかを見る
  const shortNames = shortTeacherNames([
    ...(records ?? []).map(r => ({ id: r.teacher_student_id, name: r.teacher_name })),
    ...teachers,
  ])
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

        {/* ホームの紫の帯と同じ形：月の切り替えと泊数を1行に、説明は小さく */}
        <div className="px-4 py-2.5 bg-purple-50 border-b border-purple-100 space-y-1.5">
          <nav className="flex items-center gap-2" aria-label="月の切り替え">
            <Link href={`/duty?m=${addMonths(month, -1)}`} className="rounded-full border border-purple-300 bg-white px-3 py-1 text-xs text-purple-700 hover:bg-purple-50 active:scale-95 active:bg-purple-100 transition-all duration-100 shrink-0" aria-label="前の月">‹</Link>
            <span className="text-sm font-bold text-purple-800">{formatMonth(month)}</span>
            {month < thisMonth ? (
              <Link href={`/duty?m=${addMonths(month, 1)}`} className="rounded-full border border-purple-300 bg-white px-3 py-1 text-xs text-purple-700 hover:bg-purple-50 active:scale-95 active:bg-purple-100 transition-all duration-100 shrink-0" aria-label="次の月">›</Link>
            ) : (
              <span className="px-3 py-1 text-xs text-transparent select-none" aria-hidden="true">›</span>
            )}
            <span className="ml-auto text-xs text-purple-700 shrink-0">{mine.length}泊</span>
          </nav>
          {isClosed ? (
            <p className="text-xs text-purple-700">この月は締められています。直すときは寮の管理者に伝えてください。</p>
          ) : anyEditable ? (
            <div className="text-sm text-purple-800 leading-relaxed">
              {/* 夜の日付か朝の日付かで迷わないよう、決まりを1行で言い、その日の実際の日付で例を出す。文字の大きさ・太さ・色はどの行もそろえる */}
              <p>当直に入った日を押してください。</p>
              {/* 昨夜が一覧にない月を開いているときは、例を出すとかえって迷うので出さない */}
              {monthOf(yesterday) === month && (
                <p>例：昨夜から今朝までの当直 → <span className="whitespace-nowrap">{shortDate(yesterday)}</span></p>
              )}
              <p>
                もう一度押すと取り消し。灰色は押せません。
                {month === thisMonth && dayOf(today) === 1 && '昨夜（前の月の末日）の分は「‹」で前の月を開いて記録します。'}
              </p>
            </div>
          ) : (
            <p className="text-xs text-purple-700">この月は記録できる期間を過ぎています。直すときは寮の管理者に伝えてください。</p>
          )}
        </div>

        <div>
          {records === null ? (
            <p role="alert" className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              当直の記録を読み込めませんでした。時間をおいてページを開き直してください。
            </p>
          ) : (
            <ul>
              {dates.map((date, idx) => {
                const editable = canTeacherEdit(date, today, closed, hour)
                const closedDorms = DUTY_DORMS.filter(d => isNightClosed(closures, d.code, date)).map(d => d.code)
                const closureName = closedDorms.length > 0 ? closureNameOn(closures, closedDorms[0], date) : null
                // ホームの「未記録○件」と同じ数え方。どの日の分かが分かるよう、日付の下に印を付ける
                const missing = editable && date < today && date >= startedAt
                  ? countMissing(cells, [date], closures)
                  : 0
                return (
                  <li key={date} className={`px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#ebe7df]'}`}>
                    {/* 日付はホームの食事の一覧と同じ書き方（土日は日付ごと青・赤） */}
                    <div className="flex-1 min-w-[72px]">
                      <div className={`text-xl font-bold whitespace-nowrap ${dateColor(date)}`}>
                        {Number(date.slice(5, 7))}/{Number(date.slice(8))}
                        <span>({weekdayOf(date)})</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                      {/* 泊まった夜の日付で記録するので、翌朝に開いても迷わないよう「今夜」「昨夜」と添える */}
                      {date === today && (
                        <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">今夜</span>
                      )}
                      {date === yesterday && (
                        <span className="text-xs font-semibold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded">昨夜</span>
                      )}
                      {missing > 0 && (
                        <span className="text-xs font-semibold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded whitespace-nowrap">
                          未記録{missing > 1 && ` ${missing}件`}
                        </span>
                      )}
                      {date === today && tonightLocked && (
                        <span className="text-xs text-gray-400 whitespace-nowrap">正午から</span>
                      )}
                      </div>
                      {closureName && <div className="mt-0.5 max-w-[8rem] truncate text-xs text-gray-500">{closureName}</div>}
                    </div>
                      <DutyDayButtons
                        date={date}
                        cells={cells[date] ?? emptyDay()}
                        myId={teacher.id}
                        shortNames={shortNames}
                        closedDorms={closedDorms}
                        editable={editable}
                      />
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
      <DutyToast />
    </div>
  )
}

// 12/22(火)
function shortDate(date: string): string {
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8))}(${weekdayOf(date)})`
}

// ホームの食事の一覧と同じ色（土曜は青、日曜は赤、平日は濃い灰色）
function dateColor(date: string): string {
  const w = weekdayOf(date)
  return w === '土' ? 'text-blue-500' : w === '日' ? 'text-red-500' : 'text-gray-900'
}
