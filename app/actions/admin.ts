'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { currentAdmin } from '@/utils/currentAdmin'
import { eraseLogDetails, logAdminAction } from '@/utils/adminLog/server'
import { diff } from '@/utils/adminLog/types'
import { dormLabel } from '@/utils/duty/constants'
import { lineUserIdOf } from '@/utils/studentLineLink'
import { fetchClosures, fetchResidence, fetchRoomInfo } from '@/utils/closures/server'
import { isMealClosed } from '@/utils/closures/rules'
import {
  DUPLICATE_PHONE_MESSAGE,
  normalizeFurigana,
  normalizeName,
  normalizePhone,
  validateFurigana,
  validateName,
  validatePhone,
} from '@/utils/studentFields'

export type UpdateStudentState = {
  success?: boolean
  // 欄に関係しない失敗（権限・保存の失敗など）。フォームの上に出す
  formError?: string
  // 保存した（整えた）氏名・ふりがな・携帯番号。画面の入力欄をこの値にそろえる
  saved?: { name: string; furigana: string; phone: string }
  errors?: {
    name?: string
    furigana?: string
    phone?: string
    dormitory?: string
    enrollment_year?: string
    club?: string
    building?: string
    room_number?: string
  }
} | null

export type AdminActionState = { error?: string } | null

export type UpdateStaffState = {
  success?: boolean
  // 保存した値（全角を半角に直したものなど）。入力欄をこれにそろえる
  saved?: { name: string; furigana: string; phone: string }
  // 欄に関係しない失敗（権限・保存の失敗など）。フォームの上に出す
  formError?: string
  errors?: {
    name?: string
    furigana?: string
    phone?: string
  }
} | null

function roleLabel(role: string): string {
  return role === 'viewer' ? '閲覧者' : '管理者'
}

export async function updateStudent(
  _prev: UpdateStudentState,
  formData: FormData
): Promise<UpdateStudentState> {
  const ctx = await currentAdmin()
  if (!ctx) return { formError: '権限がありません。管理者のアカウントでログインし直してください。' }

  const studentId = formData.get('student_id') as string
  const name = normalizeName(formData.get('name') as string)
  const furigana = normalizeFurigana(formData.get('furigana') as string)
  const phone = normalizePhone(formData.get('phone') as string)
  const dormitory = (formData.get('dormitory') as string)?.trim()
  const enrollmentYearStr = (formData.get('enrollment_year') as string)?.trim()
  const club = (formData.get('club') as string)?.trim()
  const roomNumber = (formData.get('room_number') as string)?.trim() || null
  const buildingInput = (formData.get('building') as string)?.trim() || null

  const errors: NonNullable<UpdateStudentState>['errors'] = {}
  const currentYear = new Date().getFullYear()
  const { admin } = ctx

  // 氏名・ふりがな・携帯番号の決まり（新規登録と同じ）は、書き換えた欄にだけかける。
  // 決まりができる前のデータ（スペースのない氏名、10桁の番号など）のままでも、ほかの欄（部屋番号など）は直せるようにする
  const { data: current } = await admin.from('students').select('name, furigana, phone, dormitory, enrollment_year, club, room_number').eq('id', studentId).maybeSingle()
  if (!current) return { formError: '寮生が見つかりません。ページを開き直してください。' }

  if (name !== normalizeName(current.name)) {
    const e = validateName(name)
    if (e) errors.name = e
  } else if (!name) {
    errors.name = '氏名を入力してください'
  }
  if (furigana !== normalizeFurigana(current.furigana)) {
    const e = validateFurigana(furigana)
    if (e) errors.furigana = e
  } else if (!furigana) {
    errors.furigana = 'ふりがなを入力してください'
  }
  if (phone !== normalizePhone(current.phone)) {
    const e = validatePhone(phone)
    if (e) {
      errors.phone = e
    } else {
      const { data: samePhone } = await admin
        .from('students').select('id').eq('is_enrolled', true).eq('phone', phone).neq('id', studentId).limit(1)
      if (samePhone && samePhone.length > 0) errors.phone = DUPLICATE_PHONE_MESSAGE
    }
  } else if (!phone) {
    errors.phone = '携帯番号を入力してください'
  }

  if (!dormitory) {
    errors.dormitory = '所属寮を選択してください'
  } else if (dormitory !== '男子寮' && dormitory !== '女子寮') {
    errors.dormitory = '正しい所属寮を選択してください'
  }

  const VALID_CLUBS = ['無所属', '野球部', '男子バレー部', '女子バレー部', '男子バスケ部', '女子バスケ部', '弓道部', '剣道部', '教師']
  if (!club || !VALID_CLUBS.includes(club)) {
    errors.club = '部活を選択してください'
  }

  const isTeacher = club === '教師'
  const enrollmentYear = isTeacher ? null : parseInt(enrollmentYearStr, 10)
  if (!isTeacher) {
    if (!enrollmentYearStr) {
      errors.enrollment_year = '入学年度を選択してください'
    } else if (isNaN(enrollmentYear as number) || (enrollmentYear as number) < 2000 || (enrollmentYear as number) > currentYear + 1) {
      errors.enrollment_year = '正しい入学年度を選択してください'
    }
  }

  // 部屋。先生には部屋の欄がないので触らない（部活を間違えて「教師」にしても、戻せば元の部屋が残っているように、消しもしない）。
  // 弁当注文アプリの名簿から取り込んだ人の分は、ここでは変えない（所属寮を変えたときは、取り込みをやり直させる）。
  // room が null なのは、建物の列がまだない環境（SQL未実行）。そのときは部屋番号だけを、これまでどおり保存する
  const room = await fetchRoomInfo(admin, studentId)
  const dormChanged = current.dormitory !== dormitory
  const roomUpdate: { building?: string | null; room_number?: string | null; room_synced_at?: null } = {}
  if (!isTeacher && (!room?.room_synced_at || dormChanged)) {
    // 部屋番号は必須。まだ入っていない人は、ほかの欄だけでも保存できるようにし、一度入れたものは空にさせない
    if (!roomNumber && current.room_number) errors.room_number = '部屋番号を入力してください'
    roomUpdate.room_number = roomNumber
    if (room) {
      const building = dormitory === '男子寮' ? buildingInput : null
      if (building !== null && building !== 'um' && building !== 'nihongi') errors.building = '建物を選び直してください'
      roomUpdate.building = building
      if (room.room_synced_at) roomUpdate.room_synced_at = null
    }
  }

  if (Object.keys(errors).length > 0) return { errors }

  const { error } = await admin
    .from('students')
    .update({
      name,
      furigana,
      phone,
      dormitory,
      enrollment_year: enrollmentYear ?? null,
      club,
      ...roomUpdate,
    })
    .eq('id', studentId)

  if (error) {
    console.error('[admin] updateStudent error:', JSON.stringify(error))
    return { formError: '保存できませんでした。時間をおいて、もう一度入力してください。' }
  }

  const buildingName = (code: string | null | undefined) => (code ? dormLabel(code) : null)
  await logAdminAction(admin, ctx, {
    action: 'student_edit',
    targetType: 'student',
    targetId: studentId,
    targetName: name,
    changes: diff([
      { label: '氏名', before: current.name, after: name },
      { label: 'ふりがな', before: current.furigana, after: furigana },
      { label: '携帯番号', before: current.phone, after: phone, secret: true },
      { label: '所属寮', before: current.dormitory, after: dormitory },
      { label: '部活', before: current.club, after: club },
      { label: '入学年度', before: current.enrollment_year, after: enrollmentYear },
      ...('room_number' in roomUpdate ? [{ label: '部屋番号', before: current.room_number, after: roomUpdate.room_number }] : []),
      ...('building' in roomUpdate ? [{ label: '建物', before: buildingName(room?.building), after: buildingName(roomUpdate.building) }] : []),
    ]),
  })

  revalidatePath('/admin')
  return { success: true, saved: { name, furigana, phone } }
}

export async function deleteStudent(studentId: string): Promise<void> {
  const ctx = await currentAdmin()
  if (!ctx) return

  const { admin } = ctx

  const { data: link } = await admin
    .from('student_auth_links')
    .select('auth_uid')
    .eq('student_id', studentId)
    .single()

  await admin.from('student_auth_links').delete().eq('student_id', studentId)
  const { data: deleted } = await admin.from('students').update({ is_enrolled: false }).eq('id', studentId).select('name')
  if (deleted?.length) {
    await logAdminAction(admin, ctx, { action: 'student_delete', targetType: 'student', targetId: studentId, targetName: deleted[0].name })
  }

  if (link?.auth_uid) {
    // ログイン用アカウントを消す前に、LINEユーザーIDを寮生のデータに残す
    // （同じLINEアカウントでの登録し直しを止め、「在籍に戻す」のあとは再ログインだけでつなぎ直すため）
    const { data: authUser } = await admin.auth.admin.getUserById(link.auth_uid)
    const lineUserId = lineUserIdOf(authUser?.user)
    if (lineUserId) {
      const { error: lineError } = await admin.from('students').update({ line_user_id: lineUserId }).eq('id', studentId)
      if (lineError) console.error('[deleteStudent] line_user_id update error:', JSON.stringify(lineError))
    }
    await admin.auth.admin.deleteUser(link.auth_uid)
  }

  revalidatePath('/admin')
  redirect('/admin')
}

function normalizeKana(s: string): string {
  return s.replace(/[\s\u3000]/g, '')
}

// 削除済みの生徒をDBから完全に削除する（元に戻せない）。
// 誤操作防止のため、削除済み（is_enrolled=false）の生徒のみ、ふりがなの一致を確認してから実行する。
export async function purgeStudent(
  studentId: string,
  furiganaInput: string
): Promise<AdminActionState> {
  const ctx = await currentAdmin()
  if (!ctx) return { error: '権限がありません' }

  const { admin } = ctx
  const { data: student } = await admin
    .from('students')
    .select('id, name, furigana, is_enrolled')
    .eq('id', studentId)
    .maybeSingle()

  if (!student) return { error: '生徒が見つかりません' }
  if (student.is_enrolled !== false) {
    return { error: '在籍中の生徒は完全に削除できません。先に「このユーザーを削除する」を行ってください。' }
  }
  if (normalizeKana(furiganaInput) !== normalizeKana(student.furigana ?? '')) {
    return { error: 'ふりがなが一致しません' }
  }

  const { data: link } = await admin
    .from('student_auth_links')
    .select('auth_uid')
    .eq('student_id', studentId)
    .maybeSingle()

  // 消してはいけない記録（お金に関わる記録）がある人は、何も消さないうちに止める。
  // 以前は食事の履歴を消してから生徒本体の削除で失敗し、途中まで消えていた
  const blockers: { table: string; reason: string }[] = [
    { table: 'bento_orders', reason: '弁当の注文の記録' },
    { table: 'bento_sync_queue', reason: '弁当注文アプリへの送信待ち' },
    { table: 'duty_records', reason: '当直の記録' },
  ]
  for (const { table, reason } of blockers) {
    const { count, error } = await admin
      .from(table)
      .select('*', { count: 'exact', head: true })
      .eq(table === 'duty_records' ? 'teacher_student_id' : 'student_id', studentId)
    // 表がまだない環境（本番でSQLを実行する前など）は、記録がないものとして進める
    if (error && !isMissingTable(error)) {
      console.error(`[purgeStudent] ${table} check error:`, JSON.stringify(error))
      return { error: '削除に失敗しました。もう一度お試しください。' }
    }
    if ((count ?? 0) > 0) {
      return {
        error: `${reason}があるため、完全には削除できません。記録は集計や支払いに使うため残します。「削除」した状態のままなら、一覧や画面には出ません。`,
      }
    }
  }

  // 関連データを先に削除してから生徒本体を削除する
  // （当直の変更履歴は、当直の記録がない人だけここまで来るので、一緒に消してよい）
  const related = [
    { table: 'meal_change_logs', column: 'student_id' },
    { table: 'meal_declarations', column: 'student_id' },
    { table: 'bento_enabled_students', column: 'student_id' },
    { table: 'duty_change_logs', column: 'teacher_student_id' },
    { table: 'student_auth_links', column: 'student_id' },
  ]
  for (const { table, column } of related) {
    const { error } = await admin.from(table).delete().eq(column, studentId)
    if (error && !isMissingTable(error)) {
      console.error(`[purgeStudent] ${table} delete error:`, JSON.stringify(error))
      return { error: '削除に失敗しました。もう一度お試しください。' }
    }
  }

  const { error: studentError } = await admin.from('students').delete().eq('id', studentId)
  if (studentError) {
    console.error('[purgeStudent] students delete error:', JSON.stringify(studentError))
    return { error: '削除に失敗しました。もう一度お試しください。' }
  }

  await eraseLogDetails(admin, studentId)
  await logAdminAction(admin, ctx, { action: 'student_purge', targetType: 'student', targetId: studentId, targetName: student.name })

  if (link?.auth_uid) {
    await admin.auth.admin.deleteUser(link.auth_uid)
  }

  revalidatePath('/admin')
  redirect('/admin/settings')
}

export async function restoreStudent(studentId: string): Promise<AdminActionState> {
  const ctx = await currentAdmin()
  if (!ctx) return { error: '権限がありません' }

  const { admin } = ctx
  const { data: restored, error } = await admin
    .from('students')
    .update({ is_enrolled: true })
    .eq('id', studentId)
    .eq('is_enrolled', false)
    .select('name')

  if (error) {
    console.error('[restoreStudent] update error:', JSON.stringify(error))
    return { error: '在籍に戻せませんでした。もう一度お試しください。' }
  }
  if (restored.length > 0) {
    await logAdminAction(admin, ctx, { action: 'student_restore', targetType: 'student', targetId: studentId, targetName: restored[0].name })
  }

  revalidatePath('/admin')
  revalidatePath(`/admin/students/${studentId}`)
  return null
}

export async function updateStaff(
  _prev: UpdateStaffState,
  formData: FormData
): Promise<UpdateStaffState> {
  const ctx = await currentAdmin()
  if (!ctx) return { formError: '権限がありません。管理者のアカウントでログインし直してください。' }

  const authUid = formData.get('auth_uid') as string
  const name = normalizeName(formData.get('name') as string)
  const furigana = normalizeFurigana(formData.get('furigana') as string)
  const phone = normalizePhone(formData.get('phone') as string)

  const errors: NonNullable<UpdateStaffState>['errors'] = {}
  const { admin } = ctx

  // 決まりは寮生と同じ。書き換えた欄にだけかけ、決まりができる前のデータのままでも、ほかの欄は直せるようにする
  const { data: current } = await admin.from('admins').select('name, furigana, phone').eq('auth_uid', authUid).maybeSingle()
  if (!current) return { formError: 'スタッフが見つかりません。ページを開き直してください。' }

  const nameError = !name || name !== normalizeName(current.name) ? validateName(name) : undefined
  const furiganaError = !furigana || furigana !== normalizeFurigana(current.furigana) ? validateFurigana(furigana) : undefined
  const phoneError = !phone || phone !== normalizePhone(current.phone) ? validatePhone(phone) : undefined
  if (nameError) errors.name = nameError
  if (furiganaError) errors.furigana = furiganaError
  if (phoneError) errors.phone = phoneError

  if (Object.keys(errors).length > 0) return { errors }

  const { error } = await admin
    .from('admins')
    .update({ name, furigana, phone })
    .eq('auth_uid', authUid)

  if (error) {
    console.error('[admin] updateStaff error:', JSON.stringify(error))
    return { formError: '保存できませんでした。時間をおいて、もう一度入力してください。' }
  }
  await logAdminAction(admin, ctx, {
    action: 'staff_edit',
    targetType: 'staff',
    targetId: authUid,
    targetName: name,
    changes: diff([
      { label: '氏名', before: current.name, after: name },
      { label: 'ふりがな', before: current.furigana, after: furigana },
      { label: '携帯番号', before: current.phone, after: phone, secret: true },
    ]),
  })

  revalidatePath('/admin')
  return { success: true, saved: { name, furigana, phone } }
}

export async function approvePendingAdmin(
  authUid: string,
  role: 'admin' | 'viewer'
): Promise<AdminActionState> {
  const ctx = await currentAdmin()
  if (!ctx) return { error: '権限がありません' }

  const { admin } = ctx
  const { data: pending } = await admin
    .from('pending_admins')
    .select('name, furigana, phone')
    .eq('auth_uid', authUid)
    .single()

  if (!pending) return { error: '申請が見つかりません' }

  const { error } = await admin.from('admins').insert({
    auth_uid: authUid,
    role,
    name: pending.name,
    furigana: pending.furigana,
    phone: pending.phone,
  })

  if (error) {
    console.error('[admin] approvePendingAdmin error:', JSON.stringify(error))
    return { error: '承認に失敗しました' }
  }
  await logAdminAction(admin, ctx, {
    action: 'staff_approve',
    targetType: 'staff',
    targetId: authUid,
    targetName: pending.name,
    changes: [{ label: '権限', before: 'なし', after: roleLabel(role) }],
  })

  const { error: deleteError } = await admin.from('pending_admins').delete().eq('auth_uid', authUid)
  if (deleteError) {
    console.error('[admin] approvePendingAdmin: pending_admins delete failed', JSON.stringify(deleteError))
  }
  revalidatePath('/admin')
  return null
}

export async function denyPendingAdmin(authUid: string): Promise<AdminActionState> {
  const ctx = await currentAdmin()
  if (!ctx) return { error: '権限がありません' }

  const { admin } = ctx
  const { data: denied } = await admin.from('pending_admins').delete().eq('auth_uid', authUid).select('name')
  if (denied?.length) {
    await logAdminAction(admin, ctx, { action: 'staff_deny', targetType: 'staff', targetId: authUid, targetName: denied[0].name })
  }
  await admin.auth.admin.deleteUser(authUid)
  revalidatePath('/admin')
  return null
}

export async function removeAdmin(authUid: string): Promise<AdminActionState> {
  const ctx = await currentAdmin()
  if (!ctx) return { error: '権限がありません' }

  const envAdminUids = (process.env.ADMIN_AUTH_UIDS ?? '')
    .split(',').map(s => s.trim()).filter(Boolean)
  if (envAdminUids.includes(authUid)) {
    return { error: '環境変数で設定された管理者はUIから変更できません' }
  }

  const { admin } = ctx
  const { data: removed } = await admin.from('admins').delete().eq('auth_uid', authUid).select('name')
  if (removed?.length) {
    await logAdminAction(admin, ctx, { action: 'staff_remove', targetType: 'staff', targetId: authUid, targetName: removed[0].name })
  }
  await admin.auth.admin.deleteUser(authUid)
  revalidatePath('/admin')
  redirect('/admin/settings')
}

export async function updateAdminRole(
  authUid: string,
  role: 'admin' | 'viewer'
): Promise<AdminActionState> {
  const ctx = await currentAdmin()
  if (!ctx) return { error: '権限がありません' }

  const envAdminUids = (process.env.ADMIN_AUTH_UIDS ?? '')
    .split(',').map(s => s.trim()).filter(Boolean)
  if (envAdminUids.includes(authUid)) {
    return { error: '環境変数で設定された管理者はUIから変更できません' }
  }

  const { admin } = ctx
  const { data: before } = await admin.from('admins').select('name, role').eq('auth_uid', authUid).maybeSingle()
  const { error } = await admin
    .from('admins')
    .update({ role })
    .eq('auth_uid', authUid)

  if (error) {
    console.error('[admin] updateAdminRole error:', JSON.stringify(error))
    return { error: '権限の変更に失敗しました' }
  }
  if (before && before.role !== role) {
    await logAdminAction(admin, ctx, {
      action: 'staff_role',
      targetType: 'staff',
      targetId: authUid,
      targetName: before.name,
      changes: [{ label: '権限', before: roleLabel(before.role), after: roleLabel(role) }],
    })
  }

  revalidatePath('/admin')
  return null
}

export async function adminUpsertMealDeclaration(
  studentId: string,
  date: string,
  breakfast: boolean,
  dinner: boolean
): Promise<{ ok: boolean; closed?: boolean }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false }

  const { isAdmin } = await import('@/utils/isAdmin')
  if (!(await isAdmin(user.id))) return { ok: false }

  const admin = createAdminClient()

  const envAdminUids = (process.env.ADMIN_AUTH_UIDS ?? '').split(',').map(s => s.trim()).filter(Boolean)
  let adminName: string
  if (envAdminUids.includes(user.id)) {
    adminName = 'スーパー管理者'
  } else {
    const { data } = await admin.from('admins').select('name').eq('auth_uid', user.id).maybeSingle()
    adminName = data?.name ?? '管理者'
  }

  // 変更前の状態を取得
  const { data: current } = await admin
    .from('meal_declarations')
    .select('breakfast, dinner')
    .eq('student_id', studentId)
    .eq('date', date)
    .maybeSingle()

  const currentBreakfast = current?.breakfast ?? false
  const currentDinner = current?.dinner ?? false

  // 閉寮で止まっている食事は変えない（申告は残し、閉寮を取り消したら元に戻るようにする）
  const [closures, residence] = await Promise.all([fetchClosures(admin, date, date), fetchResidence(admin, studentId)])
  if (
    (breakfast !== currentBreakfast && isMealClosed(closures, residence, date, 'breakfast')) ||
    (dinner !== currentDinner && isMealClosed(closures, residence, date, 'dinner'))
  ) return { ok: false, closed: true }

  const { error } = await admin.from('meal_declarations').upsert(
    { student_id: studentId, date, breakfast, dinner, updated_at: new Date().toISOString() },
    { onConflict: 'student_id,date' }
  )

  if (error) {
    console.error('[admin] adminUpsertMealDeclaration error:', JSON.stringify(error))
    return { ok: false }
  }

  // 食事ごとにログを管理
  const meals = [
    { meal: 'breakfast', currentValue: currentBreakfast, newValue: breakfast },
    { meal: 'dinner',    currentValue: currentDinner,    newValue: dinner    },
  ] as const

  for (const { meal, currentValue, newValue } of meals) {
    if (newValue === currentValue) continue  // この食事は変更なし

    const { data: existingLog } = await admin
      .from('meal_change_logs')
      .select('id, original_value')
      .eq('student_id', studentId)
      .eq('date', date)
      .eq('meal', meal)
      .maybeSingle()

    if (existingLog) {
      if (newValue === existingLog.original_value) {
        // 元の状態に戻した → ログ削除
        await admin.from('meal_change_logs').delete().eq('id', existingLog.id)
      } else {
        // 別の値に変更 → ログ更新
        await admin.from('meal_change_logs')
          .update({ changed_to: newValue, changed_by_name: adminName, changed_at: new Date().toISOString() })
          .eq('id', existingLog.id)
      }
    } else {
      // 初回の管理者変更 → ログ挿入
      await admin.from('meal_change_logs').insert({
        student_id: studentId,
        date,
        meal,
        original_value: currentValue,
        changed_to: newValue,
        changed_by_name: adminName,
        changed_by_auth_uid: user.id,
      })
    }
  }

  revalidatePath('/')
  revalidatePath('/admin')
  revalidatePath(`/admin/students/${studentId}`)
  return { ok: true }
}

// 表がまだない（その機能のSQLを実行していない）ときのエラー
function isMissingTable(error: { code?: string }): boolean {
  return error.code === '42P01' || error.code === 'PGRST205'
}
