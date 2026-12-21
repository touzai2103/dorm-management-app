'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { cancelMyDuty, recordMyDuty } from '@/app/actions/duty'
import { DUTY_DORMS, type DutyDorm } from '@/utils/duty/constants'
import type { TeacherDutySummary } from '@/utils/duty/teacherView'

function teacherLabel(name: string) {
  return name.endsWith('先生') ? name : `${name}先生`
}

// 先生のホームの「今日」の行の当直ボタン。日付と食事のトグルの間に「UM」「二本木」の小さな2つを並べる
// （生徒の「明日」の行の弁当ボタンと同じ位置）。押すとすぐ記録し、もう一方は押せなくなる。
// 自分の記録をもう一度押すと、行の下に取り消しの確認が開く
export default function DutyTodayButton({ today, duty }: { today: string; duty: TeacherDutySummary }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [busyDorm, setBusyDorm] = useState<DutyDorm | null>(null)
  const [confirmDorm, setConfirmDorm] = useState<DutyDorm | null>(null)
  const [error, setError] = useState<string | null>(null)
  const cells = duty.todayCells
  const myId = duty.teacherId
  const hasMine = DUTY_DORMS.some(({ code }) => cells[code]?.teacherId === myId)

  function record(dorm: DutyDorm) {
    setError(null)
    setBusyDorm(dorm)
    start(async () => {
      let result
      try {
        result = await recordMyDuty(today, dorm)
      } catch {
        result = { ok: false as const, message: '保存できませんでした。電波の良いところで、もう一度押してください。' }
      }
      if (!result.ok) setError(result.message)
      setBusyDorm(null)
      router.refresh()
    })
  }

  function cancel(dorm: DutyDorm, recordId: string) {
    setError(null)
    setConfirmDorm(null)
    setBusyDorm(dorm)
    start(async () => {
      let result
      try {
        result = await cancelMyDuty(recordId)
      } catch {
        result = { ok: false as const, message: '取り消せませんでした。電波の良いところで、もう一度押してください。' }
      }
      if (!result.ok) setError(result.message)
      setBusyDorm(null)
      router.refresh()
    })
  }

  const base = 'shrink-0 rounded-lg px-2 py-1.5 text-xs font-bold whitespace-nowrap transition-all duration-100'

  return (
    <>
      <div className="flex-1 min-w-0 flex flex-col items-center gap-0.5">
        <span className="text-[10px] font-bold text-purple-700 leading-none">当直</span>
        <div className="flex gap-1">
          {DUTY_DORMS.map(({ code, label, short }) => {
            const cell = cells[code]
            const busy = pending && busyDorm === code
            if (cell && cell.teacherId === myId) {
              return (
                <button
                  key={code}
                  type="button"
                  aria-label={`${label}（当直済み・押すと取り消し）`}
                  disabled={!duty.todayEditable || pending}
                  onClick={() => setConfirmDorm(confirmDorm === code ? null : code)}
                  className={`${base} bg-purple-600 text-white shadow-sm active:scale-95 active:bg-purple-800 disabled:active:scale-100 ${busy ? 'opacity-60' : ''}`}
                >
                  ✓{short}
                </button>
              )
            }
            if (cell) {
              // ほかの先生が記録済み：押せない（名前は長押し・カーソルで見られる）
              return (
                <span key={code} title={teacherLabel(cell.teacherName)} aria-label={`${label}（${teacherLabel(cell.teacherName)}）`} className={`${base} bg-gray-200 text-gray-400`}>
                  {short}
                </span>
              )
            }
            if (hasMine || !duty.todayEditable) {
              return (
                <span key={code} aria-disabled="true" className={`${base} border border-dashed border-gray-300 text-gray-300 px-[7px] py-[5px]`}>
                  {short}
                </span>
              )
            }
            return (
              <button
                key={code}
                type="button"
                aria-label={`${label}で当直したことを記録する`}
                disabled={pending}
                onClick={() => record(code)}
                className={`${base} border-2 border-purple-400 bg-white text-purple-700 px-[6px] py-[4px] hover:bg-purple-50 active:scale-95 active:bg-purple-100 disabled:cursor-not-allowed ${busy ? 'opacity-60' : ''}`}
              >
                {short}
              </button>
            )
          })}
        </div>
      </div>
      {(confirmDorm && cells[confirmDorm]) || error ? (
        <div className="order-last basis-full space-y-2">
          {confirmDorm && cells[confirmDorm] && (
            <div role="alertdialog" aria-label="当直の取り消し" className="rounded-xl border-2 border-red-300 bg-red-50 p-3 space-y-2 animate-page-in">
              <p className="text-sm text-gray-800">
                今日の{DUTY_DORMS.find(d => d.code === confirmDorm)?.label}の当直の記録を取り消しますか？
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDorm(null)}
                  className="flex-1 py-2 text-sm rounded-xl border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 active:scale-95 active:bg-gray-100 transition-all duration-100"
                >
                  やめる
                </button>
                <button
                  type="button"
                  onClick={() => cancel(confirmDorm, cells[confirmDorm]!.recordId)}
                  className="flex-1 py-2 text-sm rounded-xl bg-red-600 font-medium text-white hover:bg-red-700 active:scale-95 active:bg-red-800 transition-all duration-100"
                >
                  取り消す
                </button>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 animate-pop-in">
              {error}
            </p>
          )}
        </div>
      ) : null}
    </>
  )
}
