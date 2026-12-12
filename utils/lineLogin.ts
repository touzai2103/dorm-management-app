import { createHash, randomBytes, randomUUID } from 'crypto'
import type { NextResponse } from 'next/server'
import { createAdminClient } from '@/utils/supabase/admin'

// LINEログインの開始と、ログインの引き継ぎ（supabase/line_login_requests.sql）で使う共通の処理。
//
// iPhoneのホーム画面に追加したアプリでは、LINEアプリで許可したあとの画面が Safari・Chrome で開き、
// アプリとはCookieが別になる。そこで、ログインの開始ごとに「合言葉」を作ってアプリのCookieだけに置き、
// 許可がどのブラウザで終わっても、合言葉を持つアプリがあとからログインを受け取れるようにする。

export const STATE_COOKIE = 'line_oauth_state'
export const RETRY_COOKIE = 'line_oauth_retry'
export const HANDOFF_COOKIE = 'line_handoff'
const LIFETIME_SECONDS = 600 // 10分（表の expires_at の初期値と同じ）

export function hashHandoff(handoff: string) {
  return createHash('sha256').update(handoff).digest('hex')
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge,
    path: '/',
  }
}

function authorizeUrl(state: string) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL!
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.LINE_CHANNEL_ID!,
    redirect_uri: `${siteUrl}/auth/callback/line`,
    state,
    scope: 'profile openid',
  })
  return `https://access.line.me/oauth2/v2.1/authorize?${params}`
}

// まだLINEで許可されていない、期限内のログインの開始があれば、それを使い続ける
// （ホーム画面のアプリが開き直されたときに、待っているログインを捨てないように）
export async function resumeLineLogin(handoff: string | undefined) {
  if (!handoff) return null
  const { data: row, error } = await createAdminClient()
    .from('line_login_requests')
    .select('state, expires_at, completed_at, consumed_at')
    .eq('handoff_hash', hashHandoff(handoff))
    .maybeSingle()
  if (error) return null
  // 期限の1分前を過ぎたものは使わない（LINEの画面にいるあいだに切れないように）
  if (!row || row.completed_at || row.consumed_at) return null
  if (new Date(row.expires_at).getTime() - 60_000 <= Date.now()) return null
  const state: string = row.state
  return {
    url: authorizeUrl(state),
    applyCookies(response: NextResponse) {
      response.cookies.set(STATE_COOKIE, state, cookieOptions(LIFETIME_SECONDS))
    },
  }
}

// LINEのログイン画面のURLを作り、state と合言葉を表とCookieに置く。
// 表に書けなかったとき（表がまだないなど）も、ふつうのログインはできるように続ける。
export async function startLineLogin() {
  const state = randomUUID()
  const handoff = randomBytes(32).toString('base64url')
  const url = authorizeUrl(state)

  let handoffReady = false
  try {
    const admin = createAdminClient()
    // 1日以上前の行は消す（期限切れの行がたまらないように）
    await admin
      .from('line_login_requests')
      .delete()
      .lt('expires_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
    const { error } = await admin
      .from('line_login_requests')
      .insert({ state, handoff_hash: hashHandoff(handoff) })
    if (error) console.error('[LINE login] request insert:', error.message)
    else handoffReady = true
  } catch (e) {
    console.error('[LINE login] request insert:', e)
  }

  function applyCookies(response: NextResponse) {
    response.cookies.set(STATE_COOKIE, state, cookieOptions(LIFETIME_SECONDS))
    if (handoffReady) {
      response.cookies.set(HANDOFF_COOKIE, handoff, cookieOptions(LIFETIME_SECONDS))
    }
  }

  return { url, applyCookies }
}

export function setRetryCookie(response: NextResponse) {
  response.cookies.set(RETRY_COOKIE, '1', cookieOptions(300))
}
