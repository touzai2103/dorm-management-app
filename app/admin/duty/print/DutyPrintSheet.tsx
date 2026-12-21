import { DUTY_DORMS, type DutyDorm } from '@/utils/duty/constants'
import { datesOfMonth, formatWarekiPeriod, weekdayOf } from '@/utils/duty/dates'
import type { TeacherDutyRow } from '@/utils/duty/summary'

const STAMPS = ['校長', '副校長', '事務長', '担当者']

// 印刷する紙の中身（A4横）
export default function DutyPrintSheet({
  month,
  rows,
  totals,
  note,
  schoolName,
}: {
  month: string
  rows: TeacherDutyRow[]
  totals: Record<DutyDorm, number>
  note: string
  schoolName: string
}) {
  const dates = datesOfMonth(month)
  const cell = 'border border-gray-800 text-center'
  return (
        <div className="mx-auto w-[277mm] min-w-[277mm] bg-white p-[6mm] print:p-0 text-gray-900 text-[10px] leading-tight shadow-sm print:shadow-none">
          <div className="flex items-end justify-between gap-4">
            <table className="border-collapse">
              <thead>
                <tr>{STAMPS.map(s => <th key={s} className={`${cell} w-[16mm] py-0.5 font-normal`}>{s}</th>)}</tr>
              </thead>
              <tbody>
                <tr>{STAMPS.map(s => <td key={s} className={`${cell} h-[14mm]`} />)}</tr>
              </tbody>
            </table>
            <div className="flex-1 text-center">
              <h2 className="text-[15px] font-bold tracking-wider">当直記録（{formatWarekiPeriod(month)}）</h2>
              <p className="text-[10px] mt-0.5">{DUTY_DORMS.map(d => d.label).join('・')}</p>
            </div>
            <div className="w-[64mm] text-right text-[11px]">{schoolName}</div>
          </div>

          <table className="mt-2 w-full border-collapse table-fixed">
            <colgroup>
              <col className="w-[20mm]" />
              <col className="w-[18mm]" />
              {dates.map(d => <col key={d} />)}
              <col className="w-[8mm]" />
              <col className="w-[8mm]" />
            </colgroup>
            <thead>
              <tr>
                <th className={`${cell} font-normal`} colSpan={2}>日</th>
                {dates.map(d => <th key={d} className={`${cell} font-normal py-0.5`}>{Number(d.slice(8))}</th>)}
                <th className={`${cell} font-normal`} rowSpan={2}>回数</th>
                <th className={`${cell} font-normal`} rowSpan={2}>計</th>
              </tr>
              <tr>
                <th className={`${cell} font-normal`} colSpan={2}>曜日</th>
                {dates.map(d => <th key={d} className={`${cell} font-normal py-0.5`}>{weekdayOf(d)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td className={`${cell} h-[9mm] text-gray-500`} colSpan={dates.length + 4}>この月の当直の記録はありません</td>
                </tr>
              )}
              {rows.flatMap(row => {
                const dorms = DUTY_DORMS.filter(d => row.counts[d.code] > 0)
                return dorms.map((d, i) => (
                  <tr key={`${row.teacherId}-${d.code}`}>
                    {i === 0 && <td className={`${cell} px-0.5`} rowSpan={dorms.length}>{row.name}</td>}
                    <td className={`${cell} px-0.5 text-[9px] whitespace-nowrap`}>{d.label}</td>
                    {dates.map(date => (
                      <td key={date} className={`${cell} h-[7mm]`}>{row.dates[d.code].has(date) ? '○' : ''}</td>
                    ))}
                    <td className={`${cell} tabular-nums`}>{row.counts[d.code]}</td>
                    {i === 0 && <td className={`${cell} tabular-nums font-bold`} rowSpan={dorms.length}>{row.total}</td>}
                  </tr>
                ))
              })}
              <tr>
                <td className={`${cell} px-0.5`} rowSpan={DUTY_DORMS.length}>寮ごとの計</td>
                <td className={`${cell} px-0.5 text-[9px] whitespace-nowrap`}>{DUTY_DORMS[0].label}</td>
                <td className={cell} colSpan={dates.length} />
                <td className={`${cell} tabular-nums`}>{totals[DUTY_DORMS[0].code]}</td>
                <td className={`${cell} tabular-nums font-bold`} rowSpan={DUTY_DORMS.length}>{totals.um + totals.nihongi}</td>
              </tr>
              {DUTY_DORMS.slice(1).map(d => (
                <tr key={d.code}>
                  <td className={`${cell} px-0.5 text-[9px] whitespace-nowrap`}>{d.label}</td>
                  <td className={cell} colSpan={dates.length} />
                  <td className={`${cell} tabular-nums`}>{totals[d.code]}</td>
                </tr>
              ))}
              <tr>
                <td className={`${cell}`} colSpan={2}>備考</td>
                <td className={`${cell} h-[14mm] px-1 text-left align-top whitespace-pre-wrap`} colSpan={dates.length + 2}>{note}</td>
              </tr>
            </tbody>
          </table>
        </div>
  )
}
