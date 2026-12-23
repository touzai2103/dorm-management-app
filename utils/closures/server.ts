// 閉寮と、寮生の住む建物の読み込み（サーバー専用。サービスロールのクライアントを渡す）

import type { SupabaseClient } from '@supabase/supabase-js'
import { DUTY_TEACHER_CLUB } from '@/utils/duty/constants'
import { residenceOf, type Closure, type Residence } from './rules'

const COLUMNS = 'id, name, dorms, close_date, close_breakfast, open_date, open_breakfast'

export type ClosureRow = Closure & {
  created_by_name: string
  created_at: string
  updated_by_name: string | null
  updated_at: string
  cancelled_by_name: string | null
  cancelled_at: string | null
}

// 指定した日にかかる閉寮（取り消したものは除く）。
// 表がまだない・読めないときは「閉寮なし」として、食事・当直・弁当をこれまでどおり動かす
export async function fetchClosures(admin: SupabaseClient, from: string, to: string): Promise<Closure[]> {
  const { data, error } = await admin
    .from('dorm_closures')
    .select(COLUMNS)
    .is('cancelled_at', null)
    .gte('open_date', from)
    .lte('close_date', to)
    .order('close_date', { ascending: true })
  if (error) {
    if (!isMissing(error)) console.error('[closures] read error:', JSON.stringify(error))
    return []
  }
  return data as Closure[]
}

// 閉寮の画面用（終わったもの・取り消したものも含む）。読めないときは null にして、画面で知らせる
export async function fetchAllClosures(admin: SupabaseClient): Promise<ClosureRow[] | null> {
  const { data, error } = await admin
    .from('dorm_closures')
    .select(`${COLUMNS}, created_by_name, created_at, updated_by_name, updated_at, cancelled_by_name, cancelled_at`)
    .order('close_date', { ascending: false })
    .limit(100)
  if (error) {
    console.error('[closures] list error:', JSON.stringify(error))
    return null
  }
  return data as ClosureRow[]
}

// 在籍中の男子寮生の建物（学生のID → 'um'・'nihongi'）。先生は部屋を登録しないので除く。列がまだないときは空（全員「不明」の扱い）
export async function fetchBuildings(admin: SupabaseClient): Promise<Map<string, string>> {
  const { data, error } = await admin
    .from('students')
    .select('id, building, club')
    .eq('is_enrolled', true)
    .not('building', 'is', null)
  if (error) {
    if (!isMissing(error)) console.error('[closures] building read error:', JSON.stringify(error))
    return new Map()
  }
  return new Map((data ?? []).filter(s => s.club !== DUTY_TEACHER_CLUB).map(s => [s.id as string, s.building as string]))
}

export type RoomInfo = { building: string | null; room_number: string | null; room_synced_at: string | null }

// 1人分の部屋。列がまだないときは null
export async function fetchRoomInfo(admin: SupabaseClient, studentId: string): Promise<RoomInfo | null> {
  const { data, error } = await admin
    .from('students')
    .select('building, room_number, room_synced_at')
    .eq('id', studentId)
    .maybeSingle()
  if (error || !data) {
    if (error && !isMissing(error)) console.error('[closures] room read error:', JSON.stringify(error))
    return null
  }
  return data as RoomInfo
}

export async function fetchResidence(admin: SupabaseClient, studentId: string): Promise<Residence> {
  const [{ data }, room] = await Promise.all([
    admin.from('students').select('dormitory, club').eq('id', studentId).maybeSingle(),
    fetchRoomInfo(admin, studentId),
  ])
  return residenceOf(data?.dormitory, room?.building, data?.club)
}

// 表や列がまだない（supabase/dorm_closures_schema.sql を実行していない）ときのエラー
export function isMissing(error: { code?: string }): boolean {
  return ['42P01', '42703', 'PGRST204', 'PGRST205'].includes(error.code ?? '')
}
