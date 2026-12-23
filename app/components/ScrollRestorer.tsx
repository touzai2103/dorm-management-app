'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

export default function ScrollRestorer() {
  const pathname = usePathname()

  // リンクをクリックした瞬間に現在のスクロール位置を保存（遷移前に確実に取得）
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest('a[href]')
      if (!anchor) return
      const href = anchor.getAttribute('href') ?? ''
      if (!href.startsWith('/') && !href.startsWith('#')) return
      sessionStorage.setItem(`scroll:${pathname}`, String(window.scrollY))
    }
    document.addEventListener('click', handleClick, true)
    return () => document.removeEventListener('click', handleClick, true)
  }, [pathname])

  // パス変更後、保存済みのスクロール位置を復元
  useEffect(() => {
    // 「#…」付きのリンクで来たときは、その場所を優先する（読み込み中の画面にはまだ無いので、出てから動かす）
    const hash = decodeURIComponent(window.location.hash.slice(1))
    const target = Number(sessionStorage.getItem(`scroll:${pathname}`) ?? 0)
    if (!target && !hash) return
    // 読み込み中の画面はまだ短くて戻せないので、中身が出て届く高さになるまで待つ。待つ間に触られたらやめる
    const deadline = Date.now() + 8000
    let timer: ReturnType<typeof setTimeout>
    const stop = () => {
      clearTimeout(timer)
      window.removeEventListener('touchstart', stop)
      window.removeEventListener('wheel', stop)
    }
    const restore = () => {
      const loading = document.querySelector('main[aria-busy="true"]') !== null
      const reachable = hash ? document.getElementById(hash) !== null : document.documentElement.scrollHeight - window.innerHeight >= target
      if ((loading || !reachable) && Date.now() < deadline) {
        timer = setTimeout(restore, 100)
        return
      }
      if (hash) document.getElementById(hash)?.scrollIntoView({ behavior: 'instant' })
      else window.scrollTo({ top: target, behavior: 'instant' })
      stop()
    }
    timer = setTimeout(restore, 300)
    window.addEventListener('touchstart', stop, { passive: true })
    window.addEventListener('wheel', stop, { passive: true })
    return stop
  }, [pathname])

  return null
}
