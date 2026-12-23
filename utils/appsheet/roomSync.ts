// 弁当注文アプリの「部屋」から、寮生の建物と部屋番号を取り込む（一方向。弁当注文アプリには書き込まない）。
//
// 取り込むのは、名簿と照合済みの在籍生徒だけ。読めなかったとき、名簿で部屋が空のとき、
// 所属寮が食い違うときは、前に取り込んだ値をそのまま残す。
// サーバー専用（サービスロールの Supabase クライアントを受け取る）。

import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAppSheetRooms, fetchAppSheetStudents } from './client'

const BUILDINGS: Record<string, { dormitory: string; building: 'um' | 'nihongi' | null }> = {
  女子寮: { dormitory: '女子寮', building: null },
  コーポUM: { dormitory: '男子寮', building: 'um' },
  コーポ二本木: { dormitory: '男子寮', building: 'nihongi' },
}

export type RoomSyncResult = { ok: true; updated: number } | { ok: false }

// studentId を渡すと、その1人だけを取り込む（名簿と照合できた直後など）。失敗しても例外は投げない
export async function syncRooms(admin: SupabaseClient, studentId?: string): Promise<RoomSyncResult> {
  try {
    let query = admin
      .from('students')
      .select('id, dormitory, appsheet_id, building, room_number, room_synced_at')
      .eq('is_enrolled', true)
      .not('appsheet_id', 'is', null)
    if (studentId) query = query.eq('id', studentId)
    const { data: locals, error } = await query
    if (error) throw new Error(error.message)
    if (!locals || locals.length === 0) return { ok: true, updated: 0 }

    const [roster, rooms] = await Promise.all([fetchAppSheetStudents(), fetchAppSheetRooms()])
    const roomIdOf = new Map(roster.map(s => [s.id, s.roomId]))
    const roomById = new Map(rooms.map(r => [r.id, r]))

    let updated = 0
    for (const s of locals) {
      const room = roomById.get(roomIdOf.get(s.appsheet_id) ?? '')
      const place = room && BUILDINGS[room.building.normalize('NFKC').replace(/\s/g, '')]
      if (!room || !place || !room.number || place.dormitory !== s.dormitory) continue
      if (s.room_synced_at && s.building === place.building && s.room_number === room.number) continue

      // 読んでいる間に照合先や所属寮が変わっていたら書かない
      const { data, error: updateError } = await admin
        .from('students')
        .update({ building: place.building, room_number: room.number, room_synced_at: new Date().toISOString() })
        .eq('id', s.id)
        .eq('appsheet_id', s.appsheet_id)
        .eq('dormitory', s.dormitory)
        .select('id')
      if (updateError) throw new Error(updateError.message)
      updated += data?.length ?? 0
    }
    return { ok: true, updated }
  } catch (e) {
    console.error('[syncRooms]', e instanceof Error ? e.message : e)
    return { ok: false }
  }
}
