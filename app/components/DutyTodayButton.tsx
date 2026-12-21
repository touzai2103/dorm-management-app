'use client'

import DutyDayButtons from '@/app/components/DutyDayButtons'
import type { TeacherDutySummary } from '@/utils/duty/teacherView'

// 先生のホームの「今日」の行に出す当直のボタン。日付とトグルの下に、コーポUM・コーポ二本木の2つを最初から並べる
// （どちらかを押すと、もう一方は押せなくなる）
export default function DutyTodayButton({ today, duty }: { today: string; duty: TeacherDutySummary }) {
  return (
    <div className="order-last basis-full">
      <DutyDayButtons
        date={today}
        cells={duty.todayCells}
        myId={duty.teacherId}
        editable={duty.todayEditable}
        highlightMissing={false}
        hideHint
      />
    </div>
  )
}
