import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { getAdminRole } from '@/utils/isAdmin'

type Admin = ReturnType<typeof createAdminClient>

// 操作してよい管理者か（閲覧者は見るだけなので null）。だれが変えたかの記録に残す名前も返す
export async function currentAdmin(): Promise<{ admin: Admin; uid: string; name: string } | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  if ((await getAdminRole(user.id)) !== 'admin') return null
  const admin = createAdminClient()
  const envAdminUids = (process.env.ADMIN_AUTH_UIDS ?? '').split(',').map(s => s.trim()).filter(Boolean)
  if (envAdminUids.includes(user.id)) return { admin, uid: user.id, name: 'スーパー管理者' }
  const { data } = await admin.from('admins').select('name').eq('auth_uid', user.id).maybeSingle()
  return { admin, uid: user.id, name: data?.name ?? '管理者' }
}
