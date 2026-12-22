import Link from 'next/link'
import { redirect } from 'next/navigation'
import AdminHeader from '@/app/admin/components/AdminHeader'
import { fetchAdminBadges } from '@/utils/adminBadges'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { getAdminRole } from '@/utils/isAdmin'
import { buildCells } from '@/utils/duty/cells'
import { DUTY_DORMS } from '@/utils/duty/constants'
import { fetchClosures } from '@/utils/closures/server'
import { isNightClosed } from '@/utils/closures/rules'
import { addDays, addMonths, datesOfMonth, firstDate, formatMonth, isMonth, jstToday, lastDate, monthOf, weekdayColor, weekdayOf } from '@/utils/duty/dates'
import { loadAdminMonth } from '@/utils/duty/adminData'
import { fetchFeeRates, fetchSchoolName } from '@/utils/duty/server'
import { dormTotals, summarizeByTeacher } from '@/utils/duty/summary'
import DutyMonthControls from './DutyMonthControls'
import DutyNoteForm from './DutyNoteForm'
import DutySettingsPanel from './DutySettingsPanel'

export const dynamic = 'force-dynamic'

const NAV_LINK =
  'rounded-full border border-gray-500 bg-white/70 px-3 py-1.5 text-xs text-gray-700 hover:bg-white active:scale-95 active:bg-gray-200 transition-all duration-100'

function formatClosedAt(iso: string) {
  const jst = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000)
  return `${jst.getUTCMonth() + 1}/${jst.getUTCDate()} ${String(jst.getUTCHours()).padStart(2, '0')}:${String(jst.getUTCMinutes()).padStart(2, '0')}`
}

export default async function DutyAdminPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const supabase = await createClient()
  const [{ data: { user } }, { m }] = await Promise.all([supabase.auth.getUser(), searchParams])
  if (!user) redirect('/login')
  const role = await getAdminRole(user.id)
  if (!role) redirect('/')
  const isViewer = role === 'viewer'

  const today = jstToday()
  const thisMonth = monthOf(today)
  const month = isMonth(m) ? m : thisMonth

  const admin = createAdminClient()
  const [{ records, info, teachers, furiganaOf }, feeRates, schoolName, closures, badges] = await Promise.all([
    loadAdminMonth(admin, month),
    fetchFeeRates(admin),
    fetchSchoolName(admin),
    fetchClosures(admin, firstDate(month), addDays(lastDate(month), 1)),
    fetchAdminBadges(admin),
  ])

  const cells = buildCells(records ?? [])
  const rows = summarizeByTeacher(records ?? [], furiganaOf)
  const totals = dormTotals(rows)
  const totalFee = rows.reduce((sum, r) => sum + r.fee, 0)
  const dates = datesOfMonth(month)

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <AdminHeader active="duty" badges={badges} />

      <main className="px-4 py-6 max-w-3xl mx-auto space-y-6">
        <nav className="flex items-center justify-between gap-2" aria-label="月の切り替え">
          <Link href={`/admin/duty?m=${addMonths(month, -1)}`} className={NAV_LINK}>‹ 前の月</Link>
          <span className="text-lg font-bold text-gray-900">{formatMonth(month)}</span>
          <Link href={`/admin/duty?m=${addMonths(month, 1)}`} className={NAV_LINK}>次の月 ›</Link>
        </nav>

        {records === null && (
          <p role="alert" className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            当直の記録を読み込めませんでした。時間をおいてページを開き直してください。
          </p>
        )}

        <section className="bg-white rounded-xl shadow-sm px-4 py-4 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-sm font-bold text-gray-700">{formatMonth(month)}の締め</h2>
              {info.closed_at ? (
                <p className="text-xs text-gray-500 mt-0.5">
                  締め済み（{formatClosedAt(info.closed_at)} {info.closed_by_name}）。先生の画面からは変えられません。直すときは先生の詳細画面から行い、変更履歴に残ります。
                </p>
              ) : (
                <p className="text-xs text-gray-500 mt-0.5">まだ締めていません。締めると、先生の画面からこの月を変えられなくなります。</p>
              )}
            </div>
            <Link
              href={`/admin/duty/print?m=${month}`}
              className="shrink-0 rounded-full border border-gray-400 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 active:scale-95 active:bg-gray-200 transition-all duration-100"
            >
              印刷用のページ
            </Link>
          </div>
          {!isViewer && <DutyMonthControls month={month} closed={!!info.closed_at} />}
        </section>

        <section className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100 flex items-baseline gap-2">
            <h2 className="text-sm font-bold text-gray-700">先生ごとの集計</h2>
            <span className="text-xs text-gray-400">謝礼は記録したときの額で計算</span>
          </div>
          {rows.length === 0 ? (
            <p className="px-4 py-4 text-sm text-gray-400 text-center">この月の当直の記録はありません</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-gray-500 border-b border-gray-100 align-bottom">
                    <th className="pl-4 pr-1.5 sm:pr-4 py-2 text-left font-medium whitespace-nowrap">先生</th>
                    {DUTY_DORMS.map(d => (
                      <th key={d.code} className="px-1.5 sm:px-3 py-2 text-right font-medium whitespace-nowrap">
                        {/* 狭い画面では「コーポ」で改行し、先生の名前を1行で出す幅を空ける */}
                        コーポ<br className="sm:hidden" />{d.short}
                      </th>
                    ))}
                    <th className="px-1.5 sm:px-3 py-2 text-right font-medium whitespace-nowrap">計</th>
                    <th className="pl-1.5 pr-4 sm:pl-4 py-2 text-right font-medium whitespace-nowrap">謝礼</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map(row => (
                    <tr key={row.teacherId}>
                      <td className="pl-4 pr-1.5 sm:pr-4 py-2 whitespace-nowrap">
                        <Link href={`/admin/students/${row.teacherId}`} className="text-gray-800 underline decoration-gray-300 underline-offset-2 hover:text-gray-900 active:bg-gray-200 rounded">
                          {row.name}
                        </Link>
                      </td>
                      {DUTY_DORMS.map(d => (
                        <td key={d.code} className="px-1.5 sm:px-3 py-2 text-right tabular-nums text-gray-700">{row.counts[d.code]}</td>
                      ))}
                      <td className="px-1.5 sm:px-3 py-2 text-right tabular-nums font-bold text-gray-900">{row.total}</td>
                      <td className="pl-1.5 pr-4 sm:pl-4 py-2 text-right tabular-nums text-gray-900 whitespace-nowrap">{row.fee.toLocaleString('ja-JP')}円</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-gray-200 bg-gray-50">
                    <td className="pl-4 pr-1.5 sm:pr-4 py-2 text-xs font-bold text-gray-700 whitespace-nowrap">合計</td>
                    {DUTY_DORMS.map(d => (
                      <td key={d.code} className="px-1.5 sm:px-3 py-2 text-right tabular-nums text-gray-700">{totals[d.code]}</td>
                    ))}
                    <td className="px-1.5 sm:px-3 py-2 text-right tabular-nums font-bold text-gray-900">{totals.um + totals.nihongi}</td>
                    <td className="pl-1.5 pr-4 sm:pl-4 py-2 text-right tabular-nums font-bold text-gray-900 whitespace-nowrap">{totalFee.toLocaleString('ja-JP')}円</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        <section className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100 flex items-baseline gap-2">
            <h2 className="text-sm font-bold text-gray-700">日ごとの当直</h2>
            <span className="text-xs text-gray-400">名前を押すとその先生の詳細画面へ</span>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 border-b border-gray-100">
                <th className="px-4 py-2 text-left font-medium w-24">日付</th>
                {DUTY_DORMS.map(d => (
                  <th key={d.code} className="px-3 py-2 text-left font-medium">{d.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dates.map((date, idx) => (
                <tr key={date} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#ebe7df]'}>
                  <td className="px-4 py-1.5 whitespace-nowrap text-gray-800">
                    {Number(date.slice(5, 7))}/{Number(date.slice(8))}
                    <span className={`ml-0.5 text-xs ${weekdayColor(date)}`}>({weekdayOf(date)})</span>
                    {date === today && <span className="ml-1 text-[10px] font-semibold text-blue-600">今日</span>}
                  </td>
                  {DUTY_DORMS.map(d => {
                    const cell = cells[date]?.[d.code]
                    return (
                      <td key={d.code} className="px-3 py-1.5">
                        {cell ? (
                          <Link href={`/admin/students/${cell.teacherId}`} className="text-gray-800 hover:underline active:bg-gray-200 rounded">
                            {cell.teacherName}
                          </Link>
                        ) : isNightClosed(closures, d.code, date) ? (
                          <span className="rounded bg-gray-200 px-1.5 py-0.5 text-xs text-gray-600">閉寮</span>
                        ) : null}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <DutyNoteForm key={month} month={month} initialNote={info.note} isViewer={isViewer} />

        <section className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
            <h2 className="text-sm font-bold text-gray-700">当直ありの先生</h2>
          </div>
          {teachers.length === 0 ? (
            <p className="px-4 py-4 text-sm text-gray-400 text-center">名簿に部活が「教師」の人がいません</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {teachers.map(t => (
                <li key={t.id}>
                  <Link
                    href={`/admin/students/${t.id}`}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-gray-50 active:bg-gray-200 transition-colors duration-100"
                  >
                    <span className="text-sm text-gray-800">{t.name}</span>
                    <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${t.dutyEnabled ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-500'}`}>
                      {t.dutyEnabled ? '当直あり' : '当直なし'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="px-4 py-2.5 text-xs text-gray-500 border-t border-gray-100">
            当直のボタンは「当直あり」の先生にだけ出ます。切り替えは先生の詳細画面で行います。
          </p>
        </section>

        <DutySettingsPanel feeRates={feeRates} schoolName={schoolName} isViewer={isViewer} today={today} />
      </main>
    </div>
  )
}
