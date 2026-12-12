'use client'

import { useEffect, useState } from 'react'

// 明日分をタブレットで注文済みとわかったら、注文欄の代わりに案内を出す。
// 確かめるには弁当注文アプリの大きな表を読むので、注文欄を先に出しておき、わかった時点で切り替える
// （切り替わる前に保存しようとしても、サーバー側で断る）
export default function TabletOrderGuard({
  tabletOrderedPromise,
  children,
}: {
  tabletOrderedPromise: Promise<boolean>
  children: React.ReactNode
}) {
  const [tabletOrdered, setTabletOrdered] = useState(false)
  useEffect(() => {
    let active = true
    tabletOrderedPromise.then(v => { if (active) setTabletOrdered(v) }, () => {})
    return () => { active = false }
  }, [tabletOrderedPromise])

  if (tabletOrdered) {
    return (
      <p role="alert" className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
        明日の弁当は、タブレットから注文済みです。内容は下の注文履歴で確認できます。変更・取消は寮の管理者に連絡してください。
      </p>
    )
  }
  return <>{children}</>
}
