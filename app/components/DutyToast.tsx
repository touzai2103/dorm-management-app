'use client'

import { useEffect, useState } from 'react'

const EVENT = 'duty-saved'
const SHOW_MS = 4000

export function announceDuty(text: string) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: text }))
}

// 記録・取り消しをした直後に、日付と寮を画面の下に数秒出す（隣の寮や別の日を押したことに気づけるように）。
// 一覧の行の中に出すと下の行がずれて次の押し間違いにつながるので、画面の下に浮かせる
export default function DutyToast() {
  const [message, setMessage] = useState<{ text: string; key: number } | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const show = (e: Event) => {
      setMessage({ text: (e as CustomEvent<string>).detail, key: Date.now() })
      clearTimeout(timer)
      timer = setTimeout(() => setMessage(null), SHOW_MS)
    }
    window.addEventListener(EVENT, show)
    return () => {
      window.removeEventListener(EVENT, show)
      clearTimeout(timer)
    }
  }, [])

  return (
    <div role="status" className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pointer-events-none">
      {message && (
        <p key={message.key} className="rounded-xl bg-gray-900/90 px-4 py-3 text-sm font-medium text-white shadow-lg animate-page-in">
          {message.text}
        </p>
      )}
    </div>
  )
}
