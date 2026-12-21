'use client'

import { useState } from 'react'
import DutyDayButtons from '@/app/components/DutyDayButtons'
import { dormLabel } from '@/utils/duty/constants'
import type { TeacherDutySummary } from '@/utils/duty/teacherView'

// 先生のホームの「今日」の行に出す当直ボタン。押すとその下にコーポUM・コーポ二本木の2つのボタンが開く
// （生徒の「明日」の行の弁当ボタンと同じ位置・大きさ）
export default function DutyTodayButton({ today, duty }: { today: string; duty: TeacherDutySummary }) {
  const [open, setOpen] = useState(false)
  const mine = (['um', 'nihongi'] as const).find(code => duty.todayCells[code]?.teacherId === duty.teacherId)

  return (
    <>
      <div className="flex-1" aria-hidden="true" />
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className={
          mine
            ? 'shrink-0 flex flex-col items-center rounded-xl border-2 border-purple-500 bg-purple-50 px-3 py-1.5 text-purple-700 active:scale-95 active:bg-purple-100 transition-all duration-100'
            : 'shrink-0 flex flex-col items-center rounded-xl bg-purple-600 px-3 py-1.5 text-white shadow-sm hover:bg-purple-700 active:scale-95 active:bg-purple-800 transition-all duration-100'
        }
      >
        <span className="text-xs font-bold">{mine ? '✓ 当直済み' : '今日の当直'}</span>
        <span className="text-xs">{mine ? dormLabel(mine) : '記録する'}</span>
      </button>
      <div className="flex-1" aria-hidden="true" />
      {open && (
        <div className="order-last basis-full animate-page-in">
          <DutyDayButtons
            date={today}
            cells={duty.todayCells}
            myId={duty.teacherId}
            editable={duty.todayEditable}
            highlightMissing={false}
          />
        </div>
      )}
    </>
  )
}
