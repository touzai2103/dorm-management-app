'use client'

import { useState, useTransition } from 'react'
import { useAppRouter } from '@/app/components/useAppRouter'
import { announceDuty } from '@/app/components/DutyToast'
import { cancelMyDuty, recordMyDuty } from '@/app/actions/duty'
import { DUTY_DORMS, dormLabel, type DutyDorm } from '@/utils/duty/constants'
import type { DutyDayCellMap } from '@/utils/duty/cells'
import { formatMonthDay } from '@/utils/duty/dates'

function teacherLabel(name: string) {
  return name.endsWith('先生') ? name : `${name}先生`
}

// 1日分の「UM」「二本木」の2つのボタン（当直のページの各行）。大きさと枠の太さはどれも同じで、見た目は3種類だけ
// ・押せる（空き）＝白い背景に紫の枠。押すとすぐ記録（押し間違いは取り消しで直せるので確認は挟まない）
// ・自分の当直＝紫の塗りつぶしに ✓。押すと取り消しの確認（「押して記録」「当直済み」の文字は出さない）
// ・押せない＝灰色。ほかの先生の記録は名前、閉寮は「閉寮」を添える。何も添えていないのは空き
//   （自分がもう一方の寮で記録した日、正午前の今夜、記録できる期間を過ぎた日）
// 記録のない過ぎた日は、ボタンの色ではなく日付の下の「未記録」の印で知らせる（app/duty/page.tsx）
export default function DutyDayButtons({
  date,
  cells,
  myId,
  shortNames,
  closedDorms,
  editable,
}: {
  date: string
  cells: DutyDayCellMap
  myId: string
  shortNames: Record<string, string> // 先生のID → ボタンに出す短い名前
  closedDorms: DutyDorm[]
  editable: boolean
}) {
  const router = useAppRouter()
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
      if (result.ok) announceDuty(`${formatMonthDay(date)} ${dormLabel(dorm)}で記録しました`)
      else setError(result.message)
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
      if (result.ok) announceDuty(`${formatMonthDay(date)} ${dormLabel(dorm)}の記録を取り消しました`)
      else setError(result.message)
      setBusyDorm(null)
      router.refresh()
    })
  }

  // ホームの弁当ボタンと同じ大きさ（小さめの角丸・text-xs）。どの状態でも大きさと枠の太さをそろえる
  const box = 'w-16 h-11 shrink-0 flex flex-col items-center justify-center rounded-xl border-2 px-0.5 text-xs font-bold leading-tight transition-all duration-100'
  const locked = `${box} border-transparent bg-gray-300/50 text-gray-500`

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
                className={`${box} border-purple-600 bg-purple-600 text-white shadow-sm active:scale-95 active:border-purple-800 active:bg-purple-800 disabled:cursor-default disabled:active:scale-100 ${busy ? 'opacity-60' : ''}`}
              >
                <span className="flex items-center gap-0.5">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-3.5 w-3.5 -ml-1 shrink-0">
                    <path fillRule="evenodd" d="M16.7 4.15a.75.75 0 0 1 .15 1.05l-8 10.5a.75.75 0 0 1-1.13.08l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.9 3.89 7.47-9.81a.75.75 0 0 1 1.05-.15Z" clipRule="evenodd" />
                  </svg>
                  {short}
                </span>
              </button>
            )
          }
          // 押せないもの。小さい文字で理由を添える（空きのまま押せないときは寮の名前だけ）
          const reason = cell ? shortNames[cell.teacherId] ?? cell.teacherName : closedDorms.includes(code) ? '閉寮' : null
          if (reason || hasMine || !editable) {
            return (
              <div key={code} className={locked} aria-label={`${label}（${cell ? teacherLabel(cell.teacherName) : reason ?? '記録なし・今は押せません'}）`}>
                <span>{short}</span>
                {reason && <span className="block max-w-full truncate text-xs font-normal text-gray-600">{reason}</span>}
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
              className={`${box} border-purple-500 bg-white text-purple-700 shadow-sm hover:bg-purple-50 active:scale-95 active:bg-purple-100 disabled:cursor-not-allowed ${busy ? 'opacity-60' : ''}`}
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
