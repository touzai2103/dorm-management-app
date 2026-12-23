import { createClient } from '@/utils/supabase/server'
import BackLink from '@/app/components/BackLink'
import { createAdminClient } from '@/utils/supabase/admin'
import { redirect } from 'next/navigation'
import Link from 'next/link'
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
          <h1 className="text-xl font-bold text-gray-900">管理画面の申請</h1>
        </div>
        <p className="text-sm text-gray-500 mb-4">
          管理者が承認するまでアプリは利用できません。
        </p>
        {/* 食事の申告や当直をする先生が、間違えてここに来ることが多い */}
        <div className="mb-6 rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
          <p>食事の申告や当直の記録をする先生は、この申請ではありません。</p>
          <Link href="/register" className="mt-1 inline-block py-1 font-bold underline underline-offset-2 active:text-amber-950">寮生・先生として登録する</Link>
        </div>
        <StaffRegisterForm />
      </div>
    </div>
  )
}
