// 管理画面の「今日の弁当」のまとめ。メニューごとに、注文した生徒と合計の個数を出す。サーバー専用。
// 注文は AppSheet を正とする（タブレットからの注文や、管理者が AppSheet で直した分も入る）。

import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAppSheetMenuCached, fetchAppSheetStudentsCached } from '@/utils/appsheet/client'
import { fetchDayOrderLinesFromAppSheet } from '@/utils/appsheet/studentOrders'

export type DaySummaryMenu = {
  menuId: string
  name: string
  total: number
  students: { name: string; quantity: number }[]
}

export type DaySummary = {
  menus: DaySummaryMenu[]
  totalQuantity: number
  studentCount: number
}

export async function fetchDaySummary(admin: SupabaseClient, date: string): Promise<DaySummary> {
  const [lines, appsheetStudents, menu, { data: locals, error }] = await Promise.all([
    fetchDayOrderLinesFromAppSheet(date),
    fetchAppSheetStudentsCached(),
    fetchAppSheetMenuCached(),
    admin.from('students').select('name, furigana, appsheet_id').not('appsheet_id', 'is', null),
  ])
  if (error) throw error

  // 名前は寮アプリの表記（姓と名の間に空白あり）を優先し、照合していない生徒は AppSheet の名簿の名前を使う
  const localByAppSheetId = new Map((locals ?? []).map(l => [l.appsheet_id as string, l]))
  const appsheetById = new Map(appsheetStudents.map(s => [s.id, s]))
  const personOf = (id: string) => {
    const local = localByAppSheetId.get(id)
    const a = appsheetById.get(id)
    return {
      name: local?.name || a?.name || '（名簿にない生徒）',
      furigana: local?.furigana || a?.furigana || '',
    }
  }

  const byMenu = new Map<string, { name: string; total: number; byStudent: Map<string, number> }>()
  for (const l of lines) {
    const key = l.menuId || l.name
    const m = byMenu.get(key) ?? { name: l.name, total: 0, byStudent: new Map<string, number>() }
    m.total += l.quantity
    m.byStudent.set(l.appsheetStudentId, (m.byStudent.get(l.appsheetStudentId) ?? 0) + l.quantity)
    byMenu.set(key, m)
  }

  // メニューは AppSheet のメニュー表の並び（ないものは最後に名前順）、生徒はふりがな順
  const menuOrder = new Map(menu.map((m, i) => [m.id, i]))
  const menus: DaySummaryMenu[] = [...byMenu.entries()]
    .map(([menuId, m]) => ({
      menuId,
      name: m.name,
      total: m.total,
      students: [...m.byStudent.entries()]
        .map(([id, quantity]) => ({ ...personOf(id), quantity }))
        .sort((a, b) => a.furigana.localeCompare(b.furigana, 'ja'))
        .map(({ name, quantity }) => ({ name, quantity })),
    }))
    .sort((a, b) =>
      (menuOrder.get(a.menuId) ?? Infinity) - (menuOrder.get(b.menuId) ?? Infinity) || a.name.localeCompare(b.name, 'ja'),
    )

  return {
    menus,
    totalQuantity: menus.reduce((sum, m) => sum + m.total, 0),
    studentCount: new Set(lines.map(l => l.appsheetStudentId)).size,
  }
}
