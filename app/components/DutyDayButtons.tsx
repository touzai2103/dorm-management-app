'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { cancelMyDuty, recordMyDuty } from '@/app/actions/duty'
import { DUTY_DORMS, type DutyDorm } from '@/utils/duty/constants'
import type { DutyDayCellMap } from '@/utils/duty/cells'

function teacherLabel(name: string) {
  return name.endsWith('先生') ? name : `${name}先生`
}

// 1日分の「コーポUM」「コーポ二本木」の2つのボタン（先生のホームの今日の行と、当直のページで共通）
// ・空き＝押すとすぐ記録（押し間違いは取り消しで直せるので確認は挟まない）
// ・自分の記録＝紫の塗りつぶしに白い文字。押すと取り消しの確認（「押して記録」「当直済み」の文字は出さない）
// ・ほかの先生の記録＝灰色で名前を出し、押せない
// ・自分がもう一方の寮で記録した日＝薄い点線で押せない
// ・記録のない過ぎた日＝アンバーの枠（押し忘れに気づけるように）
export default function DutyDayButtons({
  date,
  cells,
  myId,
  editable,
  highlightMissing,
  size = 'md',
  opensLater = false,
}: {
  date: string
  cells: DutyDayCellMap
  myId: string
  editable: boolean
  highlightMissing: boolean
  size?: 'md' | 'lg'
  // 今夜の分で、正午になれば押せるもの（「記録なし」と出すと漏れに見えるため、名前だけにする）
  opensLater?: boolean
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [busyDorm, setBusyDorm] = useState<DutyDorm | null>(null)
  const [confirmDorm, setConfirmDorm] = useState<DutyDorm | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pad = size === 'lg' ? 'py-3' : 'py-2'
  // 1人が同じ夜に2つの寮で当直することはないので、自分の記録がある日はもう一方を押せなくする
  const hasMine = DUTY_DORMS.some(({ code }) => cells[code]?.teacherId === myId)

  function record(dorm: DutyDorm) {
    setError(null)
    setBusyDorm(dorm)
    start(async () => {
      let result
      try {
        result = await recordMyDuty(date, dorm)
      } catch {
        result = { ok: false as const, message: '保存できませんでした。電波の良いところで、もう一度押してください。' }
      }
      if (!result.ok) setError(result.message)
      setBusyDorm(null)
      // 先に別の先生が記録していたときも、最新の状態（灰色のボタン）にする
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

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {DUTY_DORMS.map(({ code, label }) => {
          const cell = cells[code]
          const busy = pending && busyDorm === code
          if (cell && cell.teacherId === myId) {
            return (
              <button
                key={code}
                type="button"
                disabled={!editable || pending}
                onClick={() => setConfirmDorm(confirmDorm === code ? null : code)}
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-purple-600 bg-purple-600 px-1 min-[360px]:px-2 ${pad} text-white shadow-sm active:scale-95 active:bg-purple-800 transition-all duration-100 disabled:cursor-default disabled:active:scale-100`}
              >
                <span className="block text-xs min-[360px]:text-sm font-bold whitespace-nowrap">{label}</span>
                {busy && <span className="block text-xs">取り消しています…</span>}
              </button>
            )
          }
          if (cell) {
            return (
              <div key={code} className={`flex flex-col items-center justify-center rounded-xl bg-gray-100 px-1 min-[360px]:px-2 ${pad} text-center text-gray-500`} aria-disabled="true">
                <span className="block text-xs min-[360px]:text-sm font-bold whitespace-nowrap">{label}</span>
                <span className="block text-xs truncate">{teacherLabel(cell.teacherName)}</span>
              </div>
            )
          }
          if (hasMine) {
            return (
              <div key={code} className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 px-1 min-[360px]:px-2 ${pad} text-center text-gray-300`} aria-disabled="true">
                <span className="block text-xs min-[360px]:text-sm font-bold whitespace-nowrap">{label}</span>
              </div>
            )
          }
          if (!editable) {
            return (
              <div key={code} className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 px-1 min-[360px]:px-2 ${pad} text-center text-gray-400`} aria-disabled="true">
                <span className="block text-xs min-[360px]:text-sm font-bold whitespace-nowrap">{label}</span>
                {!opensLater && <span className="block text-xs">記録なし</span>}
              </div>
            )
          }
          return (
            <button
              key={code}
              type="button"
              disabled={pending}
              onClick={() => record(code)}
              className={`flex flex-col items-center justify-center rounded-xl border-2 px-1 min-[360px]:px-2 ${pad} active:scale-95 transition-all duration-100 disabled:opacity-60 disabled:cursor-not-allowed ${
                highlightMissing
                  ? 'border-amber-400 bg-amber-50 text-amber-800 active:bg-amber-100'
                  : 'border-purple-300 bg-white text-purple-700 hover:bg-purple-50 active:bg-purple-100'
              }`}
            >
              <span className="block text-xs min-[360px]:text-sm font-bold whitespace-nowrap">{label}</span>
              {busy && <span className="block text-xs">記録しています…</span>}
            </button>
          )
        })}
      </div>
      {confirmDorm && cells[confirmDorm] && (
        <div role="alertdialog" aria-label="当直の取り消し" className="rounded-xl border-2 border-red-300 bg-red-50 p-3 space-y-2 animate-page-in">
          <p className="text-sm text-gray-800">
            {DUTY_DORMS.find(d => d.code === confirmDorm)?.label}の当直の記録を取り消しますか？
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
  )
}
