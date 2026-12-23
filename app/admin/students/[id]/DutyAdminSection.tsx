'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useAppRouter } from '@/app/components/useAppRouter'
import { adminAddDuty, adminDeleteDuty, adminMoveDuty, setDutyEnabled } from '@/app/actions/duty'
import { DUTY_DORMS, dormLabel, type DutyDorm } from '@/utils/duty/constants'
import { addMonths, formatMonth, formatMonthDay, monthOf } from '@/utils/duty/dates'

export type DutyLog = {
  id: string
  duty_date: string
  action: 'add' | 'move' | 'delete'
  dorm: DutyDorm
  prev_dorm: DutyDorm | null
  changed_by_name: string
  changed_by_role: 'teacher' | 'admin'
  changed_at: string
}

type Record = { id: string; duty_date: string; dorm: DutyDorm; fee_yen: number }

function formatTime(iso: string) {
  const jst = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000)
  return `${jst.getUTCMonth() + 1}/${jst.getUTCDate()} ${String(jst.getUTCHours()).padStart(2, '0')}:${String(jst.getUTCMinutes()).padStart(2, '0')}`
}

function logText(log: DutyLog) {
  if (log.action === 'add') return `${dormLabel(log.dorm)}を記録`
  if (log.action === 'delete') return `${dormLabel(log.dorm)}を削除`
  return `${dormLabel(log.prev_dorm ?? log.dorm)} → ${dormLabel(log.dorm)}`
}

const NAV_LINK =
  'rounded-full border border-gray-300 px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-50 active:scale-95 active:bg-gray-200 transition-all duration-100'

function RecordRow({ record, isViewer, onError }: { record: Record; isViewer: boolean; onError: (text: string | null) => void }) {
  const router = useAppRouter()
  const [pending, start] = useTransition()
  const [confirming, setConfirming] = useState(false)
  const other = DUTY_DORMS.find(d => d.code !== record.dorm)!

  function run(action: () => Promise<{ ok: boolean; message?: string }>) {
    onError(null)
    start(async () => {
      const result = await action()
      if (!result.ok) onError(result.message ?? '保存できませんでした。もう一度お試しください。')
      router.refresh()
    })
  }

  return (
    <li className="px-4 py-2.5 space-y-2">
      <div className="flex items-center gap-3">
        <span className="text-sm font-medium text-gray-800 w-24 shrink-0">{formatMonthDay(record.duty_date)}</span>
        <span className="text-sm text-gray-700 flex-1 min-w-0">{dormLabel(record.dorm)}</span>
        {!isViewer && (
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => adminMoveDuty(record.id, other.code))}
              className="rounded-lg border border-gray-300 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50 active:scale-95 active:bg-gray-200 transition-all duration-100 disabled:opacity-60"
            >
              {other.label}に変える
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setConfirming(c => !c)}
              className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50 active:scale-95 active:bg-red-100 transition-all duration-100 disabled:opacity-60"
            >
              削除
            </button>
          </div>
        )}
      </div>
      {confirming && (
        <div role="alertdialog" aria-label="当直の記録の削除" className="rounded-xl border-2 border-red-300 bg-red-50 p-3 space-y-2 animate-page-in">
          <p className="text-sm text-gray-800">{formatMonthDay(record.duty_date)}の{dormLabel(record.dorm)}の記録を削除しますか？</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="flex-1 py-2 text-sm rounded-xl border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 active:scale-95 active:bg-gray-100 transition-all duration-100"
            >
              やめる
            </button>
            <button
              type="button"
              onClick={() => { setConfirming(false); run(() => adminDeleteDuty(record.id)) }}
              className="flex-1 py-2 text-sm rounded-xl bg-red-600 font-medium text-white hover:bg-red-700 active:scale-95 active:bg-red-800 transition-all duration-100"
            >
              削除する
            </button>
          </div>
        </div>
      )}
    </li>
  )
}

// 先生（部活が「教師」）の詳細画面に出す当直の欄：当直あり／なし、月ごとの記録の追加・寮の変更・削除、変更履歴
export default function DutyAdminSection({
  studentId,
  enabled,
  month,
  today,
  records,
  closed,
  logs,
  isViewer,
  unavailable,
}: {
  studentId: string
  enabled: boolean
  month: string
  today: string
  records: Record[]
  closed: boolean
  logs: DutyLog[]
  isViewer: boolean
  unavailable: boolean
}) {
  const router = useAppRouter()
  const [enabledState, setEnabledState] = useState(enabled)
  const [togglePending, startToggle] = useTransition()
  const [addPending, startAdd] = useTransition()
  const [date, setDate] = useState(month === monthOf(today) ? today : `${month}-01`)
  const [dorm, setDorm] = useState<DutyDorm>('um')
  const [error, setError] = useState<string | null>(null)
  const [added, setAdded] = useState<string | null>(null)

  if (unavailable) {
    return (
      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
          <span className="text-sm font-bold text-gray-700">当直</span>
        </div>
        <p role="alert" className="m-4 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
          当直の記録を読み込めませんでした。時間をおいてページを開き直してください。
        </p>
      </div>
    )
  }

  const nights = records.length
  const fee = records.reduce((sum, r) => sum + r.fee_yen, 0)

  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
        <span className="text-sm font-bold text-gray-700">当直</span>
      </div>

      {/* 当直あり／なし：どちらが選ばれているかが一目でわかるよう、2つのボタンで切り替える */}
      <div className="px-4 py-3 border-b border-gray-100">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-gray-700">当直をする先生</span>
          <div role="radiogroup" aria-label="当直をする先生" className="inline-flex rounded-lg bg-gray-100 p-0.5">
            {([true, false] as const).map(value => {
              const selected = enabledState === value
              return (
                <button
                  key={String(value)}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={isViewer || togglePending}
                  onClick={() => {
                    if (selected) return
                    setEnabledState(value)
                    setError(null)
                    startToggle(async () => {
                      const result = await setDutyEnabled(studentId, value)
                      if (!result.ok) {
                        setEnabledState(!value)
                        setError(result.message)
                        return
                      }
                      router.refresh()
                    })
                  }}
                  className={`px-4 py-1.5 rounded-md text-sm font-bold transition active:scale-95 disabled:active:scale-100 ${
                    selected
                      ? value ? 'bg-purple-600 text-white shadow-sm' : 'bg-white text-gray-700 shadow-sm'
                      : 'text-gray-400 hover:text-gray-600'
                  } ${isViewer ? 'cursor-default' : ''}`}
                >
                  {value ? 'あり' : 'なし'}
                </button>
              )
            })}
          </div>
        </div>
        <p className="mt-1.5 text-xs text-gray-500">
          {enabledState
            ? 'この先生のホームに当直の帯が出て、当直のページで記録できます。'
            : 'この先生には当直の画面は出ません。当直をする先生なら「あり」にしてください。'}
        </p>
      </div>

      <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-gray-100">
        <Link href={`?dm=${addMonths(month, -1)}`} scroll={false} className={NAV_LINK}>‹ 前の月</Link>
        <div className="text-center">
          <div className="text-sm font-bold text-gray-900">{formatMonth(month)}</div>
          <div className="text-xs text-gray-500">{nights}泊・{fee.toLocaleString('ja-JP')}円{closed ? '・締め済み' : ''}</div>
        </div>
        <Link href={`?dm=${addMonths(month, 1)}`} scroll={false} className={NAV_LINK}>次の月 ›</Link>
      </div>

      {error && (
        <p role="alert" className="mx-4 mt-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{error}</p>
      )}

      {records.length === 0 ? (
        <p className="px-4 py-4 text-sm text-gray-400 text-center">この月の当直の記録はありません</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {records.map(r => (
            <RecordRow key={r.id} record={r} isViewer={isViewer} onError={setError} />
          ))}
        </ul>
      )}

      {!isViewer && (
        <div className="px-4 py-3 border-t border-gray-100 space-y-2 bg-gray-50/50">
          <p className="text-xs font-bold text-gray-700">記録を追加する{closed ? '（締め済みの月も追加できます。変更履歴に残ります）' : ''}</p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={date}
              max={today}
              onChange={e => { setDate(e.target.value); setAdded(null) }}
              className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm text-gray-800"
              aria-label="泊まった夜の日付"
            />
            <select
              value={dorm}
              onChange={e => { setDorm(e.target.value as DutyDorm); setAdded(null) }}
              className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm text-gray-800"
              aria-label="寮"
            >
              {DUTY_DORMS.map(d => <option key={d.code} value={d.code}>{d.label}</option>)}
            </select>
            <button
              type="button"
              disabled={addPending || !date}
              onClick={() => {
                setError(null)
                setAdded(null)
                startAdd(async () => {
                  const result = await adminAddDuty(studentId, date, dorm)
                  if (!result.ok) {
                    setError(result.message)
                    return
                  }
                  setAdded(`${formatMonthDay(date)}の${dormLabel(dorm)}を追加しました`)
                  if (monthOf(date) !== month) router.push(`?dm=${monthOf(date)}`, { scroll: false })
                  else router.refresh()
                })
              }}
              className="rounded-xl bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 active:scale-95 active:bg-blue-800 transition-all duration-100 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {addPending ? '追加しています…' : '追加'}
            </button>
          </div>
          {added && <p role="status" className="text-xs text-green-700">{added}</p>}
        </div>
      )}

      <div className="border-t border-gray-100">
        <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 flex items-baseline gap-2">
          <span className="text-xs font-bold text-gray-700">当直の変更履歴</span>
          <span className="text-xs text-gray-400">直近50件</span>
        </div>
        {logs.length === 0 ? (
          <p className="px-4 py-3 text-sm text-gray-400 text-center">履歴はありません</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {logs.map(log => (
              <li key={log.id} className="px-4 py-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-sm text-gray-800 mr-2">{formatMonthDay(log.duty_date)}</span>
                  <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${
                    log.action === 'delete' ? 'bg-red-50 text-red-700' : log.action === 'move' ? 'bg-amber-50 text-amber-800' : 'bg-purple-50 text-purple-700'
                  }`}>
                    {logText(log)}
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-medium text-gray-700">{log.changed_by_name}{log.changed_by_role === 'teacher' ? '（本人）' : ''}</p>
                  <p className="text-xs text-gray-400">{formatTime(log.changed_at)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
