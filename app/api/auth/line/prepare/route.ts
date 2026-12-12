import { NextRequest, NextResponse } from 'next/server'
import { HANDOFF_COOKIE, RETRY_COOKIE, resumeLineLogin, startLineLogin } from '@/utils/lineLogin'

// ホーム画面に追加したアプリのログイン画面から、前もって呼ぶ。
// state と合言葉をアプリのCookieに置き、LINEのログイン画面のURLを返す。
// アプリはそのURLを別の画面で開き、自分はログイン画面に残って、ログインが届くのを待つ。
export async function POST(request: NextRequest) {
  const login =
    (await resumeLineLogin(request.cookies.get(HANDOFF_COOKIE)?.value)) ??
    (await startLineLogin())
  const response = NextResponse.json({ url: login.url })
  login.applyCookies(response)
  response.cookies.delete(RETRY_COOKIE)
  response.headers.set('Cache-Control', 'no-store')
  return response
}
