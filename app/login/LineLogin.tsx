'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

// ホーム画面に追加したアプリ（PWA）でのLINEログイン。
//
// iPhoneでは、LINEアプリで許可したあとの画面が Safari・Chrome で開き、アプリとはCookieが別になる。
// そこでアプリでは、LINEのログイン画面を別の画面で開き、アプリ自身はこの画面に残って、
// ログインが届いたか（/api/auth/line/handoff）を確かめ続ける。届いたらホームへ進む。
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

  // 待っているあいだは、数秒ごとと、アプリに戻ってきたときに確かめる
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
    const onReturn = () => {
      if (document.visibilityState === 'visible') check()
    }
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('focus', onReturn)
    window.addEventListener('pageshow', onReturn)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('focus', onReturn)
      window.removeEventListener('pageshow', onReturn)
    }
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

// LINEでログインするボタン。アプリでは、用意したURLを別の画面で開く。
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
  if (ctx?.standalone && ctx.url) {
    return (
      <a href={ctx.url} target="_blank" rel="noopener" onClick={ctx.start} className={className}>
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
