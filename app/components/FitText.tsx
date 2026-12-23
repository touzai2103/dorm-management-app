'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'

// 1行の文字を、枠の幅に収まる大きさまで縮める（収まるときは className の大きさのまま）。
// スマホの「文字を大きくする」設定は px や vw で決めた大きさにも掛かるので、計算ではなく実際の幅を測る。
// 縮める割合は em で持つ（端末の拡大が掛かったあとの大きさに対する割合になる）
export default function FitText({ children, className = '' }: { children: ReactNode; className?: string }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const box = boxRef.current
    const text = textRef.current
    if (!box || !text) return
    const fit = () => {
      text.style.fontSize = '1em'
      const room = box.clientWidth
      const width = text.offsetWidth
      if (room > 0 && width > room) text.style.fontSize = `${Math.floor((room / width) * 98) / 100}em`
    }
    fit()
    // 画面の向きや枠の幅が変わったとき、文字の形があとから届いたときも測り直す
    const observer = new ResizeObserver(fit)
    observer.observe(box)
    document.fonts?.ready.then(fit)
    return () => observer.disconnect()
  }, [children])

  return (
    <div ref={boxRef} className={`w-full min-w-0 text-center whitespace-nowrap ${className}`}>
      <span ref={textRef} className="inline-block">{children}</span>
    </div>
  )
}
