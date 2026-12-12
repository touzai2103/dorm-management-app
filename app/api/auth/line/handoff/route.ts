import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { createClient } from '@/utils/supabase/server'
import { HANDOFF_COOKIE, hashHandoff } from '@/utils/lineLogin'

// ホーム画面に追加したアプリが、ログインが届いたかを確かめる。
// 返す status：
//   none    … 待っているログインはない（合言葉がない、期限切れ）
//   pending … まだLINEで許可されていない
//   done    … ログインした（このアプリのCookieにログイン状態を置いた）
export async function POST(request: NextRequest) {
  const handoff = request.cookies.get(HANDOFF_COOKIE)?.value
  if (!handoff) return reply('none')

  const admin = createAdminClient()
  const { data: row } = await admin
    .from('line_login_requests')
    .select('state, email, expires_at, completed_at, consumed_at')
    .eq('handoff_hash', hashHandoff(handoff))
    .maybeSingle()

  if (!row) return reply('none', true)
  // 同じブラウザでログインが終わった（Cookieを共有している）
  if (row.consumed_at) return reply('done', true)
  if (!row.completed_at || !row.email) {
    if (new Date(row.expires_at).getTime() <= Date.now()) return reply('none', true)
    return reply('pending')
  }

  // 受け取りは1回だけ（同時に2回来ても、片方だけが通る）
  const { data: claimed } = await admin
    .from('line_login_requests')
    .update({ consumed_at: new Date().toISOString() })
    .eq('state', row.state)
    .is('consumed_at', null)
    .select('state')
  if (!claimed?.length) return reply('none', true)

  // ログイン用のリンクを作り、このサーバーで確かめて、ログイン状態をこのアプリのCookieに置く
  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: row.email,
  })
  const tokenHash = linkData?.properties?.hashed_token
  if (linkError || !tokenHash) {
    console.error('[LINE handoff] generateLink:', linkError?.message)
    return reply('error', true)
  }
  const supabase = await createClient()
  const { error: verifyError } = await supabase.auth.verifyOtp({
    type: 'magiclink',
    token_hash: tokenHash,
  })
  if (verifyError) {
    console.error('[LINE handoff] verifyOtp:', verifyError.message)
    return reply('error', true)
  }
  return reply('done', true)
}

function reply(status: 'none' | 'pending' | 'done' | 'error', clearCookie = false) {
  const response = NextResponse.json({ status })
  response.headers.set('Cache-Control', 'no-store')
  if (clearCookie) response.cookies.delete(HANDOFF_COOKIE)
  return response
}
