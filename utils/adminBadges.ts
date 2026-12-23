import type { SupabaseClient } from '@supabase/supabase-js'
import type { AdminBadges } from '@/app/admin/components/AdminHeader'

// 管理画面のタブに付ける件数（弁当＝弁当注文アプリへ送れていない注文、設定＝承認待ちのスタッフ）。
// 読めないとき（表がまだない環境など）は 0 とする
export async function fetchAdminBadges(admin: SupabaseClient): Promise<AdminBadges> {
  const [unsent, pending] = await Promise.all([
    admin.from('bento_sync_queue').select('*', { count: 'exact', head: true }).eq('status', 'failed'),
    admin.from('pending_admins').select('*', { count: 'exact', head: true }),
  ])
  return { unsentBento: unsent.count ?? 0, pendingAdmins: pending.count ?? 0 }
}
