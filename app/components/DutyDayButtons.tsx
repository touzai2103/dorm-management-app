'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { cancelMyDuty, recordMyDuty } from '@/app/actions/duty'
import { DUTY_DORMS, type DutyDorm } from '@/utils/duty/constants'
import type { DutyDayCellMap } from '@/utils/duty/cells'

function teacherLabel(name: string) {
  return name.endsWith('先生') ? name : `${name}先生`
}

// 1日分の「UM」「二本木」の2つのボタン（当直のページの各行）
// ・空き＝押すとすぐ記録（押し間違いは取り消しで直せるので確認は挟まない）
// ・自分の記録＝紫の塗りつぶしに白い文字。押すと取り消しの確認（「押して記録」「当直済み」の文字は出さない）
// ・ほかの先生の記録＝灰色で名前を出し、押せない
// ・自分がもう一方の寮で記録した日＝薄い点線で押せない（過ぎた日の空きは「未記録」に数えるので、点線のままアンバーにする）
// ・閉寮で当直の要らない夜＝灰色で「閉寮」と出し、押せない
// ・記録のない過ぎた日＝アンバーの枠（押し忘れに気づけるように）
export default function DutyDayButtons({
  date,
  cells,
  myId,
  closedDorms,
  editable,
  highlightMissing,
}: {
  date: string
  cells: DutyDayCellMap
  myId: string
  closedDorms: DutyDorm[]
  editable: boolean
  highlightMissing: boolean
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [busyDorm, setBusyDorm] = useState<DutyDorm | null>(null)
  const [confirmDorm, setConfirmDorm] = useState<DutyDorm | null>(null)
  const [error, setError] = useState<string | null>(null)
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

  // ホームの弁当ボタンと同じ大きさ（小さめの角丸・text-xs）。どの日の行でも幅をそろえる
  const box = 'w-16 h-11 shrink-0 flex flex-col items-center justify-center rounded-xl px-1 text-xs font-bold leading-tight transition-all duration-100'

  return (
    // 行（li、flex-wrap）の中に直接並べる。確認とエラーは行の幅いっぱいで、日付とボタンの下に出す
    <>
      <div className="shrink-0 flex gap-2">
        {DUTY_DORMS.map(({ code, label, short }) => {
          const cell = cells[code]
          const busy = pending && busyDorm === code
          if (cell && cell.teacherId === myId) {
            return (
              <button
                key={code}
                type="button"
                aria-label={`${label}（自分の当直・押すと取り消し）`}
                disabled={!editable || pending}
                onClick={() => setConfirmDorm(confirmDorm === code ? null : code)}
                className={`${box} bg-purple-600 text-white shadow-sm active:scale-95 active:bg-purple-800 disabled:cursor-default disabled:active:scale-100 ${busy ? 'opacity-60' : ''}`}
              >
                {short}
              </button>
            )
          }
          if (cell) {
            return (
              <div key={code} className={`${box} bg-gray-100 text-gray-500`} aria-label={`${label}（${teacherLabel(cell.teacherName)}）`}>
                <span>{short}</span>
                <span className="block max-w-full truncate text-[10px] font-normal">{cell.teacherName}</span>
              </div>
            )
          }
          if (closedDorms.includes(code)) {
            return (
              <div key={code} className={`${box} bg-gray-300/70 text-gray-700`} aria-label={`${label}（閉寮）`}>
                <span>{short}</span>
                <span className="text-[10px] font-normal">閉寮</span>
              </div>
            )
          }
          if (hasMine || !editable) {
            return (
              <div key={code} className={`${box} border border-dashed ${
                highlightMissing ? 'border-amber-400 bg-amber-50 text-amber-700' : hasMine ? 'border-gray-300 text-gray-300' : 'border-gray-300 text-gray-400'
              }`} aria-disabled="true">
                {short}
              </div>
            )
          }
          return (
            <button
              key={code}
              type="button"
              aria-label={`${label}で当直したことを記録する`}
              disabled={pending}
              onClick={() => record(code)}
              className={`${box} border-2 active:scale-95 disabled:cursor-not-allowed ${busy ? 'opacity-60' : ''} ${
                highlightMissing
                  ? 'border-amber-400 bg-amber-50 text-amber-800 active:bg-amber-100'
                  : 'border-purple-300 bg-white text-purple-700 hover:bg-purple-50 active:bg-purple-100'
              }`}
            >
              {short}
            </button>
          )
        })}
      </div>
      {confirmDorm && cells[confirmDorm] && (
        <div role="alertdialog" aria-label="当直の取り消し" className="basis-full rounded-xl border-2 border-red-300 bg-red-50 p-3 space-y-2 animate-page-in">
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
        <p role="alert" className="basis-full rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 animate-pop-in">
          {error}
        </p>
      )}
    </>
  )
}
