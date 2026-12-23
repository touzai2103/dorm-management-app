// 当直のデータの読み書き（サーバー専用。サービスロールのクライアントを渡す）

import type { SupabaseClient } from '@supabase/supabase-js'
import { DUTY_TEACHER_CLUB, type DutyDorm } from './constants'
import { firstDate, lastDate } from './dates'

export type DutyRecord = {
  id: string
  duty_date: string
  dorm: DutyDorm
  teacher_student_id: string
  teacher_name: string
  fee_yen: number
}

export type DutyMonthInfo = {
  month: string
  note: string
  closed_at: string | null
  closed_by_name: string | null
}

export type DutyTeacher = { id: string; name: string }

const RECORD_COLUMNS = 'id, duty_date, dorm, teacher_student_id, teacher_name, fee_yen'

// 当直のボタンを出してよい先生か（部活が「教師」・在籍中・「当直あり」）。
// 列やテーブルがまだない環境（SQL未実行）ではエラーになるので、出さない扱いにする
export async function fetchDutyTeacher(admin: SupabaseClient, studentId: string): Promise<DutyTeacher | null> {
  const { data, error } = await admin
    .from('students')
    .select('id, name, club, is_enrolled, duty_enabled')
    .eq('id', studentId)
    .maybeSingle()
  if (error || !data) return null
  if (data.club !== DUTY_TEACHER_CLUB || data.is_enrolled === false || data.duty_enabled !== true) return null
  return { id: data.id, name: data.name }
}

// 管理画面で出す「当直をする先生」あり／なし。読み込めなかったとき（SQL未実行など）は null
export async function fetchDutyEnabled(admin: SupabaseClient, studentId: string): Promise<boolean | null> {
  const { data, error } = await admin.from('students').select('duty_enabled').eq('id', studentId).maybeSingle()
  if (error || !data) return null
  return data.duty_enabled === true
}

export type DutyLog = {
  id: string
  duty_date: string
  teacher_name: string
  action: 'add' | 'move' | 'delete'
  dorm: DutyDorm
  prev_dorm: DutyDorm | null
  changed_by_name: string
  changed_by_role: 'teacher' | 'admin'
  changed_at: string
}

// その月の当直についての変更履歴（新しい順）。読み込めなかったときは null
export async function fetchMonthLogs(admin: SupabaseClient, month: string): Promise<DutyLog[] | null> {
  const { data, error } = await admin
    .from('duty_change_logs')
    .select('id, duty_date, teacher_name, action, dorm, prev_dorm, changed_by_name, changed_by_role, changed_at')
    .gte('duty_date', firstDate(month))
    .lte('duty_date', lastDate(month))
    .order('changed_at', { ascending: false })
  if (error) return null
  return data as DutyLog[]
}

export async function fetchRecordsBetween(admin: SupabaseClient, from: string, to: string): Promise<DutyRecord[] | null> {
  const { data, error } = await admin
    .from('duty_records')
    .select(RECORD_COLUMNS)
    .gte('duty_date', from)
    .lte('duty_date', to)
    .order('duty_date', { ascending: true })
  if (error) return null
  return data as DutyRecord[]
}

export async function fetchMonthRecords(admin: SupabaseClient, month: string): Promise<DutyRecord[] | null> {
  return fetchRecordsBetween(admin, firstDate(month), lastDate(month))
}

export async function fetchMonthInfo(admin: SupabaseClient, month: string): Promise<DutyMonthInfo> {
  const { data } = await admin
    .from('duty_months')
    .select('month, note, closed_at, closed_by_name')
    .eq('month', month)
    .maybeSingle()
  return (data as DutyMonthInfo | null) ?? { month, note: '', closed_at: null, closed_by_name: null }
}

export async function fetchClosedMonths(admin: SupabaseClient, months: string[]): Promise<Set<string>> {
  if (months.length === 0) return new Set()
  const { data } = await admin
    .from('duty_months')
    .select('month')
    .in('month', months)
    .not('closed_at', 'is', null)
  return new Set((data ?? []).map(r => r.month as string))
}

export type DutyFeeRate = { effective_from: string; fee_yen: number }

export async function fetchFeeRates(admin: SupabaseClient): Promise<DutyFeeRate[]> {
  const { data } = await admin
    .from('duty_fee_rates')
    .select('effective_from, fee_yen')
    .order('effective_from', { ascending: false })
  return (data ?? []) as DutyFeeRate[]
}

// その日の当直に使う謝礼の額（その日以前に始まった額のうち、いちばん新しいもの）
export async function fetchFeeFor(admin: SupabaseClient, date: string): Promise<number | null> {
  const { data, error } = await admin
    .from('duty_fee_rates')
    .select('fee_yen')
    .lte('effective_from', date)
    .order('effective_from', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error || !data) return null
  return data.fee_yen as number
}

export async function fetchSchoolName(admin: SupabaseClient): Promise<string> {
  const { data } = await admin.from('duty_settings').select('school_name').eq('id', 1).maybeSingle()
  return (data?.school_name as string | undefined) ?? ''
}

// 一意の決まり（同じ日・同じ寮／同じ日・同じ先生）に引っかかったときの理由を、画面に出す文にする
export async function describeConflict(
  admin: SupabaseClient,
  date: string,
  dorm: DutyDorm,
  teacherId: string,
  dormName: (code: string) => string,
  dateLabel: string,
): Promise<string> {
  const { data } = await admin
    .from('duty_records')
    .select('dorm, teacher_student_id, teacher_name')
    .eq('duty_date', date)
  const rows = data ?? []
  const sameDorm = rows.find(r => r.dorm === dorm)
  if (sameDorm && sameDorm.teacher_student_id !== teacherId) {
    return `${dateLabel}の${dormName(dorm)}は、先に${teacherLabel(sameDorm.teacher_name)}が記録しました。`
  }
  const sameTeacher = rows.find(r => r.teacher_student_id === teacherId)
  if (sameTeacher) {
    return `${dateLabel}は、すでに${dormName(sameTeacher.dorm)}で記録されています。1人が同じ夜に2つの寮で当直することはできません。`
  }
  return 'ほかの記録と重なったため、記録できませんでした。画面を開き直してください。'
}

// 名前に「先生」を付けて出す（名簿の名前に付いていなければ）
export function teacherLabel(name: string): string {
  return name.endsWith('先生') ? name : `${name}先生`
}

// 使い始めた日（いちばん古い記録の日）。記録がまだなければ null。
// これより前の日は「未記録」として目立たせない（使い始めの月に未記録が大量に出ないように）
export async function fetchFirstDutyDate(admin: SupabaseClient): Promise<string | null> {
  const { data } = await admin
    .from('duty_records')
    .select('duty_date')
    .order('duty_date', { ascending: true })
    .limit(1)
    .maybeSingle()
  return (data?.duty_date as string | undefined) ?? null
}
