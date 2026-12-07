// Supabase の無料プランは、7日間アクセスがないとプロジェクトが一時停止する。
// 夏休み・冬休みなどで寮生がアプリを使わない期間も止まらないよう、Vercel の定期実行（vercel.json の crons）から
// 1日1回呼び出して、DB に軽く問い合わせる。定期実行は本番の環境でだけ動く。

import { createAdminClient } from '@/utils/supabase/admin'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  // Vercel の定期実行は、環境変数 CRON_SECRET の値を Authorization ヘッダーに付けて呼び出す。
  // それ以外（外部からの呼び出し）は受け付けない
  const secret = process.env.CRON_SECRET
  if (!secret) {
    console.error('[keepalive] CRON_SECRET が設定されていません')
    return new Response('CRON_SECRET is not set', { status: 500 })
  }
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  const { error } = await createAdminClient().from('students').select('id').limit(1)
  if (error) {
    console.error('[keepalive] Supabase への問い合わせに失敗しました:', error.message)
    return new Response('Supabase query failed', { status: 500 })
  }
  return new Response('ok')
}
