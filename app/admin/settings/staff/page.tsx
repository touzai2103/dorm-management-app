import { redirect } from 'next/navigation'
import BackLink from '@/app/components/BackLink'
import AdminMgmt from '@/app/admin/components/AdminMgmt'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { getAdminRole } from '@/utils/isAdmin'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const role = await getAdminRole(user.id)
  if (!role) redirect('/')

  const admin = createAdminClient()
  const [{ data: dbAdmins }, { data: pendingAdmins }] = await Promise.all([
    admin.from('admins').select('auth_uid, name, furigana, role'),
    admin.from('pending_admins')
      .select('auth_uid, name, furigana, phone, requested_at')
      .order('requested_at', { ascending: true }),
  ])
  // 環境変数で決めた管理者は、画面からは変えられないので出さない
  const envAdminUids = (process.env.ADMIN_AUTH_UIDS ?? '').split(',').map(s => s.trim()).filter(Boolean)
  const managedAdmins = (dbAdmins ?? [])
    .filter(a => !envAdminUids.includes(a.auth_uid))
    .map(a => ({ auth_uid: a.auth_uid, name: a.name ?? null, furigana: a.furigana ?? '', role: a.role as 'admin' | 'viewer' }))
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === 'admin' ? -1 : 1
      return a.furigana.localeCompare(b.furigana, 'ja')
    })

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
        <BackLink href="/admin/settings" label="設定" />
        <h1 className="text-base font-bold text-gray-900">管理者と閲覧者</h1>
      </header>
      <main className="px-4 py-6 max-w-3xl mx-auto space-y-6">
        {managedAdmins.length === 0 && !pendingAdmins?.length && (
          <p className="rounded-xl bg-white shadow-sm px-4 py-3 text-sm text-gray-500">登録されているスタッフはいません。</p>
        )}
        <AdminMgmt pendingAdmins={pendingAdmins ?? []} managedAdmins={managedAdmins} isViewer={role === 'viewer'} />
      </main>
    </div>
  )
}
