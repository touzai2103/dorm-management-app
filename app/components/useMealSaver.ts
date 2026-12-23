'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { MealChange, MealSaveError, MealSaveResponse } from '@/utils/mealSave'

export type Meal = 'breakfast' | 'dinner'
export type MealDay = { breakfast: boolean; dinner: boolean }

// 保存できなかった食事と、戻す先の値
export type FailedMeal = { date: string; meal: Meal; revertTo: boolean }

// 日ごとの、保存する内容と、押した食事
type Waiting = Map<string, { day: MealDay; pressed: Set<Meal> }>

// 返事がないまま「保存中」が続かないよう、ここまで待ったら失敗とする
const TIMEOUT_MS = 20_000
// 「保存中」の印がちらつかないよう、出したら最低これだけ出しておく
const SAVING_MIN_MS = 600

// 食事の申告の保存。
//   ・押したらすぐ送る。送っている間に押した分はためておき、返事が来たらまとめて送る
//   ・アプリを閉じる・ほかのアプリに移るときは、ためた分も待たずに送る（keepalive なので閉じても届く）
export function useMealSaver({ studentId, declarations, onFailed, onSettled }: {
  studentId: string
  // 画面を開いたときの、保存できている内容
  declarations: Record<string, MealDay>
  onFailed: (meals: FailedMeal[], reason: MealSaveError) => void
  // ためた分まで送り終わり、保存できたか、締切・閉寮で断られたとき（画面の内容を新しくする）
  onSettled: () => void
}) {
  const waiting = useRef<Waiting>(new Map())
  // 保存できていると分かっている内容（失敗したときに戻す先）
  const saved = useRef(declarations)
  const sending = useRef(0)
  const lastSavedAt = useRef(0)
  const needsRefresh = useRef(false)
  const [isSaving, setIsSaving] = useState(false)
  const shownAt = useRef(0)
  const callbacks = useRef({ onFailed, onSettled })
  useEffect(() => { callbacks.current = { onFailed, onSettled } })

  const send = useCallback(async () => {
    if (waiting.current.size === 0) return
    const batch = waiting.current
    waiting.current = new Map()
    sending.current++

    const changes: MealChange[] = [...batch].map(([date, { day }]) => ({ date, ...day }))
    let failed: MealSaveResponse['failed']
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
    try {
      const res = await fetch('/api/meals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, changes }),
        keepalive: true,
        signal: abort.signal,
      })
      if (!res.ok) throw new Error(String(res.status))
      const result = (await res.json()) as MealSaveResponse
      failed = result.failed
      lastSavedAt.current = Math.max(lastSavedAt.current, result.savedAt)
      if (changes.some(c => failed[c.date] !== 'auth')) needsRefresh.current = true
    } catch {
      // 電波が悪いなどでサーバーに届かなかった
      failed = Object.fromEntries(changes.map(c => [c.date, 'error' as const]))
    } finally {
      clearTimeout(timer)
    }
    sending.current--

    const byReason = new Map<MealSaveError, FailedMeal[]>()
    for (const [date, { day, pressed }] of batch) {
      const reason = failed[date]
      if (!reason) {
        saved.current = { ...saved.current, [date]: day }
        continue
      }
      for (const meal of pressed) {
        // 送っている間にもう一度押した食事は、このあと送るので戻さない
        if (waiting.current.get(date)?.pressed.has(meal)) continue
        const revertTo = saved.current[date]?.[meal] ?? false
        byReason.set(reason, [...(byReason.get(reason) ?? []), { date, meal, revertTo }])
      }
    }
    byReason.forEach((meals, reason) => callbacks.current.onFailed(meals, reason))

    if (sending.current > 0) return
    if (waiting.current.size > 0) {
      void send()
      return
    }
    if (needsRefresh.current) callbacks.current.onSettled()
    needsRefresh.current = false
    setTimeout(() => {
      if (sending.current === 0) setIsSaving(false)
    }, Math.max(0, SAVING_MIN_MS - (Date.now() - shownAt.current)))
  }, [studentId])

  const save = useCallback((date: string, meal: Meal, day: MealDay) => {
    waiting.current.set(date, { day, pressed: new Set(waiting.current.get(date)?.pressed).add(meal) })
    if (sending.current === 0) {
      shownAt.current = Date.now()
      setIsSaving(true)
      void send()
    }
  }, [send])

  useEffect(() => {
    const flush = () => { void send() }
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [send])

  // サーバーから届いた内容を受け取り、画面に出してよいかを返す。
  // 保存中や、最後の保存より前に読んだ内容なら、押した分が戻って見えるので出さない
  const accept = useCallback((loadedAt: number, loaded: Record<string, MealDay>) => {
    if (sending.current > 0 || waiting.current.size > 0 || loadedAt < lastSavedAt.current) return false
    saved.current = loaded
    return true
  }, [])

  return { save, isSaving, accept }
}
