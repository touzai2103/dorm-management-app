'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useAppRouter } from '@/app/components/useAppRouter'

const THRESHOLD = 70 // この距離以上引っ張って離すと更新
const MAX_PULL = 110

// 指の位置から上にたどって、縦スクロール可能な要素（ホイールピッカー等）の中なら無効にする
function insideScrollable(target: EventTarget | null): boolean {
  let el = target instanceof Element ? target : null
  while (el && el !== document.body && el !== document.documentElement) {
    const { overflowY } = getComputedStyle(el)
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight) {
      return true
    }
    el = el.parentElement
  }
  return false
}

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export default function PullToRefresh() {
  const router = useAppRouter()
  const [pull, setPull] = useState(0)
  const [isPending, startTransition] = useTransition()
  const [enabled, setEnabled] = useState(false)
  const startY = useRef<number | null>(null)
  const startX = useRef(0)
  const pullRef = useRef(0)
  const pendingRef = useRef(false)
  pendingRef.current = isPending

  // ブラウザ表示ではブラウザ標準の引っ張って更新があるため、ホーム画面アプリ（PWA）のときだけ有効
  useEffect(() => {
    setEnabled(isStandalone())
  }, [])

  useEffect(() => {
    if (!enabled) return

    const reset = () => {
      startY.current = null
      pullRef.current = 0
      setPull(0)
    }

    const onStart = (e: TouchEvent) => {
      if (pendingRef.current || e.touches.length !== 1) return
      if (window.scrollY > 0 || insideScrollable(e.target)) return
      startY.current = e.touches[0].clientY
      startX.current = e.touches[0].clientX
    }

    const onMove = (e: TouchEvent) => {
      if (startY.current === null) return
      const dy = e.touches[0].clientY - startY.current
      const dx = e.touches[0].clientX - startX.current
      // 上方向・横方向の操作や、ページがスクロールされた場合は中断
      if (window.scrollY > 0 || (pullRef.current === 0 && (dy <= 0 || Math.abs(dx) > Math.abs(dy)))) {
        reset()
        return
      }
      e.preventDefault()
      const distance = Math.min(MAX_PULL, Math.max(0, dy) * 0.5)
      pullRef.current = distance
      setPull(distance)
    }

    const onEnd = () => {
      if (startY.current === null) return
      const shouldRefresh = pullRef.current >= THRESHOLD
      reset()
      if (shouldRefresh) {
        startTransition(() => router.refresh())
      }
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', reset)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', reset)
    }
  }, [enabled, router])

  if (!enabled || (pull === 0 && !isPending)) return null

  const offset = isPending ? THRESHOLD * 0.6 : pull * 0.6
  const ready = pull >= THRESHOLD

  return (
    <div
      aria-live="polite"
      className="fixed left-1/2 z-50 pointer-events-none"
      style={{
        top: 'env(safe-area-inset-top, 0px)',
        transform: `translate(-50%, ${offset}px)`,
        transition: pull === 0 ? 'transform 0.2s ease-out' : undefined,
      }}
    >
      <div className="w-9 h-9 rounded-full bg-white shadow-md flex items-center justify-center">
        {isPending ? (
          <span className="sr-only">更新中</span>
        ) : null}
        <svg
          viewBox="0 0 24 24"
          className={`w-5 h-5 ${ready || isPending ? 'text-green-600' : 'text-gray-400'} ${isPending ? 'animate-spin' : ''}`}
          style={isPending ? undefined : { transform: `rotate(${(pull / THRESHOLD) * 270}deg)` }}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
        >
          <path d="M20 12a8 8 0 1 1-2.34-5.66" />
          <path d="M20 4v4h-4" />
        </svg>
      </div>
    </div>
  )
}
