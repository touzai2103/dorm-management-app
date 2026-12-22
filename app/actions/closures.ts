'use server'

import { revalidatePath } from 'next/cache'
import { currentAdmin } from '@/utils/currentAdmin'
import type { createAdminClient } from '@/utils/supabase/admin'
import { isDate, jstToday } from '@/utils/duty/dates'
import type { DutyDorm } from '@/utils/duty/constants'
import { BENTO_EXCLUDED_CLUB } from '@/utils/bento/availability'
import { fetchBuildings, fetchClosures } from '@/utils/closures/server'
import {
  isClosureDorm,
  isMealClosed,
  isNightClosed,
  isValidPeriod,
  isWholeDayClosed,
  residenceOf,
  type Closure,
  type ClosurePeriod,
} from '@/utils/closures/rules'

type Admin = ReturnType<typeof createAdminClient>

export type ClosureInput = ClosurePeriod & { name: string }

export type ClosureImpact = {
  meals: number // 「食べる」と申告済みの食事
  lateMeals: number // そのうち、もう締切を過ぎている食事（取り消しで戻るとき、生徒は変えられない）
  bento: number // 注文済みの弁当（このアプリの分。人×日）
  duties: number // 記録済みの当直
  unknownStudents: number // 建物が分からず、片方だけの閉寮では食事が止まらない生徒
  unknownTeachers: number
}

export type ClosureActionResult = { ok: true } | { ok: false; message: string }
export type ClosurePreviewResult = { ok: true; impact: ClosureImpact } | { ok: false; message: string }

const NO_PERMISSION = '権限がありません。管理者のアカウントでログインし直してください。'
const SAVE_FAILED = '保存できませんでした。時間をおいて、もう一度お試しください。'
const LOAD_FAILED = '影響する申告や注文を調べられませんでした。時間をおいて、もう一度お試しください。'
const MAX_DAYS = 120

function validate(input: ClosureInput): { value: ClosureInput } | { message: string } {
  const name = String(input.name ?? '').trim()
  const dorms = [...new Set(input.dorms ?? [])]
  if (dorms.length === 0 || !dorms.every(isClosureDorm)) return { message: '閉める寮を選んでください。' }
  if (!isDate(input.close_date)) return { message: '閉める日を選んでください。' }
  if (!isDate(input.open_date)) return { message: '開ける日を選んでください。' }
  if (!name) return { message: '名前を入れてください。' }
  if (name.length > 20) return { message: '名前は20文字以内で入れてください。' }
  const value: ClosureInput = {
    name,
    dorms,
    close_date: input.close_date,
    close_breakfast: input.close_breakfast === true,
    open_date: input.open_date,
    open_breakfast: input.open_breakfast === true,
  }
  if (!isValidPeriod(value)) return { message: '止まる食事がありません。閉める日と開ける日を確かめてください。' }
  const days = (Date.parse(value.open_date) - Date.parse(value.close_date)) / 86_400_000
  if (days > MAX_DAYS) return { message: `期間が${MAX_DAYS}日を超えています。年が合っているか確かめてください。` }
  return { value }
}

function revalidateClosures() {
  for (const path of ['/', '/bento', '/duty', '/admin', '/admin/duty', '/admin/settings', '/admin/settings/closures']) revalidatePath(path)
}

// 一度に1000行までしか返らないので、分けて全部読む
async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const SIZE = 1000
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + SIZE - 1)
    if (error) throw new Error(error.message)
    rows.push(...(data ?? []))
    if (!data || data.length < SIZE) return rows
  }
}

// 締切は対象の日の2日前の24時（食事の申告と同じ）
function isPastDeadline(date: string): boolean {
  const [y, m, d] = date.split('-').map(Number)
  return Date.now() > Date.UTC(y, m - 1, d - 2, 15)
}

// この閉寮によって止まるもの（ほかの閉寮ですでに止まっている分は除く）
async function measure(admin: Admin, target: ClosurePeriod, others: Closure[]): Promise<ClosureImpact> {
  const from = target.close_date
  const to = target.open_date
  const all = [...others, target]

  const [{ data: students, error }, buildings, declarations, orders, duties] = await Promise.all([
    admin.from('students').select('id, dormitory, club').eq('is_enrolled', true),
    fetchBuildings(admin),
    readAll<{ student_id: string; date: string; breakfast: boolean | null; dinner: boolean | null }>((a, b) =>
      admin.from('meal_declarations').select('student_id, date, breakfast, dinner')
        .gte('date', from).lte('date', to).or('breakfast.eq.true,dinner.eq.true')
        .order('date').order('student_id').range(a, b)),
    readAll<{ student_id: string; order_date: string }>((a, b) =>
      admin.from('bento_orders').select('student_id, order_date')
        .gte('order_date', from).lte('order_date', to).neq('status', 'cancelled')
        .order('order_date').order('id').range(a, b)),
    readAll<{ duty_date: string; dorm: DutyDorm }>((a, b) =>
      admin.from('duty_records').select('duty_date, dorm').gte('duty_date', from).lte('duty_date', to).order('id').range(a, b)),
  ])
  if (error) throw new Error(error.message)

  const residences = new Map((students ?? []).map(s => [s.id as string, residenceOf(s.dormitory, buildings.get(s.id))]))
  const today = jstToday()
  let meals = 0
  let lateMeals = 0
  for (const d of declarations) {
    const who = residences.get(d.student_id)
    if (!who) continue
    for (const meal of ['breakfast', 'dinner'] as const) {
      if (!d[meal] || !isMealClosed(all, who, d.date, meal) || isMealClosed(others, who, d.date, meal)) continue
      meals++
      if (d.date >= today && isPastDeadline(d.date)) lateMeals++
    }
  }
  const bento = new Set(
    orders
      .filter(o => {
        const who = residences.get(o.student_id)
        return who && isWholeDayClosed(all, who, o.order_date) && !isWholeDayClosed(others, who, o.order_date)
      })
      .map(o => `${o.student_id}:${o.order_date}`),
  ).size

  const closesOneMaleDorm = target.dorms.includes('um') !== target.dorms.includes('nihongi')
  const unknown = closesOneMaleDorm ? (students ?? []).filter(s => residences.get(s.id) === 'male') : []
  const unknownTeachers = unknown.filter(s => s.club === BENTO_EXCLUDED_CLUB).length

  return {
    meals,
    lateMeals,
    bento,
    duties: duties.filter(d => isNightClosed(all, d.dorm, d.duty_date) && !isNightClosed(others, d.dorm, d.duty_date)).length,
    unknownStudents: unknown.length - unknownTeachers,
    unknownTeachers,
  }
}

// 登録・変更の前に、影響するものを数える（id は変更するときの、もとの閉寮）
export async function previewClosure(input: ClosureInput, id: string | null): Promise<ClosurePreviewResult> {
  const ctx = await currentAdmin()
  if (!ctx) return { ok: false, message: NO_PERMISSION }
  const checked = validate(input)
  if ('message' in checked) return { ok: false, message: checked.message }
  try {
    const { value } = checked
    const others = (await fetchClosures(ctx.admin, value.close_date, value.open_date)).filter(c => c.id !== id)
    return { ok: true, impact: await measure(ctx.admin, value, others) }
  } catch (e) {
    console.error('[closures] preview error:', e)
    return { ok: false, message: LOAD_FAILED }
  }
}

// 取り消す前に、元に戻る申告などを数える
export async function previewCancelClosure(id: string): Promise<ClosurePreviewResult> {
  const ctx = await currentAdmin()
  if (!ctx) return { ok: false, message: NO_PERMISSION }
  const { data } = await ctx.admin
    .from('dorm_closures')
    .select('id, name, dorms, close_date, close_breakfast, open_date, open_breakfast')
    .eq('id', id)
    .is('cancelled_at', null)
    .maybeSingle()
  if (!data) return { ok: false, message: 'この閉寮は見つかりませんでした。画面を開き直してください。' }
  try {
    const target = data as Closure
    const others = (await fetchClosures(ctx.admin, target.close_date, target.open_date)).filter(c => c.id !== id)
    return { ok: true, impact: await measure(ctx.admin, target, others) }
  } catch (e) {
    console.error('[closures] cancel preview error:', e)
    return { ok: false, message: LOAD_FAILED }
  }
}

export async function saveClosure(input: ClosureInput, id: string | null): Promise<ClosureActionResult> {
  const ctx = await currentAdmin()
  if (!ctx) return { ok: false, message: NO_PERMISSION }
  const checked = validate(input)
  if ('message' in checked) return { ok: false, message: checked.message }

  if (id) {
    const { data, error } = await ctx.admin
      .from('dorm_closures')
      .update({ ...checked.value, updated_by_name: ctx.name, updated_at: new Date().toISOString() })
      .eq('id', id)
      .is('cancelled_at', null)
      .select('id')
    if (error) {
      console.error('[closures] update error:', JSON.stringify(error))
      return { ok: false, message: SAVE_FAILED }
    }
    if (!data || data.length === 0) return { ok: false, message: 'この閉寮はすでに取り消されています。画面を開き直してください。' }
  } else {
    const { error } = await ctx.admin.from('dorm_closures').insert({ ...checked.value, created_by_name: ctx.name })
    if (error) {
      console.error('[closures] insert error:', JSON.stringify(error))
      return { ok: false, message: SAVE_FAILED }
    }
  }
  revalidateClosures()
  return { ok: true }
}

// 取り消し。行は残し、だれがいつ取り消したかを記録する
export async function cancelClosure(id: string): Promise<ClosureActionResult> {
  const ctx = await currentAdmin()
  if (!ctx) return { ok: false, message: NO_PERMISSION }
  const { error } = await ctx.admin
    .from('dorm_closures')
    .update({ cancelled_by_name: ctx.name, cancelled_at: new Date().toISOString() })
    .eq('id', id)
    .is('cancelled_at', null)
  if (error) {
    console.error('[closures] cancel error:', JSON.stringify(error))
    return { ok: false, message: SAVE_FAILED }
  }
  revalidateClosures()
  return { ok: true }
}
