'use client'

import { use } from 'react'

// 今日の弁当の注文内容（生徒のホームと、管理画面の生徒詳細の「今日」の行にダイジェストを出す）
export type TodayBento = { items: { name: string; quantity: number }[] }

// 今日の弁当のメニューを縦に並べる上限（行の高さ＝トグルの高さに収めるため。超えた分は「ほかN品」）
const TODAY_BENTO_MAX_LINES = 4

// 「今日」の行の、日付とトグルの間に出す今日の弁当のダイジェスト。注文がない日は何も出さない
export default function TodayBentoDigest({ promise }: { promise: Promise<TodayBento | null> }) {
  const today = use(promise)
  if (!today || today.items.length === 0) return null
  const items = today.items
  const shown = items.length > TODAY_BENTO_MAX_LINES ? items.slice(0, TODAY_BENTO_MAX_LINES - 1) : items
  const rest = items.length - shown.length
  return (
    <div className="min-w-0 max-w-full text-[10px] leading-[12px] text-orange-700">
      <div className="font-bold">今日の弁当：</div>
      {shown.map((i, k) => (
        <div key={k} className="truncate">{i.name}×{i.quantity}</div>
      ))}
      {rest > 0 && <div>ほか{rest}品</div>}
    </div>
  )
}
