'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { currentAdmin } from '@/utils/currentAdmin'
import { DUTY_TEACHER_CLUB, dormLabel, isDutyDorm, type DutyDorm } from '@/utils/duty/constants'
import { addDays, formatMonthDay, isDate, isMonth, jstHour, jstToday, monthOf } from '@/utils/duty/dates'
import { canCloseMonth, canTeacherEdit } from '@/utils/duty/rules'
import { fetchClosures } from '@/utils/closures/server'
import { isNightClosed } from '@/utils/closures/rules'
import { describeConflict, fetchClosedMonths, fetchDutyTeacher, fetchFeeFor } from '@/utils/duty/server'

export type DutyActionResult = { ok: true } | { ok: false; message: string }

const AUTH_MESSAGE = 'ログインの期限が切れたため、保存できませんでした。画面を開き直してください。'
const SAVE_FAILED = '保存できませんでした。電波の良いところで、もう一度押してください。'
const NO_PERMISSION = '権限がありません。管理者のアカウントでログインし直してください。'

function revalidateDuty(studentId?: string) {
  revalidatePath('/')
  revalidatePath('/duty')
  revalidatePath('/admin/duty')
  if (studentId) revalidatePath(`/admin/students/${studentId}`)
}

// ---- 先生が自分で記録する -------------------------------------------------

// ログイン中の先生（当直ありの先生だけ）。開発用の手元のサーバーでは、ホーム画面と同じく DEV_PREVIEW_STUDENT_ID の先生として扱う
async function currentTeacher() {
  const admin = createAdminClient()
  const devStudentId = process.env.NODE_ENV === 'development' ? process.env.DEV_PREVIEW_STUDENT_ID : undefined
  let studentId: string | undefined = devStudentId
  if (!studentId) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return null
    const { data: link } = await admin
      .from('student_auth_links')
      .select('student_id')
      .eq('auth_uid', user.id)
      .maybeSingle()
    studentId = link?.student_id ?? undefined
  }
  if (!studentId) return null
  const teacher = await fetchDutyTeacher(admin, studentId)
  return teacher ? { admin, teacher } : null
}

async function teacherCanEdit(admin: ReturnType<typeof createAdminClient>, date: string, today: string) {
  const closed = await fetchClosedMonths(admin, [monthOf(date)])
  return canTeacherEdit(date, today, closed, jstHour())
}

export async function recordMyDuty(date: string, dorm: string): Promise<DutyActionResult> {
  if (!isDate(date) || !isDutyDorm(dorm)) return { ok: false, message: SAVE_FAILED }
  const ctx = await currentTeacher()
  if (!ctx) return { ok: false, message: AUTH_MESSAGE }
  const { admin, teacher } = ctx

  const today = jstToday()
  if (!(await teacherCanEdit(admin, date, today))) {
    return { ok: false, message: 'この日は記録できる期間を過ぎています。直すときは寮の管理者に伝えてください。' }
  }
  return insertRecord(admin, { date, dorm, teacherId: teacher.id, teacherName: teacher.name, byName: teacher.name, role: 'teacher' })
}

export async function cancelMyDuty(recordId: string): Promise<DutyActionResult> {
  const ctx = await currentTeacher()
  if (!ctx) return { ok: false, message: AUTH_MESSAGE }
  const { admin, teacher } = ctx

  const { data: record } = await admin
    .from('duty_records')
    .select('id, duty_date, dorm, teacher_student_id, teacher_name')
    .eq('id', recordId)
    .maybeSingle()
  // すでに消えている（別の画面で取り消した）ときは、取り消せたことにする
  if (!record) {
    revalidateDuty()
    return { ok: true }
  }
  if (record.teacher_student_id !== teacher.id) return { ok: false, message: 'ほかの先生の記録は取り消せません。' }
  if (!(await teacherCanEdit(admin, record.duty_date, jstToday()))) {
    return { ok: false, message: 'この日は取り消せる期間を過ぎています。直すときは寮の管理者に伝えてください。' }
  }
  return deleteRecord(admin, record, teacher.name, 'teacher')
}

// ---- 共通 ----------------------------------------------------------------

type Admin = ReturnType<typeof createAdminClient>

// 閉寮で当直の要らない夜か（夜の閉寮は翌日の朝食も見て決めるので、1日先まで読む）
async function nightIsClosed(admin: Admin, date: string, dorm: DutyDorm) {
  return isNightClosed(await fetchClosures(admin, date, addDays(date, 1)), dorm, date)
}

function closedNightMessage(date: string, dorm: string) {
  return `${formatMonthDay(date)}の${dormLabel(dorm)}は閉寮のため、当直を記録できません。`
}

async function insertRecord(
  admin: Admin,
  p: { date: string; dorm: DutyDorm; teacherId: string; teacherName: string; byName: string; role: 'teacher' | 'admin' },
): Promise<DutyActionResult> {
  if (await nightIsClosed(admin, p.date, p.dorm)) return { ok: false, message: closedNightMessage(p.date, p.dorm) }
  const fee = await fetchFeeFor(admin, p.date)
  if (fee === null) return { ok: false, message: SAVE_FAILED }

  const { error } = await admin.from('duty_records').insert({
    duty_date: p.date,
    dorm: p.dorm,
    teacher_student_id: p.teacherId,
    teacher_name: p.teacherName,
    fee_yen: fee,
    created_by_name: p.byName,
  })
  if (error) {
    // 23505＝一意の決まりに反する（同じ日・同じ寮に先に記録があった／同じ日に別の寮で記録済み）
    if (error.code === '23505') {
      return { ok: false, message: await describeConflict(admin, p.date, p.dorm, p.teacherId, dormLabel, formatMonthDay(p.date)) }
    }
    console.error('[duty] insert error:', JSON.stringify(error))
    return { ok: false, message: SAVE_FAILED }
  }
  await admin.from('duty_change_logs').insert({
    duty_date: p.date,
    teacher_student_id: p.teacherId,
    teacher_name: p.teacherName,
    action: 'add',
    dorm: p.dorm,
    changed_by_name: p.byName,
    changed_by_role: p.role,
  })
  revalidateDuty(p.teacherId)
  return { ok: true }
}

async function deleteRecord(
  admin: Admin,
  record: { id: string; duty_date: string; dorm: string; teacher_student_id: string; teacher_name: string },
  byName: string,
  role: 'teacher' | 'admin',
): Promise<DutyActionResult> {
  const { error } = await admin.from('duty_records').delete().eq('id', record.id)
  if (error) {
    console.error('[duty] delete error:', JSON.stringify(error))
    return { ok: false, message: SAVE_FAILED }
  }
  await admin.from('duty_change_logs').insert({
    duty_date: record.duty_date,
    teacher_student_id: record.teacher_student_id,
    teacher_name: record.teacher_name,
    action: 'delete',
    dorm: record.dorm,
    changed_by_name: byName,
    changed_by_role: role,
  })
  revalidateDuty(record.teacher_student_id)
  return { ok: true }
}

// ---- 管理者 --------------------------------------------------------------

export async function adminAddDuty(studentId: string, date: string, dorm: string): Promise<DutyActionResult> {
  const ctx = await currentAdmin()
  if (!ctx) return { ok: false, message: NO_PERMISSION }
  if (!isDate(date)) return { ok: false, message: '日付を選んでください。' }
  if (!isDutyDorm(dorm)) return { ok: false, message: '寮を選んでください。' }
  if (date > jstToday()) return { ok: false, message: '当直の実績なので、明日以降の日付は記録できません。' }

  const { data: student } = await ctx.admin.from('students').select('id, name, club').eq('id', studentId).maybeSingle()
  if (!student || student.club !== DUTY_TEACHER_CLUB) return { ok: false, message: '部活が「教師」の人だけ記録できます。' }
  return insertRecord(ctx.admin, { date, dorm, teacherId: student.id, teacherName: student.name, byName: ctx.name, role: 'admin' })
}

export async function adminMoveDuty(recordId: string, dorm: string): Promise<DutyActionResult> {
  const ctx = await currentAdmin()
  if (!ctx) return { ok: false, message: NO_PERMISSION }
  if (!isDutyDorm(dorm)) return { ok: false, message: '寮を選んでください。' }

  const { data: record } = await ctx.admin
    .from('duty_records')
    .select('id, duty_date, dorm, teacher_student_id, teacher_name')
    .eq('id', recordId)
    .maybeSingle()
  if (!record) return { ok: false, message: 'この記録は見つかりませんでした。画面を開き直してください。' }
  if (record.dorm === dorm) return { ok: true }
  if (await nightIsClosed(ctx.admin, record.duty_date, dorm)) return { ok: false, message: closedNightMessage(record.duty_date, dorm) }

  const { error } = await ctx.admin
    .from('duty_records')
    .update({ dorm, updated_by_name: ctx.name, updated_at: new Date().toISOString() })
    .eq('id', recordId)
  if (error) {
    if (error.code === '23505') {
      return {
        ok: false,
        message: await describeConflict(ctx.admin, record.duty_date, dorm, record.teacher_student_id, dormLabel, formatMonthDay(record.duty_date)),
      }
    }
    console.error('[duty] move error:', JSON.stringify(error))
    return { ok: false, message: SAVE_FAILED }
  }
  await ctx.admin.from('duty_change_logs').insert({
    duty_date: record.duty_date,
    teacher_student_id: record.teacher_student_id,
    teacher_name: record.teacher_name,
    action: 'move',
    dorm,
    prev_dorm: record.dorm,
    changed_by_name: ctx.name,
    changed_by_role: 'admin',
  })
  revalidateDuty(record.teacher_student_id)
  return { ok: true }
}

export async function adminDeleteDuty(recordId: string): Promise<DutyActionResult> {
  const ctx = await currentAdmin()
  if (!ctx) return { ok: false, message: NO_PERMISSION }
  const { data: record } = await ctx.admin
    .from('duty_records')
    .select('id, duty_date, dorm, teacher_student_id, teacher_name')
    .eq('id', recordId)
    .maybeSingle()
  if (!record) {
    revalidateDuty()
    return { ok: true }
  }
  return deleteRecord(ctx.admin, record, ctx.name, 'admin')
}

export async function setDutyEnabled(studentId: string, enabled: boolean): Promise<DutyActionResult> {
  const ctx = await currentAdmin()
  if (!ctx) return { ok: false, message: NO_PERMISSION }
  const { data: student } = await ctx.admin.from('students').select('club').eq('id', studentId).maybeSingle()
  if (!student || student.club !== DUTY_TEACHER_CLUB) return { ok: false, message: '部活が「教師」の人だけ設定できます。' }
  const { error } = await ctx.admin.from('students').update({ duty_enabled: enabled }).eq('id', studentId)
  if (error) {
    console.error('[duty] setDutyEnabled error:', JSON.stringify(error))
    return { ok: false, message: '保存できませんでした。もう一度お試しください。' }
  }
  revalidateDuty(studentId)
  return { ok: true }
}

export async function setDutyMonthClosed(month: string, closed: boolean): Promise<DutyActionResult> {
  const ctx = await currentAdmin()
  if (!ctx) return { ok: false, message: NO_PERMISSION }
  if (!isMonth(month)) return { ok: false, message: '月を選び直してください。' }
  if (closed && !canCloseMonth(month, jstToday())) return { ok: false, message: 'まだ終わっていない月は締められません。' }
  const { error } = await ctx.admin.from('duty_months').upsert(
    {
      month,
      closed_at: closed ? new Date().toISOString() : null,
      closed_by_name: closed ? ctx.name : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'month' },
  )
  if (error) {
    console.error('[duty] close error:', JSON.stringify(error))
    return { ok: false, message: '保存できませんでした。もう一度お試しください。' }
  }
  revalidateDuty()
  return { ok: true }
}

export async function saveDutyNote(month: string, note: string): Promise<DutyActionResult> {
  const ctx = await currentAdmin()
  if (!ctx) return { ok: false, message: NO_PERMISSION }
  if (!isMonth(month)) return { ok: false, message: '月を選び直してください。' }
  const text = note.replace(/\r\n/g, '\n').trim()
  if (text.length > 500) return { ok: false, message: '備考は500文字以内で書いてください。' }
  const { error } = await ctx.admin
    .from('duty_months')
    .upsert({ month, note: text, updated_at: new Date().toISOString() }, { onConflict: 'month' })
  if (error) {
    console.error('[duty] note error:', JSON.stringify(error))
    return { ok: false, message: '保存できませんでした。もう一度お試しください。' }
  }
  revalidatePath('/admin/duty')
  return { ok: true }
}

export async function addDutyFeeRate(effectiveFrom: string, feeYen: number): Promise<DutyActionResult> {
  const ctx = await currentAdmin()
  if (!ctx) return { ok: false, message: NO_PERMISSION }
  if (!isDate(effectiveFrom)) return { ok: false, message: 'いつの当直からかを選んでください。' }
  if (!Number.isInteger(feeYen) || feeYen < 0 || feeYen > 100000) return { ok: false, message: '額は0〜100,000円の整数で入れてください。' }
  // すでに記録した当直の額は変えない（記録ごとに額を保存している）。これから記録する分にだけ使う
  const { error } = await ctx.admin
    .from('duty_fee_rates')
    .upsert({ effective_from: effectiveFrom, fee_yen: feeYen }, { onConflict: 'effective_from' })
  if (error) {
    console.error('[duty] fee error:', JSON.stringify(error))
    return { ok: false, message: '保存できませんでした。もう一度お試しください。' }
  }
  revalidatePath('/admin/duty')
  return { ok: true }
}

export async function saveDutySchoolName(name: string): Promise<DutyActionResult> {
  const ctx = await currentAdmin()
  if (!ctx) return { ok: false, message: NO_PERMISSION }
  const text = name.trim()
  if (text.length > 50) return { ok: false, message: '50文字以内で入れてください。' }
  const { error } = await ctx.admin
    .from('duty_settings')
    .upsert({ id: 1, school_name: text, updated_at: new Date().toISOString() }, { onConflict: 'id' })
  if (error) {
    console.error('[duty] school name error:', JSON.stringify(error))
    return { ok: false, message: '保存できませんでした。もう一度お試しください。' }
  }
  revalidatePath('/admin/duty')
  return { ok: true }
}
