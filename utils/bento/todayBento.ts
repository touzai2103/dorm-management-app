// 今日の弁当の注文内容を AppSheet から読む（AppSheetを正とする。管理者の修正・タブレットからの注文も出る）。サーバー専用。
// 読めなかったときは null（画面には何も出さない）

import { fetchStudentOrdersFromAppSheet } from '@/utils/appsheet/studentOrders'
import type { TodayBento } from '@/app/components/TodayBentoDigest'

export function fetchTodayBento(appsheetStudentId: string, today: string): Promise<TodayBento | null> {
  return fetchStudentOrdersFromAppSheet(appsheetStudentId, today, today)
    .then(days => {
      const day = days.find(d => d.date === today)
      return day ? { items: day.items.map(i => ({ name: i.name, quantity: i.quantity })) } : null
    })
    .catch(e => {
      console.error('[todayBento] load error:', e)
      return null
    })
}
