// Supabase の無料プランは、7日間アクセスがないとプロジェクトが一時停止する。
// 夏休み・冬休みなどで寮生がアプリを使わない期間も止まらないよう、Vercel の定期実行（vercel.json の crons）から
// 1日1回呼び出して、DB に軽く問い合わせる。定期実行は本番の環境でだけ動く。
// あわせて、弁当注文アプリの「部屋」から寮生の建物と部屋番号を取り込む（失敗しても、この処理は成功とする）。

import { createAdminClient } from '@/utils/supabase/admin'
import { syncRooms } from '@/utils/appsheet/roomSync'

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

  const admin = createAdminClient()
  const { error } = await admin.from('students').select('id').limit(1)
  if (error) {
    console.error('[keepalive] Supabase への問い合わせに失敗しました:', error.message)
    return new Response('Supabase query failed', { status: 500 })
  }
  const rooms = await syncRooms(admin)
  return new Response(rooms.ok ? 'ok' : 'ok (rooms not synced)')
}
