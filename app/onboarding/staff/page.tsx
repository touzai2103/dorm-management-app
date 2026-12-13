import { createClient } from '@/utils/supabase/server'
import BackLink from '@/app/components/BackLink'
import { createAdminClient } from '@/utils/supabase/admin'
import { redirect } from 'next/navigation'
import StaffRegisterForm from './StaffRegisterForm'

export default async function StaffRegisterPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const adminClient = createAdminClient()
  const [{ data: authLink }, { data: pending }] = await Promise.all([
    supabase.from('student_auth_links').select('student_id').eq('auth_uid', user.id).maybeSingle(),
    adminClient.from('pending_admins').select('auth_uid').eq('auth_uid', user.id).maybeSingle(),
  ])

  if (authLink) redirect('/')
  if (pending) redirect('/pending')

  return (
    <div className="min-h-screen bg-[#a9b4ba] py-8 px-4 animate-page-in">
      <div className="max-w-sm mx-auto bg-white rounded-2xl shadow-lg p-6">
        <div className="flex items-center gap-2 mb-1">
          <BackLink href="/onboarding" />
          <h1 className="text-xl font-bold text-gray-900">スタッフ申請</h1>
        </div>
        <p className="text-sm text-gray-500 mb-6">
          管理者が承認するまでアプリは利用できません。
        </p>
        <StaffRegisterForm />
      </div>
    </div>
  )
}
