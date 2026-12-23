'use client'

import { useEffect, useRef, useState } from 'react'

// 画面上部のヘッダーの高さ（測る前の仮の値）
const DEFAULT_HEADER_HEIGHT = 92

type ScrollTimelineConstructor = new (options: { source: Element; axis: 'x' }) => AnimationTimeline

// 日付の見出しを、ヘッダーのすぐ下に固定する一覧表。
// 縦に動くのはページ全体だけにする（表の中でも縦に動くと、指の位置で動くものが変わって扱いにくい）。
// 横スクロールの枠の中では見出しをページに対して固定できないので、見出しだけを枠の外に出し、横の位置を表に合わせる。
export default function StickyDateTable({
  title,
  subtitle,
  nameColWidth,
  dateCount,
  dateHeaders,
  children,
}: {
  title: string
  subtitle: string
  nameColWidth: number
  dateCount: number
  dateHeaders: React.ReactNode // 日付ごとの <th>
  children: React.ReactNode // <tbody> の中身
}) {
  const cardRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const headTableRef = useRef<HTMLTableElement>(null)
  const [headerHeight, setHeaderHeight] = useState(DEFAULT_HEADER_HEIGHT)
  const [isStuck, setIsStuck] = useState(false)

  // ヘッダーの高さを測り、固定中だけ見出しの下に影を付ける
  useEffect(() => {
    const header = document.querySelector('header')
    const card = cardRef.current
    if (!header || !card) return
    const update = () => {
      setHeaderHeight(header.offsetHeight)
      setIsStuck(card.getBoundingClientRect().top < header.offsetHeight - 1)
    }
    const observer = new ResizeObserver(update)
    observer.observe(header)
    window.addEventListener('scroll', update, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', update)
    }
  }, [])

  // 見出しの横の位置を、表の横スクロールに合わせる
  useEffect(() => {
    const scroller = scrollRef.current
    const headTable = headTableRef.current
    if (!scroller || !headTable) return

    const ScrollTimeline = (window as Window & { ScrollTimeline?: ScrollTimelineConstructor }).ScrollTimeline
    if (!ScrollTimeline) {
      const sync = () => { headTable.style.transform = `translateX(${-scroller.scrollLeft}px)` }
      sync()
      scroller.addEventListener('scroll', sync, { passive: true })
      return () => scroller.removeEventListener('scroll', sync)
    }

    // 対応しているブラウザでは、横スクロールに直接連動させる（すばやく動かしても列がずれにくい）
    let animation: Animation | undefined
    const link = () => {
      animation?.cancel()
      const max = scroller.scrollWidth - scroller.clientWidth
      if (max <= 0) return
      animation = headTable.animate(
        { transform: ['translateX(0)', `translateX(${-max}px)`] },
        { timeline: new ScrollTimeline({ source: scroller, axis: 'x' }), fill: 'both' },
      )
    }
    const observer = new ResizeObserver(link)
    observer.observe(scroller)
    observer.observe(headTable)
    return () => {
      observer.disconnect()
      animation?.cancel()
    }
  }, [])

  // 見出しと中身は別々の表なので、列の幅を同じ指定にしてそろえる
  const tableStyle = { width: `max(100%, ${nameColWidth + dateCount * 52}px)` }
  const columns = (
    <colgroup>
      <col style={{ width: nameColWidth }} />
      {Array.from({ length: dateCount }, (_, i) => <col key={i} />)}
    </colgroup>
  )

  return (
    <div ref={cardRef}>
      {/* 角の外側はページの背景色で塗り、下を流れる行が見えないようにする。
          before はヘッダーの裏まで伸ばした背景（端末によってヘッダーとの間にすき間ができても行を見せない） */}
      <div
        aria-hidden="true"
        style={{ top: headerHeight }}
        className={`sticky z-[15] bg-[#a9b4ba] pt-1.5 before:absolute before:inset-x-0 before:-top-5 before:h-[21px] before:bg-[#a9b4ba] ${
          isStuck ? 'shadow-[0_7px_6px_-5px_rgb(0_0_0/0.3)]' : ''
        }`}
      >
        <div className="relative overflow-clip rounded-t-xl border border-b-0 border-gray-400/60 bg-gray-50">
          <div
            style={{ width: nameColWidth }}
            className="absolute inset-y-0 left-0 z-10 flex flex-col items-center justify-center whitespace-nowrap border-b border-r border-gray-200 bg-gray-50"
          >
            {/* 「氏名」の見出しは見ればわかるので、寮の名前と人数を置く */}
            <div className="text-lg font-bold leading-tight text-gray-800">{title}</div>
            <div className="text-xs text-gray-500">{subtitle}</div>
          </div>
          <table ref={headTableRef} style={tableStyle} className="table-fixed border-separate border-spacing-0 text-xs will-change-transform">
            {columns}
            <thead>
              <tr>
                <th />
                {dateHeaders}
              </tr>
            </thead>
          </table>
        </div>
      </div>
      <div ref={scrollRef} className="relative overflow-x-auto rounded-b-xl border border-t-0 border-gray-400/60 bg-[#ebe7df] shadow-sm">
        <table style={tableStyle} className="table-fixed border-separate border-spacing-0 text-xs">
          {columns}
          {/* 画面の読み上げ用の見出し（見えている見出しは別の表なので、読み上げからは外している） */}
          <thead className="sr-only">
            <tr>
              <th>{title} {subtitle}</th>
              {dateHeaders}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  )
}
