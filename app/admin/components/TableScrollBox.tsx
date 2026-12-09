'use client'

import { useEffect, useRef } from 'react'

// 一覧表を画面の高さに収まる枠に入れ、その中で縦横にスクロールさせる（日付の見出しを上に固定するため）。
// 生徒の詳細から戻ったときに元の位置に戻れるよう、枠の中のスクロール位置を覚えておく。
export default function TableScrollBox({ storageKey, children }: { storageKey: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const key = `tableScroll:${storageKey}`
    const saved = sessionStorage.getItem(key)
    if (saved) {
      const [top, left] = saved.split(',').map(Number)
      el.scrollTo({ top, left, behavior: 'instant' })
    }
    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => sessionStorage.setItem(key, `${el.scrollTop},${el.scrollLeft}`))
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('scroll', onScroll)
    }
  }, [storageKey])

  return (
    // isolate：表の中で固定した見出し（z-10〜20）が、ページのヘッダーより上に出ないようにする
    <div ref={ref} className="isolate overflow-auto max-h-[calc(100dvh-5rem)]">
      {children}
    </div>
  )
}
