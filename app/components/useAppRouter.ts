'use client'

import { useMemo, useReducer } from 'react'
import { useRouter } from 'next/navigation'

// router.refresh() を使う部品は、next/navigation の useRouter の代わりにこれを使う。
// 保存したあとの新しい内容が届いているのに、まれに画面に出ないまま止まり、ボタンも押せないままになることがある
// （React 19.1 と Next.js 15.5 で確認）。何か1つ状態が変わると出てくるので、少しあとに軽く描き直させる
export function useAppRouter() {
  const router = useRouter()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  return useMemo(() => ({
    ...router,
    refresh() {
      router.refresh()
      for (const ms of [300, 1500, 4000]) setTimeout(redraw, ms)
    },
  }), [router])
}
