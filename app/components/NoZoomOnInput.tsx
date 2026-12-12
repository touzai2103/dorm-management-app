'use client'

import { useEffect } from 'react'

// iPhone・iPad で、入力欄を押したときに画面が自動で拡大されるのを止める。
// 入力欄を押している間だけ viewport に maximum-scale=1 を付け、離れたら外す。
// ふだんは指で広げて拡大できる（文字を16pxにするだけでは、ホーム画面のアプリで拡大が止まらなかった）。
const BASE = 'width=device-width, initial-scale=1'
const LOCKED = `${BASE}, maximum-scale=1`

function isEditable(el: EventTarget | null): boolean {
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement
}

function isIOS(): boolean {
  // iPadOS の Safari は Mac と名乗るので、タッチできるかで見分ける
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
}

// 画面を移ると Next.js が viewport の meta を作り直すことがあるので、毎回その場で探す
function setViewport(content: string) {
  document.querySelectorAll<HTMLMetaElement>('meta[name="viewport"]').forEach(meta => {
    if (meta.getAttribute('content') !== content) meta.setAttribute('content', content)
  })
}

export default function NoZoomOnInput() {
  useEffect(() => {
    if (!isIOS()) return

    // 押した瞬間（フォーカスより前）に付けないと、拡大が先に始まってしまう
    const lock = (e: Event) => {
      if (isEditable(e.target)) setViewport(LOCKED)
    }
    // 入力欄の上から指でスクロールしただけのとき（フォーカスしない）や、入力を終えたときに外す
    const unlock = () => {
      // 次の入力欄へ移ったとき・入力中は外さない
      setTimeout(() => {
        if (!isEditable(document.activeElement)) setViewport(BASE)
      }, 300)
    }
    document.addEventListener('touchstart', lock, { passive: true, capture: true })
    document.addEventListener('focusin', lock, true)
    document.addEventListener('focusout', unlock, true)
    document.addEventListener('touchend', unlock, { passive: true, capture: true })
    return () => {
      document.removeEventListener('touchstart', lock, true)
      document.removeEventListener('focusin', lock, true)
      document.removeEventListener('focusout', unlock, true)
      document.removeEventListener('touchend', unlock, true)
      setViewport(BASE)
    }
  }, [])
  return null
}
