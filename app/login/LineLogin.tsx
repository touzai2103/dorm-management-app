'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

// ホーム画面に追加したアプリ（PWA）でのLINEログイン。
//
// iPhoneでは、LINEアプリで許可したあとの画面が Safari・Chrome で開き、アプリとはCookieが別になる。
// そこでアプリでは、LINEアプリでログインしてもらい、アプリに戻ってきたときに
// ログインが届いたか（/api/auth/line/handoff）を確かめる。届いたらホームへ進む。
// ブラウザで開いているときは、これまでどおり同じ画面でLINEのログインへ進む。

type Status = 'idle' | 'waiting' | 'done'

type LineLoginState = {
  standalone: boolean
  url: string | null // 前もって用意したLINEのログイン画面のURL（アプリのときだけ）
  status: Status
  start: () => void
}

const LineLoginContext = createContext<LineLoginState | null>(null)

const POLL_MS = 2000
const WAIT_LIMIT_MS = 10 * 60 * 1000 // 合言葉の期限と同じ

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function LineLoginProvider({ children }: { children: React.ReactNode }) {
  const [standalone, setStandalone] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const waitingSince = useRef<number | null>(null)
  const checking = useRef(false)

  const prepare = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/line/prepare', { method: 'POST' })
      const data = await res.json()
      if (typeof data.url === 'string') setUrl(data.url)
    } catch {
      setUrl(null) // 用意できなければ、ふつうのログイン（同じ画面）に戻す
    }
  }, [])

  // ログインが届いたかを確かめる
  const check = useCallback(async () => {
    if (checking.current) return
    checking.current = true
    try {
      const res = await fetch('/api/auth/line/handoff', { method: 'POST' })
      const { status: s } = await res.json()
      if (s === 'done') {
        setStatus('done')
        window.location.replace('/')
      } else if (s === 'pending') {
        if (waitingSince.current === null) waitingSince.current = Date.now()
        setStatus('waiting')
      } else {
        // 待っているログインがない（期限切れなど）：次に押したときのために用意し直す
        waitingSince.current = null
        setStatus('idle')
        await prepare()
      }
    } catch {
      // 電波が悪いときなどは、次の確認でやり直す
    } finally {
      checking.current = false
    }
  }, [prepare])

  // アプリで開いたときだけ：ログインがもう届いていないかを確かめ、LINEのログイン画面のURLを用意する
  useEffect(() => {
    if (!isStandalone()) return
    setStandalone(true)
    check().then(() => prepare())
  }, [check, prepare])

  // アプリに戻ってきたとき（LINEアプリやブラウザから切り替えたとき、重なった画面を閉じたとき）は、
  // 押したかどうかにかかわらず確かめる（iPhoneがアプリの画面を読み込み直した場合も、ここと最初の確認で拾う）
  useEffect(() => {
    if (!standalone) return
    const onReturn = () => {
      if (document.visibilityState === 'visible') check()
    }
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('focus', onReturn)
    window.addEventListener('pageshow', onReturn)
    return () => {
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('focus', onReturn)
      window.removeEventListener('pageshow', onReturn)
    }
  }, [standalone, check])

  // 待っているあいだは、数秒ごとに確かめる
  useEffect(() => {
    if (status !== 'waiting') return
    const timer = setInterval(() => {
      if (waitingSince.current && Date.now() - waitingSince.current > WAIT_LIMIT_MS) {
        waitingSince.current = null
        setStatus('idle')
        prepare()
        return
      }
      check()
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [status, check, prepare])

  const start = useCallback(() => {
    waitingSince.current = Date.now()
    setStatus('waiting')
  }, [])

  return (
    <LineLoginContext.Provider value={{ standalone, url, status, start }}>
      {children}
    </LineLoginContext.Provider>
  )
}

// LINEでログインするボタン。
// アプリでは、前もって用意したLINEのログイン画面のURLを、そのまま押してもらう。
// iPhoneでは、LINEのURLを直接押すとLINEアプリが開き、アプリの画面はこのまま残る。
// （別の画面（target="_blank"）で開くと、アプリの上に空のブラウザの画面が重なって残ってしまった。
//   また、サーバーを経由して移ると、LINEアプリが開かずアプリの中でLINEの画面に移ってしまう）
// URLを用意できるまでは押せない（用意する前のふつうのログインに進むと、引き継ぎができないため）。
export function LineLoginLink({
  href,
  className,
  children,
}: {
  href: string
  className: string
  children: React.ReactNode
}) {
  const ctx = useContext(LineLoginContext)
  if (ctx?.standalone) {
    if (!ctx.url) {
      return (
        <span aria-disabled="true" className={`${className} opacity-60`}>
          {children}
        </span>
      )
    }
    return (
      <a href={ctx.url} onClick={ctx.start} className={className}>
        {children}
      </a>
    )
  }
  return (
    <a href={href} className={className}>
      {children}
    </a>
  )
}

// アプリでLINEのログインを始めたあとの案内
export function LineLoginWaiting() {
  const ctx = useContext(LineLoginContext)
  if (!ctx || ctx.status === 'idle') return null
  return (
    <div
      role="status"
      className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-700 leading-relaxed"
    >
      {ctx.status === 'done' ? (
        <p className="font-medium">ログインしました。</p>
      ) : (
        <>
          <p className="font-medium">LINEで「許可する」を押したら、このアプリに戻ってください。</p>
          <p className="mt-1">自動でログインします。</p>
        </>
      )}
    </div>
  )
}
