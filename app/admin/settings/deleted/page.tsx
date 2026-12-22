import { redirect } from 'next/navigation'
import BackLink from '@/app/components/BackLink'
import DeletedStudentsSection from '@/app/admin/components/DeletedStudentsSection'
import { fetchDeletedStudentsInListOrder } from '@/utils/studentOrder'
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

  const students = await fetchDeletedStudentsInListOrder(createAdminClient())

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
        <BackLink href="/admin/settings" label="設定" />
        <h1 className="text-base font-bold text-gray-900">削除済みの生徒</h1>
      </header>
      <main className="px-4 py-6 max-w-3xl mx-auto space-y-6">
        <DeletedStudentsSection students={students} />
      </main>
    </div>
  )
}
