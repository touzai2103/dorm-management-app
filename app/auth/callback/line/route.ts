import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { RETRY_COOKIE, STATE_COOKIE } from '@/utils/lineLogin'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const storedState = request.cookies.get(STATE_COOKIE)?.value

  console.log('[LINE callback] code:', !!code, 'state match:', state === storedState, 'storedState:', !!storedState)

  // LINEの画面で「キャンセル」などを押したとき
  if (searchParams.get('error')) {
    return NextResponse.redirect(`${origin}/login?error=line_cancelled`)
  }

  const supabaseAdmin = createAdminClient()

  // ふつうの場合：ログインを始めたのと同じブラウザに戻ってきた
  if (code && state && state === storedState) {
    const result = await verifyLineUser(code, origin)
    if (!result.ok) return NextResponse.redirect(`${origin}/login?error=${result.error}`)

    // 引き継ぎの行は使い終わりにする（同じCookieを持つアプリが待っていれば、それで終わる）
    const now = new Date().toISOString()
    await supabaseAdmin
      .from('line_login_requests')
      .update({ email: result.email, completed_at: now, consumed_at: now })
      .eq('state', state)

    // Supabase の検証URLへリダイレクト
    // Supabase がトークンを検証し /auth/line-complete へ転送してくれる
    const response = NextResponse.redirect(result.actionLink)
    response.cookies.delete(STATE_COOKIE)
    response.cookies.delete(RETRY_COOKIE)
    return response
  }

  // iPhoneのホーム画面に追加したアプリから始めたときなど、LINEアプリで許可したあと、
  // ログインを始めたのとは別のブラウザ（普段使うブラウザ）に戻ってきた。
  // 始めたアプリがあとから受け取れるように、LINEで許可された結果を引き継ぎの行に残す。
  if (code && state) {
    const { data: request_ } = await supabaseAdmin
      .from('line_login_requests')
      .select('state, expires_at, completed_at, consumed_at')
      .eq('state', state)
      .maybeSingle()
    const waiting =
      request_ &&
      !request_.completed_at &&
      !request_.consumed_at &&
      new Date(request_.expires_at).getTime() > Date.now()

    if (waiting) {
      const result = await verifyLineUser(code, origin)
      if (!result.ok) return NextResponse.redirect(`${origin}/login?error=${result.error}`)
      const { error } = await supabaseAdmin
        .from('line_login_requests')
        .update({ email: result.email, completed_at: new Date().toISOString() })
        .eq('state', state)
        .is('completed_at', null)
      if (error) {
        console.error('[LINE callback] handoff update:', error.message)
        return NextResponse.redirect(`${origin}/login?error=session_error`)
      }
      const response = NextResponse.redirect(`${origin}/login/handoff`)
      response.cookies.delete(RETRY_COOKIE)
      return response
    }
  }

  {
    // 引き継ぎの行も見つからない（期限切れなど）。
    // 受け取ったコードは使わずに捨て、戻ってきたこのブラウザで最初からやり直す（1回だけ）。
    if (!request.cookies.get(RETRY_COOKIE)) {
      return NextResponse.redirect(`${origin}/api/auth/line?retry=1`)
    }
    const response = NextResponse.redirect(`${origin}/login?error=invalid_state`)
    response.cookies.delete(RETRY_COOKIE)
    return response
  }
}

type VerifyResult =
  | { ok: true; email: string; actionLink: string }
  | { ok: false; error: string }

// LINEのコードを確かめ、LINEのアカウントに対応するログイン用アカウントを用意する
// （なければ作る）。ログイン用のリンクも返す。
async function verifyLineUser(code: string, origin: string): Promise<VerifyResult> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL!

  // LINEのコードをアクセストークンに交換
  const tokenRes = await fetch('https://api.line.me/oauth2/v2.1/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: `${siteUrl}/auth/callback/line`,
      client_id: process.env.LINE_CHANNEL_ID!,
      client_secret: process.env.LINE_CHANNEL_SECRET!,
    }),
  })

  const lineTokens = await tokenRes.json()
  console.log('[LINE callback] token response:', lineTokens.access_token ? 'OK' : lineTokens.error)
  if (!lineTokens.access_token) return { ok: false, error: 'line_token_error' }

  // LINEユーザー情報を取得
  const profileRes = await fetch('https://api.line.me/v2/profile', {
    headers: { Authorization: `Bearer ${lineTokens.access_token}` },
  })
  const lineProfile = await profileRes.json()
  const { userId: lineUserId, displayName } = lineProfile
  if (!lineUserId) return { ok: false, error: 'line_profile_error' }

  const syntheticEmail = `line_${lineUserId}@line.local`
  const supabaseAdmin = createAdminClient()

  // マジックリンクを生成（ユーザーが存在しなければ自動作成）
  const { data: linkData, error: linkError } =
    await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: syntheticEmail,
      options: { redirectTo: `${origin}/auth/line-complete` },
    })

  console.log('[LINE callback] generateLink:', linkError ? linkError.message : 'OK', 'action_link:', !!linkData?.properties?.action_link)
  if (linkError || !linkData?.properties?.action_link) return { ok: false, error: 'session_error' }

  // LINEユーザー情報をメタデータに保存
  await supabaseAdmin.auth.admin.updateUserById(linkData.user.id, {
    user_metadata: {
      provider: 'line',
      line_id: lineUserId,
      display_name: displayName,
    },
  })

  return { ok: true, email: syntheticEmail, actionLink: linkData.properties.action_link }
}
