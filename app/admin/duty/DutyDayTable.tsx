'use client'

import { Fragment, useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useAppRouter } from '@/app/components/useAppRouter'
import { adminAddDuty, adminDeleteDuty, adminMoveDuty, type DutyActionResult } from '@/app/actions/duty'
import { DUTY_DORMS, dormLabel, type DutyDorm } from '@/utils/duty/constants'
import { formatMonthDay, weekdayColor, weekdayOf } from '@/utils/duty/dates'

// 記録のないマス：missing＝未記録（昨日までの空き）、addable＝空きだが未記録には数えない日（今夜・使い始める前）、
// closed＝閉寮、future＝明日以降
export type DutyDayCell =
  | { kind: 'record'; recordId: string; teacherId: string; teacherName: string }
  | { kind: 'missing' | 'addable' | 'closed' | 'future' }
export type DutyDayRow = { date: string; cells: Record<DutyDorm, DutyDayCell> }

type Teacher = { id: string; name: string; dutyEnabled: boolean }

// 日ごとの当直の表。管理者は、空いているマスを押すとその場で先生を選んで記録でき、名前を押すと寮の変更・削除ができる
export default function DutyDayTable({
  rows,
  teachers,
  today,
  closed,
  isViewer,
}: {
  rows: DutyDayRow[]
  teachers: Teacher[]
  today: string
  closed: boolean
  isViewer: boolean
}) {
  // 追加・変更の欄は保存すると消えるので、描き直しも受け持つ useAppRouter は、消えないこの表で持つ
  const router = useAppRouter()
  const [open, setOpen] = useState<{ date: string; dorm: DutyDorm } | null>(null)

  return (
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
        {rows.map(({ date, cells }, idx) => {
          const stripe = idx % 2 === 0 ? 'bg-white' : 'bg-[#ebe7df]'
          const openDorm = open?.date === date ? open.dorm : null
          const openCell = openDorm && cells[openDorm]
          const done = () => {
            setOpen(null)
            router.refresh()
          }
          return (
            <Fragment key={date}>
              <tr className={stripe}>
                <td className="px-4 py-1.5 whitespace-nowrap text-gray-800">
                  {Number(date.slice(5, 7))}/{Number(date.slice(8))}
                  <span className={`ml-0.5 text-xs ${weekdayColor(date)}`}>({weekdayOf(date)})</span>
                  {date === today && <span className="ml-1 text-[10px] font-semibold text-blue-600">今日</span>}
                </td>
                {DUTY_DORMS.map(({ code, label }) => {
                  const cell = cells[code]
                  return (
                    <td key={code} className="px-3 py-1.5">
                      {cell.kind === 'record' && !isViewer ? (
                        <button
                          type="button"
                          aria-expanded={openDorm === code}
                          aria-label={`${formatMonthDay(date)}の${label}、${cell.teacherName}の記録を変更・削除する`}
                          onClick={() => setOpen(openDorm === code ? null : { date, dorm: code })}
                          className="rounded py-0.5 text-left text-gray-800 underline decoration-gray-300 underline-offset-2 hover:text-gray-900 active:scale-95 active:bg-gray-200 transition-all duration-100"
                        >
                          {cell.teacherName}
                        </button>
                      ) : cell.kind === 'record' ? (
                        <Link href={`/admin/students/${cell.teacherId}`} className="text-gray-800 hover:underline active:bg-gray-200 rounded">
                          {cell.teacherName}
                        </Link>
                      ) : cell.kind === 'closed' ? (
                        <span className="rounded bg-gray-200 px-1.5 py-0.5 text-xs text-gray-600">閉寮</span>
                      ) : cell.kind === 'future' ? null : isViewer ? (
                        cell.kind === 'missing' && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800">未記録</span>
                        )
                      ) : (
                        <button
                          type="button"
                          aria-expanded={openDorm === code}
                          aria-label={`${formatMonthDay(date)}の${label}に記録を追加する${cell.kind === 'missing' ? '（未記録）' : ''}`}
                          onClick={() => setOpen(openDorm === code ? null : { date, dorm: code })}
                          className={`rounded-lg border px-2.5 py-1 text-xs whitespace-nowrap active:scale-95 transition-all duration-100 ${
                            cell.kind === 'missing'
                              ? 'border-amber-400 bg-amber-100 font-semibold text-amber-800 hover:bg-amber-200 active:bg-amber-300'
                              : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50 active:bg-gray-200'
                          }`}
                        >
                          {cell.kind === 'missing' ? '未記録 ＋' : '＋'}
                        </button>
                      )}
                    </td>
                  )
                })}
              </tr>
              {openDorm && openCell?.kind === 'record' && (
                <tr className={stripe}>
                  <td colSpan={DUTY_DORMS.length + 1} className="px-4 pb-3 pt-1">
                    <EditForm
                      key={openCell.recordId}
                      date={date}
                      dorm={openDorm}
                      recordId={openCell.recordId}
                      teacherName={openCell.teacherName}
                      closed={closed}
                      onClose={() => setOpen(null)}
                      onSaved={done}
                    />
                  </td>
                </tr>
              )}
              {openDorm && openCell?.kind !== 'record' && (
                <tr className={stripe}>
                  <td colSpan={DUTY_DORMS.length + 1} className="px-4 pb-3 pt-1">
                    <AddForm
                      key={openDorm}
                      date={date}
                      dorm={openDorm}
                      // 同じ夜にもう一方の寮で記録のある先生は選べない
                      teachers={teachers.filter(t => !DUTY_DORMS.some(({ code }) => {
                        const c = cells[code]
                        return c.kind === 'record' && c.teacherId === t.id
                      }))}
                      closed={closed}
                      onClose={() => setOpen(null)}
                      onAdded={done}
                    />
                  </td>
                </tr>
              )}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}

function AddForm({
  date,
  dorm,
  teachers,
  closed,
  onClose,
  onAdded,
}: {
  date: string
  dorm: DutyDorm
  teachers: Teacher[]
  closed: boolean
  onClose: () => void
  onAdded: () => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [teacherId, setTeacherId] = useState('')
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const groups = [
    { label: '当直あり', items: teachers.filter(t => t.dutyEnabled) },
    { label: '当直なし', items: teachers.filter(t => !t.dutyEnabled) },
  ].filter(g => g.items.length > 0)

  // 画面の下のほうで開いたときも、「追加」のボタンまで見えるようにする
  useEffect(() => {
    boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [])

  function add() {
    setError(null)
    start(async () => {
      let result
      try {
        result = await adminAddDuty(teacherId, date, dorm)
      } catch {
        result = { ok: false as const, message: '保存できませんでした。電波の良いところで、もう一度押してください。' }
      }
      if (!result.ok) {
        setError(result.message)
        return
      }
      onAdded()
    })
  }

  return (
    <div ref={boxRef} className="scroll-mb-4 rounded-xl border border-gray-300 bg-white p-3 space-y-2 animate-page-in">
      <p className="text-sm font-bold text-gray-800">{formatMonthDay(date)}の{dormLabel(dorm)}に当直した先生を選んでください</p>
      {closed && <p className="text-xs text-gray-500">締め済みの月です。追加すると変更履歴に残ります。</p>}
      {/* ブラウザの選択リストは、開く位置や文字の大きさを決められず見づらいことがあるので、名前をその場に並べる */}
      <div role="radiogroup" aria-label="当直した先生" className="space-y-2">
        {groups.map(g => (
          <div key={g.label}>
            {/* 「当直なし」の先生もいるときだけ、見出しで分ける */}
            {groups.length > 1 && <p className="mb-1 text-xs text-gray-500">{g.label}</p>}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {g.items.map(t => {
                const selected = teacherId === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={pending}
                    onClick={() => setTeacherId(t.id)}
                    className={`min-h-11 rounded-xl border-2 px-2 py-2 text-sm active:scale-95 transition-all duration-100 ${
                      selected
                        ? 'border-purple-600 bg-purple-600 font-bold text-white'
                        : 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50 active:bg-gray-200'
                    }`}
                  >
                    {t.name}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
        {groups.length === 0 && <p className="text-sm text-gray-500">選べる先生がいません</p>}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 py-2 text-sm rounded-xl border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 active:scale-95 active:bg-gray-100 transition-all duration-100"
        >
          やめる
        </button>
        <button
          type="button"
          disabled={!teacherId || pending}
          onClick={add}
          className="flex-1 py-2 text-sm rounded-xl bg-blue-600 font-medium text-white hover:bg-blue-700 active:scale-95 active:bg-blue-800 transition-all duration-100 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {pending ? '追加しています…' : '追加'}
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  )
}

// 記録のある日の欄：もう一方の寮への変更と、削除（削除は確認してから）
function EditForm({
  date,
  dorm,
  recordId,
  teacherName,
  closed,
  onClose,
  onSaved,
}: {
  date: string
  dorm: DutyDorm
  recordId: string
  teacherName: string
  closed: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [confirming, setConfirming] = useState(false)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const other = DUTY_DORMS.find(d => d.code !== dorm)!

  // 画面の下のほうで開いたときも、ボタンや失敗の理由まで見えるようにする
  useEffect(() => {
    boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [confirming, error])

  function run(action: () => Promise<DutyActionResult>) {
    setError(null)
    start(async () => {
      let result: DutyActionResult
      try {
        result = await action()
      } catch {
        result = { ok: false, message: '保存できませんでした。電波の良いところで、もう一度押してください。' }
      }
      if (!result.ok) {
        setError(result.message)
        return
      }
      onSaved()
    })
  }

  const cancelClass =
    'flex-1 py-2 text-sm rounded-xl border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 active:scale-95 active:bg-gray-100 transition-all duration-100 disabled:opacity-60'

  return (
    <div
      ref={boxRef}
      role={confirming ? 'alertdialog' : undefined}
      aria-label={confirming ? '当直の記録の削除' : undefined}
      className={`scroll-mb-4 rounded-xl p-3 space-y-2 animate-page-in ${confirming ? 'border-2 border-red-300 bg-red-50' : 'border border-gray-300 bg-white'}`}
    >
      <p className="text-sm font-bold text-gray-800">
        {formatMonthDay(date)}の{dormLabel(dorm)}：{teacherName}
        {confirming && <span className="block font-normal">この記録を削除しますか？</span>}
      </p>
      {closed && <p className="text-xs text-gray-500">締め済みの月です。直すと変更履歴に残ります。</p>}
      {confirming ? (
        <div className="flex gap-2">
          <button type="button" disabled={pending} onClick={() => { setConfirming(false); setError(null) }} className={cancelClass}>
            やめる
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => adminDeleteDuty(recordId))}
            className="flex-1 py-2 text-sm rounded-xl bg-red-600 font-medium text-white hover:bg-red-700 active:scale-95 active:bg-red-800 transition-all duration-100 disabled:opacity-60"
          >
            {pending ? '削除しています…' : '削除する'}
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => adminMoveDuty(recordId, other.code))}
            className="w-full py-2 text-sm rounded-xl bg-blue-600 font-medium text-white hover:bg-blue-700 active:scale-95 active:bg-blue-800 transition-all duration-100 disabled:opacity-60"
          >
            {pending ? '変えています…' : `${other.label}に変える`}
          </button>
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={onClose} className={cancelClass}>やめる</button>
            <button
              type="button"
              disabled={pending}
              onClick={() => { setConfirming(true); setError(null) }}
              className="flex-1 py-2 text-sm rounded-xl border border-red-300 bg-white text-red-600 hover:bg-red-50 active:scale-95 active:bg-red-100 transition-all duration-100 disabled:opacity-60"
            >
              記録を削除
            </button>
          </div>
        </>
      )}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
