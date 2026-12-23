'use client'

import { Suspense, useState, useTransition } from 'react'
import { useAppRouter } from '@/app/components/useAppRouter'
import { adminUpsertMealDeclaration } from '@/app/actions/admin'
import TodayBentoDigest, { type TodayBento } from '@/app/components/TodayBentoDigest'
import MealToggle from '@/app/components/MealToggle'
import ClosedMeal from '@/app/components/ClosedMeal'
import { closureNameOn, isMealClosed, type Closure, type Residence } from '@/utils/closures/rules'

type DayDeclaration = { breakfast: boolean; dinner: boolean }
type Props = {
  studentId: string
  declarations: Record<string, DayDeclaration>
  today: string
  readOnly?: boolean
  // 今日の弁当の注文（読み込み中の Promise）。AppSheetの名簿と照合していない生徒は null
  todayBento?: Promise<TodayBento | null> | null
  // 閉寮で止まる食事は、代理でも変えられない
  closures: Closure[]
  residence: Residence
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

export default function AdminMealCalendar({ studentId, declarations, today, readOnly = false, todayBento = null, closures, residence }: Props) {
  const [state, setState] = useState(declarations)
  const [, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const router = useAppRouter()

  function handleToggle(date: string, meal: 'breakfast' | 'dinner') {
    if (readOnly) return
    const current = state[date] ?? { breakfast: false, dinner: false }
    const updated = { ...current, [meal]: !current[meal] }
    setState(prev => ({ ...prev, [date]: updated }))
    setError(null)
    startTransition(async () => {
      const result = await adminUpsertMealDeclaration(studentId, date, updated.breakfast, updated.dinner).catch(() => ({ ok: false, closed: false }))
      if (result.ok) return
      setState(prev => ({ ...prev, [date]: { ...(prev[date] ?? current), [meal]: current[meal] } }))
      setError(result.closed
        ? '閉寮のため、この食事は変更できません。'
        : '保存できませんでした。電波の良いところで、もう一度押してください。')
      if (result.closed) router.refresh()
    })
  }

  const dates = Array.from({ length: 15 }, (_, i) => addDays(today, i))

  return (
    <div className="divide-y divide-gray-100">
      {error && (
        <p role="alert" className="mx-4 my-3 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</p>
      )}
      {dates.map((date, idx) => {
        const past = isPastDeadline(date)
        const decl = state[date] ?? { breakfast: false, dinner: false }
        const closed = {
          breakfast: isMealClosed(closures, residence, date, 'breakfast'),
          dinner: isMealClosed(closures, residence, date, 'dinner'),
        }
        const closureName = closureNameOn(closures, residence, date)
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
              {closureName && <div className="mt-0.5 max-w-[7rem] truncate text-xs text-gray-500">{closureName}</div>}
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
              {closed.breakfast ? <ClosedMeal label="朝食" /> : (
                <MealToggle
                  label="朝食"
                  value={decl.breakfast}
                  onChange={() => handleToggle(date, 'breakfast')}
                  disabled={readOnly}
                  className="disabled:opacity-50 disabled:cursor-not-allowed"
                />
              )}
              {closed.dinner ? <ClosedMeal label="夕食" /> : (
                <MealToggle
                  label="夕食"
                  value={decl.dinner}
                  onChange={() => handleToggle(date, 'dinner')}
                  disabled={readOnly}
                  className="disabled:opacity-50 disabled:cursor-not-allowed"
                />
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
