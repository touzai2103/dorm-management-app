import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/utils/supabase/admin'
import { DELETED_STUDENT_MESSAGE, resolveByLineUserId } from '@/utils/studentLineLink'
import RegisterForm from './RegisterForm'

export default async function RegisterPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: existing } = await supabase
    .from('student_auth_links')
    .select('id')
    .eq('auth_uid', user.id)
    .single()

  if (existing) redirect('/')

  // 在籍に戻された寮生は元のデータにつなぎ直す。削除された寮生には入力欄を出さず、案内だけを出す
  const lineLink = await resolveByLineUserId(createAdminClient(), user)
  if (lineLink.kind === 'relinked') redirect('/')
  if (lineLink.kind === 'blocked') {
    return (
      <div className="min-h-screen bg-[#a9b4ba] py-8 px-4 animate-page-in">
        <div className="max-w-sm mx-auto bg-white rounded-2xl shadow-lg p-6">
          <h1 className="text-xl font-bold text-gray-900 mb-3">登録できません</h1>
          <p className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
            {DELETED_STUDENT_MESSAGE}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#a9b4ba] py-8 px-4 animate-page-in">
      <div className="max-w-sm mx-auto bg-white rounded-2xl shadow-lg p-6">
        <h1 className="text-xl font-bold text-gray-900 mb-1">初回登録</h1>
        <p className="text-sm text-gray-500 mb-6">
          以下の情報を入力してください。
        </p>
        <RegisterForm />
      </div>
    </div>
  )
}
