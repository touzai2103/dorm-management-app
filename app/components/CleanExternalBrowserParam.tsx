'use client'

import { useEffect } from 'react'

// グループLINEで案内するURLには、LINEで押したときに Safari・Chrome で開くための
// ?openExternalBrowser=1 が付いている。開いたあとは要らないので、アドレスから取り除く。
// 付いたままホーム画面に追加すると、iPhone では使い方ガイドなどを開いたときに
// アプリの中にブラウザの画面（上に✕とURL）が重なって開いてしまう（2026-12-12 実機で確認）。
export default function CleanExternalBrowserParam() {
  useEffect(() => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('openExternalBrowser')) return
    url.searchParams.delete('openExternalBrowser')
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  }, [])
  return null
}
