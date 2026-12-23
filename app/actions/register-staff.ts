'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import {
  normalizeFurigana,
  normalizeName,
  normalizePhone,
  validateFurigana,
  validateName,
  validatePhone,
} from '@/utils/studentFields'

export type RegisterStaffState = {
  errors?: {
    name?: string
    furigana?: string
    phone?: string
  }
  // 欄に関係しない失敗。フォームの上に出す
  formError?: string
  // 送った内容。エラーで戻ったときに、入力し直さずに済むようにする
  values?: { name: string; furigana: string; phone: string }
} | null

export async function registerStaff(
  _prev: RegisterStaffState,
  formData: FormData
): Promise<RegisterStaffState> {
  const name = normalizeName(formData.get('name') as string)
  const furigana = normalizeFurigana(formData.get('furigana') as string)
  const phone = normalizePhone(formData.get('phone') as string)
  const values = { name, furigana, phone }

  const errors: NonNullable<RegisterStaffState>['errors'] = {}
  const nameError = validateName(name)
  const furiganaError = validateFurigana(furigana)
  const phoneError = validatePhone(phone)
  if (nameError) errors.name = nameError
  if (furiganaError) errors.furigana = furiganaError
  if (phoneError) errors.phone = phoneError

  if (Object.keys(errors).length > 0) return { errors, values }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const { error } = await admin.from('pending_admins').upsert(
    { auth_uid: user.id, name, furigana, phone },
    { onConflict: 'auth_uid' }
  )

  if (error) {
    console.error('[register-staff] error:', JSON.stringify(error))
    return { formError: '申請できませんでした。時間をおいて、もう一度お試しください。', values }
  }

  redirect('/pending')
}
