'use client'

import { useEffect, useRef } from 'react'

// 設定の1項目を、画面を移らずにその場で開け閉めするカード。
// 開いた中から詳細画面へ行って戻ってきたときに閉じていると場所を見失うので、開け閉めをタブを閉じるまで覚えておく
export default function FoldCard({
  id,
  title,
  note,
  badge,
  children,
}: {
  id: string
  title: string
  note: string
  badge?: React.ReactNode
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDetailsElement>(null)
  const key = `fold:${id}`

  useEffect(() => {
    if (ref.current && sessionStorage.getItem(key) === '1') ref.current.open = true
  }, [key])

  return (
    <details ref={ref} className="group rounded-xl bg-white shadow-sm overflow-hidden" onToggle={e => sessionStorage.setItem(key, e.currentTarget.open ? '1' : '0')}>
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-gray-50 active:bg-gray-200 transition-colors duration-100 [&::-webkit-details-marker]:hidden">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-gray-400 transition-transform duration-200 group-open:rotate-90"
        >
          <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.168 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z" clipRule="evenodd" />
        </svg>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-gray-800">{title}</span>
          <span className="block text-xs text-gray-500 mt-0.5">{note}</span>
        </span>
        {badge}
      </summary>
      <div className="border-t border-gray-100">{children}</div>
    </details>
  )
}
