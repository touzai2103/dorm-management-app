'use client'

import { Suspense, useState, useTransition } from 'react'
import { adminUpsertMealDeclaration } from '@/app/actions/admin'
import TodayBentoDigest, { type TodayBento } from '@/app/components/TodayBentoDigest'

type DayDeclaration = { breakfast: boolean; dinner: boolean }
type Props = {
  studentId: string
  declarations: Record<string, DayDeclaration>
  today: string
  readOnly?: boolean
  // 今日の弁当の注文（読み込み中の Promise）。AppSheetの名簿と照合していない生徒は null
  todayBento?: Promise<TodayBento | null> | null
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().split('T')[0]
}

function isPastDeadline(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number)
  const deadline = new Date(Date.UTC(y, m - 1, d - 2, 14, 59, 59))
  return new Date() > deadline
}

function formatDate(dateStr: string, today: string) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const utcDate = new Date(Date.UTC(y, m - 1, d))
  const dayOfWeek = WEEKDAYS[utcDate.getUTCDay()]
  const isToday = dateStr === today
  const isTomorrow = dateStr === addDays(today, 1)
  const label = isToday ? '今日' : isTomorrow ? '明日' : ''
  return { label, dayOfWeek, mmdd: `${m}/${d}` }
}

function Toggle({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string
  value: boolean
  onChange: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      disabled={disabled}
      className="flex flex-col items-center gap-1 active:scale-95 transition-transform duration-100 disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <span className="text-xs text-gray-500">{label}</span>
      <div
        className={`relative w-12 h-6 rounded-full transition-colors duration-200 cursor-pointer ${
          value ? 'bg-green-500' : 'bg-gray-200'
        }`}
      >
        <span
          className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-all duration-200 ${
            value ? 'left-6' : 'left-0.5'
          }`}
        />
      </div>
      <span className={`text-xs font-medium ${value ? 'text-green-600' : 'text-gray-400'}`}>
        {value ? '食べる' : '食べない'}
      </span>
    </button>
  )
}

export default function AdminMealCalendar({ studentId, declarations, today, readOnly = false, todayBento = null }: Props) {
  const [state, setState] = useState(declarations)
  const [, startTransition] = useTransition()

  function handleToggle(date: string, meal: 'breakfast' | 'dinner') {
    if (readOnly) return
    const current = state[date] ?? { breakfast: false, dinner: false }
    const updated = { ...current, [meal]: !current[meal] }
    setState(prev => ({ ...prev, [date]: updated }))
    startTransition(async () => {
      await adminUpsertMealDeclaration(studentId, date, updated.breakfast, updated.dinner)
    })
  }

  const dates = Array.from({ length: 15 }, (_, i) => addDays(today, i))

  return (
    <div className="divide-y divide-gray-100">
      {dates.map((date, idx) => {
        const past = isPastDeadline(date)
        const decl = state[date] ?? { breakfast: false, dinner: false }
        const { label, dayOfWeek, mmdd } = formatDate(date, today)
        const isSat = dayOfWeek === '土'
        const isSun = dayOfWeek === '日'
        const dateColor = isSat ? 'text-blue-500' : isSun ? 'text-red-500' : 'text-gray-900'
        const rowBg = idx % 2 === 0 ? 'bg-white' : 'bg-[#ebe7df]'
        const showTodayBento = todayBento !== null && date === today

        return (
          <div
            key={date}
            className={`px-4 py-3 ${rowBg} flex flex-wrap items-center gap-x-4 gap-y-2`}
          >
            <div className={`${showTodayBento ? 'shrink-0' : 'flex-1'} min-w-[72px]`}>
              <div className={`text-xl font-bold ${dateColor}`}>
                {mmdd}
                <span>({dayOfWeek})</span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                {label && (
                  <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                    {label}
                  </span>
                )}
                {past && (
                  <span className="text-xs text-orange-400">締切済</span>
                )}
              </div>
            </div>
            {/* 今日の行：日付とトグルの間に今日の弁当の注文内容（生徒のホームと同じ表示。行の高さは変えない） */}
            {showTodayBento && (
              <div className="flex-1 min-w-0 self-center flex justify-center">
                <Suspense fallback={null}>
                  <TodayBentoDigest promise={todayBento!} />
                </Suspense>
              </div>
            )}
            <div className="flex gap-4 shrink-0">
              <Toggle
                label="朝食"
                value={decl.breakfast}
                onChange={() => handleToggle(date, 'breakfast')}
                disabled={readOnly}
              />
              <Toggle
                label="夕食"
                value={decl.dinner}
                onChange={() => handleToggle(date, 'dinner')}
                disabled={readOnly}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
