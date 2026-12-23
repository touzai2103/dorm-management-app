'use client'

import { Suspense, startTransition, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useAppRouter } from '@/app/components/useAppRouter'
import { refreshAfterMealSave } from '@/app/actions/meals'
import { useMealSaver, type FailedMeal, type Meal, type MealDay } from '@/app/components/useMealSaver'
import type { MealSaveError } from '@/utils/mealSave'
import { msUntilNextBentoBoundary } from '@/utils/bento/schedule'
import TodayBentoDigest, { type TodayBento } from '@/app/components/TodayBentoDigest'
import MealToggle from '@/app/components/MealToggle'
import ClosedMeal from '@/app/components/ClosedMeal'
import { closureNameOn, isMealClosed, isWholeDayClosed, type Closure, type Residence } from '@/utils/closures/rules'

export type BentoSummary = {
  isOpen: boolean
  ordered: { count: number; total: number } | null
}


type Props = {
  studentId: string
  declarations: Record<string, MealDay>
  // declarations を読み始めた時刻（サーバーの時計）
  loadedAt: number
  today: string
  // 弁当注文が公開されていない生徒は null（昼食ボタンを出さない）
  bento: BentoSummary | null
  // 今日の弁当の注文（読み込み中の Promise）。弁当が公開されていない生徒は null
  todayBento: Promise<TodayBento | null> | null
  // 閉寮（この生徒の寮が閉まる食事には「閉寮」と出し、押せなくする）
  closures: Closure[]
  residence: Residence
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

// 保存に失敗したトグルを元に戻すまでの最短時間
const REVERT_MIN_DELAY_MS = 900

const SAVE_ERROR_TEXT: Record<MealSaveError, string> = {
  deadline: '締切を過ぎたため、変更できませんでした。',
  closed: '閉寮のため、変更できませんでした。',
  auth: 'ログインの期限が切れたため、保存できませんでした。画面を開き直してください。',
  error: '保存できませんでした。電波の良いところで、もう一度押してください。',
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().split('T')[0]
}

function isPastDeadline(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number)
  // 締切 = 対象日の2日前 0:00 JST = UTC 15:00:00（前日）
  const deadline = new Date(Date.UTC(y, m - 1, d - 2, 15, 0, 0))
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

// 「明日」の行に出す昼食（弁当）ボタン。注文できるのは常に翌日分だけなので、他の日には出さない
function BentoButton({ bento, closed }: { bento: BentoSummary; closed: boolean }) {
  if (bento.ordered) {
    return (
      <Link
        href="/bento"
        className="shrink-0 flex flex-col items-center rounded-xl border-2 border-orange-500 bg-orange-50 px-3 py-1.5 text-orange-700 active:scale-95 transition-transform"
      >
        <span className="text-xs font-bold">🍱 注文済み</span>
        <span className="text-xs">{bento.ordered.count}点 ¥{bento.ordered.total.toLocaleString('ja-JP')}</span>
      </Link>
    )
  }
  if (closed) {
    return (
      <div className="shrink-0 flex flex-col items-center rounded-xl bg-gray-100 px-3 py-1.5 text-gray-500" aria-disabled="true">
        <span className="text-xs font-bold">弁当</span>
        <span className="text-[11px]">閉寮</span>
      </div>
    )
  }
  if (!bento.isOpen) {
    return (
      <div className="shrink-0 flex flex-col items-center rounded-xl bg-gray-100 px-3 py-1.5 text-gray-400" aria-disabled="true">
        <span className="text-xs font-bold">弁当注文</span>
        <span className="text-[11px]">受付は18時から</span>
      </div>
    )
  }
  return (
    <Link
      href="/bento"
      className="shrink-0 flex flex-col items-center rounded-xl bg-orange-600 px-3 py-1.5 text-white shadow-sm hover:bg-orange-700 active:scale-95 transition-transform"
    >
      <span className="text-xs font-bold">🍱 弁当を</span>
      <span className="text-xs font-bold">注文する</span>
    </Link>
  )
}

export default function MealCalendar({ studentId, declarations, loadedAt, today, bento, todayBento, closures, residence }: Props) {
  const [state, setState] = useState(declarations)
  const pressedAt = useRef(0)
  const router = useAppRouter()
  const { save, isSaving, accept } = useMealSaver({
    studentId,
    declarations,
    onFailed: handleSaveFailed,
    onSettled: () => startTransition(async () => {
      // 失敗しても保存はできているので、何もしない（次に開いたときに新しくなる）
      await refreshAfterMealSave().catch(() => {})
    }),
  })
  // 引っ張って更新や保存のあとに、サーバーから新しい内容が届いたら反映する。
  // 保存中や、保存より前に読んだ内容なら反映しない（このあと新しい内容がもう一度届く）
  useEffect(() => {
    if (accept(loadedAt, declarations)) setState(declarations)
  }, [declarations, loadedAt, accept])

  useEffect(() => {
    const msUntilJSTMidnight = () => {
      const jstNow = Date.now() + 9 * 60 * 60 * 1000
      const nextMidnight = Math.ceil(jstNow / 86_400_000) * 86_400_000
      return nextMidnight - jstNow
    }
    const id = setTimeout(() => router.refresh(), msUntilJSTMidnight())
    // 弁当の受付開始（18時）・終了（24時）でボタンの表示を切り替える
    const bentoId = setTimeout(() => router.refresh(), msUntilNextBentoBoundary() + 1000)
    return () => {
      clearTimeout(id)
      clearTimeout(bentoId)
    }
  }, [router])

  // 保存に失敗したときのお知らせ（成功したときは何も出さない）
  const [saveError, setSaveError] = useState<string | null>(null)
  // お知らせはヘッダー（画面上部に固定）のすぐ下に出す。ヘッダーの高さは時計や氏名で変わるため、出すときに測る
  const [errorTop, setErrorTop] = useState(0)
  function showSaveError(text: string) {
    setErrorTop(document.querySelector('header')?.getBoundingClientRect().bottom ?? 0)
    setSaveError(text)
  }
  useEffect(() => {
    if (!saveError) return
    const id = setTimeout(() => setSaveError(null), 6000)
    return () => clearTimeout(id)
  }, [saveError])

  function handleToggle(date: string, meal: Meal) {
    const current = state[date] ?? { breakfast: false, dinner: false }
    const updated = { ...current, [meal]: !current[meal] }
    setState(prev => ({ ...prev, [date]: updated }))
    pressedAt.current = Date.now()
    save(date, meal, updated)
  }

  async function handleSaveFailed(meals: FailedMeal[], reason: MealSaveError) {
    // 通信できないとすぐ失敗するため、切り替わったのが見えるよう少し待ってから戻す（すぐ戻すと震えたようにしか見えない）
    const wait = REVERT_MIN_DELAY_MS - (Date.now() - pressedAt.current)
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
    // 保存できなかった食事だけ元に戻す
    setState(prev => {
      const next = { ...prev }
      for (const { date, meal, revertTo } of meals) {
        next[date] = { ...(next[date] ?? { breakfast: false, dinner: false }), [meal]: revertTo }
      }
      return next
    })
    showSaveError(SAVE_ERROR_TEXT[reason])
  }

  const dates = Array.from({ length: 15 }, (_, i) => addDays(today, i))

  return (
    <>
    {saveError && (
      <div
        role="alert"
        style={{ top: errorTop + 8 }}
        className="fixed inset-x-0 z-20 mx-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-red-600 px-4 py-3 text-sm font-medium text-white shadow-lg flex items-start gap-3"
      >
        <span className="flex-1">{saveError}</span>
        <button type="button" onClick={() => setSaveError(null)} className="shrink-0 rounded-full px-1 text-white/80 hover:text-white active:scale-90 active:bg-white/20 transition-all duration-100" aria-label="閉じる">✕</button>
      </div>
    )}
    {/* 一覧の行をずらさないよう、画面の下に浮かせる（当直の DutyToast と同じ形） */}
    <div role="status" className="fixed inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pointer-events-none">
      {isSaving && (
        <p className="rounded-xl bg-gray-900/90 px-4 py-3 text-sm font-medium text-white shadow-lg animate-page-in">保存中…</p>
      )}
    </div>
    <div className="divide-y divide-gray-100">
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
        const showBento = bento !== null && date === addDays(today, 1)
        const showTodayBento = todayBento !== null && date === today

        return (
          <div
            key={date}
            className={`px-4 py-3 ${rowBg} flex flex-wrap items-center gap-x-4 gap-y-2`}
          >
            {/* 締切後は日付とトグルだけ薄くする（明日の行の弁当ボタンは朝夕食の締切と関係なく使えるため） */}
            {/* 弁当ボタンのある行は、ボタンが日付とトグルのちょうど真ん中に来るよう、日付の幅を中身に合わせて両側に同じ余白を置く */}
            <div className={`${showBento || showTodayBento ? 'shrink-0' : 'flex-1'} min-w-[72px] ${past ? 'opacity-50' : ''}`}>
              <div className={`text-xl font-bold whitespace-nowrap ${dateColor}`}>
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
                  <span className="text-xs text-gray-400">締切済</span>
                )}
              </div>
              {closureName && <div className="mt-0.5 max-w-[7rem] truncate text-xs text-gray-500">{closureName}</div>}
            </div>
            {/* 今日の行：日付とトグルの間に今日の弁当の注文内容（行の高さは変えない。締切済みでも薄くしない） */}
            {showTodayBento && (
              <div className="flex-1 min-w-0 self-center flex justify-center">
                <Suspense fallback={null}>
                  <TodayBentoDigest promise={todayBento!} />
                </Suspense>
              </div>
            )}
            {showBento && (
              <>
                <div className="flex-1" aria-hidden="true" />
                <BentoButton bento={bento!} closed={isWholeDayClosed(closures, residence, date)} />
                <div className="flex-1" aria-hidden="true" />
              </>
            )}
            <div className={`flex gap-4 shrink-0 ${past ? 'opacity-50' : ''}`}>
              {closed.breakfast ? <ClosedMeal label="朝食" /> : (
                <MealToggle
                  label="朝食"
                  value={decl.breakfast}
                  disabled={past}
                  onChange={() => handleToggle(date, 'breakfast')}
                />
              )}
              {closed.dinner ? <ClosedMeal label="夕食" /> : (
                <MealToggle
                  label="夕食"
                  value={decl.dinner}
                  disabled={past}
                  onChange={() => handleToggle(date, 'dinner')}
                />
              )}
            </div>
          </div>
        )
      })}
    </div>
    </>
  )
}
