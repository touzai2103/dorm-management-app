'use server'

import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { linkStudentIfMatched } from '@/utils/appsheet/studentLink'
import { syncRooms } from '@/utils/appsheet/roomSync'
import { DELETED_STUDENT_MESSAGE, lineUserIdOf, matchesDeletedStudent } from '@/utils/studentLineLink'
import {
  DUPLICATE_PHONE_MESSAGE,
  normalizeFurigana,
  normalizeName,
  normalizePhone,
  validateFurigana,
  validateName,
  validatePhone,
} from '@/utils/studentFields'

// 登録が終わったあとで、弁当アプリ（AppSheet）の名簿と照合し、照合できたら部屋も取り込む。
// 失敗しても登録には影響させない（照合できなかった生徒は「弁当注文の管理」に表示され、次に開いたときにも自動で照合を試みる）。
function linkToBentoRosterAfterResponse(studentId: string) {
  after(async () => {
    try {
      const admin = createAdminClient()
      if (await linkStudentIfMatched(admin, studentId)) await syncRooms(admin, studentId)
    } catch (e) {
      console.error('[register] bento roster link error:', e)
    }
  })
}

export type RegisterState = {
  // 欄に関係しないお知らせ（削除済みの寮生など。アンバーの枠）と失敗（赤の枠）。フォームの上に出す
  notice?: string
  formError?: string
  // 入力し直さずに済むよう、エラーのときは整えた入力内容を返す
  values?: { name: string; furigana: string; phone: string; dormitory: string; enrollment_year: string; club: string }
  errors?: {
    name?: string
    furigana?: string
    phone?: string
    dormitory?: string
    enrollment_year?: string
    club?: string
  }
} | null

export async function registerStudent(
  _prev: RegisterState,
  formData: FormData
): Promise<RegisterState> {
  const name = normalizeName(formData.get('name') as string)
  const furigana = normalizeFurigana(formData.get('furigana') as string)
  const phone = normalizePhone(formData.get('phone') as string)
  const dormitory = (formData.get('dormitory') as string)?.trim()
  const enrollmentYearStr = (formData.get('enrollment_year') as string)?.trim()
  const club = (formData.get('club') as string)?.trim()

  const errors: NonNullable<RegisterState>['errors'] = {}
  const currentYear = new Date().getFullYear()

  // 氏名（姓と名の間にスペース）・ふりがな（ひらがなのみ、スペースは取り除く）・携帯番号（11桁、全角は半角に直す）
  const nameError = validateName(name)
  if (nameError) errors.name = nameError
  const furiganaError = validateFurigana(furigana)
  if (furiganaError) errors.furigana = furiganaError
  const phoneError = validatePhone(phone)
  if (phoneError) errors.phone = phoneError

  // 所属寮
  if (!dormitory) {
    errors.dormitory = '所属寮を選択してください'
  } else if (dormitory !== '男子寮' && dormitory !== '女子寮') {
    errors.dormitory = '正しい所属寮を選択してください'
  }

  // 部活
  const VALID_CLUBS = ['無所属', '野球部', '男子バレー部', '女子バレー部', '男子バスケ部', '女子バスケ部', '弓道部', '剣道部', '教師']
  if (!club || !VALID_CLUBS.includes(club)) {
    errors.club = '部活を選択してください'
  }

  // 入学年度（教師の場合は不要）
  const isTeacher = club === '教師'
  const enrollmentYear = isTeacher ? null : parseInt(enrollmentYearStr, 10)
  if (!isTeacher) {
    if (!enrollmentYearStr) {
      errors.enrollment_year = '入学年度を選択してください'
    } else if (isNaN(enrollmentYear as number) || (enrollmentYear as number) < 2000 || (enrollmentYear as number) > currentYear + 1) {
      errors.enrollment_year = '正しい入学年度を選択してください'
    }
  }

  // 入力し直さずに済むよう、整えた値を画面に返す
  const values = { name, furigana, phone, dormitory, enrollment_year: enrollmentYearStr ?? '', club }
  if (Object.keys(errors).length > 0) return { errors, values }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const lineUserId = lineUserIdOf(user)

  // 管理者が削除した寮生と同じ人（同じLINEアカウント、または同じ氏名・電話番号）は登録させない。
  // 登録し直すときは、管理者が「在籍に戻す」を押す
  if (await matchesDeletedStudent(admin, lineUserId, name, phone)) {
    return { notice: DELETED_STUDENT_MESSAGE, values }
  }

  // 削除後に「在籍に戻す」で復元された生徒が再ログインした場合は、
  // 新しく作らずに元の生徒データへ紐づけ直す（氏名・電話番号が一致し、紐づけがない在籍中の生徒のみ）
  const { data: candidates } = await admin
    .from('students')
    .select('id')
    .eq('is_enrolled', true)
    .eq('name', name)
    .eq('phone', phone)
  const candidateIds = (candidates ?? []).map(c => c.id as string)
  let unlinked: { id: string }[] = []
  if (candidateIds.length > 0) {
    const { data: links } = await admin
      .from('student_auth_links')
      .select('student_id')
      .in('student_id', candidateIds)
    const linkedIds = new Set((links ?? []).map(l => l.student_id as string))
    unlinked = candidateIds.filter(id => !linkedIds.has(id)).map(id => ({ id }))
  }
  if (unlinked.length === 1) {
    const { error: relinkError } = await admin.from('student_auth_links').insert({
      student_id: unlinked[0].id,
      auth_uid: user.id,
      provider: (user.user_metadata?.provider as string) ?? 'line',
    })
    if (relinkError) {
      console.error('[register] relink error:', JSON.stringify(relinkError))
      return { formError: '登録できませんでした。もう一度「登録する」を押してください。', values }
    }
    if (lineUserId) await admin.from('students').update({ line_user_id: lineUserId }).eq('id', unlinked[0].id)
    linkToBentoRosterAfterResponse(unlinked[0].id)
    redirect('/')
  }

  // 在籍中のほかの寮生と同じ携帯番号は登録させない（在籍に戻された本人のつなぎ直しは上で済んでいる）
  const { data: samePhone } = await admin.from('students').select('id').eq('is_enrolled', true).eq('phone', phone).limit(1)
  if (samePhone && samePhone.length > 0) {
    return { errors: { phone: DUPLICATE_PHONE_MESSAGE }, values }
  }

  const { data: student, error } = await admin
    .from('students')
    .insert({
      name,
      furigana,
      phone,
      dormitory,
      enrollment_year: enrollmentYear ?? null,
      club,
    })
    .select()
    .single()

  if (error || !student) {
    console.error('[register] students insert error:', JSON.stringify(error))
    return { formError: '登録できませんでした。もう一度「登録する」を押してください。', values }
  }

  const { error: linkError } = await admin.from('student_auth_links').insert({
    student_id: student.id,
    auth_uid: user.id,
    provider: (user.user_metadata?.provider as string) ?? 'line',
  })

  if (linkError) {
    console.error('[register] student_auth_links insert error:', JSON.stringify(linkError))
    await admin.from('students').delete().eq('id', student.id)
    return { formError: '登録できませんでした。もう一度「登録する」を押してください。', values }
  }

  // LINEユーザーIDは別に書く（列がまだない環境でも登録自体は失敗させない）
  if (lineUserId) {
    const { error: lineError } = await admin.from('students').update({ line_user_id: lineUserId }).eq('id', student.id)
    if (lineError) console.error('[register] line_user_id update error:', JSON.stringify(lineError))
  }

  linkToBentoRosterAfterResponse(student.id)
  redirect('/')
}
