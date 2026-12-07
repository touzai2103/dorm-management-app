import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createAdminClient } from '@/utils/supabase/admin'
import { fetchAppSheetMenu } from '@/utils/appsheet/client'
import { addDays, bentoTargetDate, isBentoOrderOpen, jstToday } from '@/utils/bento/schedule'
import { checkBentoEligibility, getCurrentBentoStudent } from '@/utils/bento/student'
import { fetchActiveOrdersBetween, summarize } from '@/utils/bento/orders'
import BentoOrderForm, { type MenuCard } from './BentoOrderForm'

export const dynamic = 'force-dynamic'

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

function formatDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dow = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${m}/${d}(${dow})`
}

function yen(n: number): string {
  return `¥${n.toLocaleString('ja-JP')}`
}

export default async function BentoPage() {
  const admin = createAdminClient()
  const student = await getCurrentBentoStudent(admin)
  if (!student) redirect('/')

  const today = jstToday()
  const targetDate = bentoTargetDate()
  const isOpen = isBentoOrderOpen()
  const monthStart = `${today.slice(0, 7)}-01`
  const historyFrom = addDays(today, -7)

  let loadError: string | null = null
  let eligibilityError: string | null = null
  let menuCards: MenuCard[] = []
  let menuNames = new Map<string, string>()
  let rows: Awaited<ReturnType<typeof fetchActiveOrdersBetween>> = []

  try {
    const [eligibility, menu, orders] = await Promise.all([
      checkBentoEligibility(student),
      fetchAppSheetMenu(),
      fetchActiveOrdersBetween(admin, student.id, monthStart < historyFrom ? monthStart : historyFrom, targetDate),
    ])
    if (!eligibility.ok) eligibilityError = eligibility.reason
    menuNames = new Map(menu.map(m => [m.id, m.name]))
    menuCards = menu
      .filter(m => m.isForStudents && m.studentPrice !== null)
      .map(m => ({ id: m.id, name: m.name, price: m.studentPrice! }))
    rows = orders
  } catch (e) {
    console.error('[BentoPage] load error:', e)
    loadError = 'メニューを読み込めませんでした。時間をおいてもう一度開いてください。'
  }

  const currentRows = rows.filter(r => r.order_date === targetDate)
  const currentQuantities = Object.fromEntries(currentRows.map(r => [r.menu_item, r.quantity]))
  // メニューから外れたが、すでに注文に入っている品も表示して変更・取消できるようにする
  const orderedButHidden = currentRows
    .filter(r => !menuCards.some(m => m.id === r.menu_item))
    .map(r => ({ id: r.menu_item, name: menuNames.get(r.menu_item) ?? '（終了したメニュー）', price: r.unit_price, unavailable: true }))

  const history = [...new Set(rows.filter(r => r.order_date >= historyFrom).map(r => r.order_date))]
    .map(date => {
      const dayRows = rows.filter(r => r.order_date === date)
      return {
        date,
        items: dayRows.map(r => ({ name: menuNames.get(r.menu_item) ?? '（終了したメニュー）', quantity: r.quantity })),
        ...summarize(dayRows),
      }
    })
  const monthTotal = summarize(rows.filter(r => r.order_date >= monthStart && r.order_date.slice(0, 7) === today.slice(0, 7))).total

  return (
    <div className="min-h-screen bg-gray-50 animate-page-in">
      <div className="max-w-lg mx-auto">
        <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-10 flex items-center gap-3">
          <Link href="/" className="text-sm text-gray-600 hover:text-gray-900">← 戻る</Link>
          <h1 className="text-sm font-bold text-gray-800 flex-1">昼食（弁当）の注文</h1>
          <span className="text-xs text-gray-500 truncate">{student.name}</span>
        </header>

        <main className="px-4 py-4 space-y-5">
          <div>
            <div className="text-xs text-gray-500">お届け日</div>
            <div className="text-2xl font-bold text-gray-900">{formatDate(targetDate)}</div>
            <p className="text-xs text-gray-500 mt-1">受付は前日の18時から24時までです。</p>
          </div>

          {loadError ? (
            <p className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{loadError}</p>
          ) : eligibilityError ? (
            <p className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">{eligibilityError}</p>
          ) : (
            <BentoOrderForm
              menu={[...menuCards, ...orderedButHidden]}
              initialQuantities={currentQuantities}
              hasOrder={currentRows.length > 0}
              isOpen={isOpen}
            />
          )}

          <section className="bg-white rounded-xl shadow-sm overflow-hidden">
            <h2 className="px-4 py-2.5 bg-gray-50 border-b border-gray-100 text-sm font-bold text-gray-700">
              注文履歴（過去1週間）
            </h2>
            {history.length === 0 ? (
              <p className="px-4 py-3 text-xs text-gray-500">この1週間の注文はありません</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {history.map(h => (
                  <li key={h.date} className="px-4 py-2.5">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium text-gray-800">{formatDate(h.date)}</span>
                      <span className="text-gray-700">{yen(h.total)}</span>
                    </div>
                    <div className="text-xs text-gray-500 mt-0.5">
                      {h.items.map(i => `${i.name} ×${i.quantity}`).join('、')}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="bg-white rounded-xl shadow-sm px-4 py-3">
            <div className="flex justify-between items-baseline">
              <h2 className="text-sm font-bold text-gray-700">今月の弁当代の目安</h2>
              <span className="text-lg font-bold text-gray-900">{yen(monthTotal)}</span>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              このアプリから注文した分の合計です。確定した金額ではありません。請求額は寮からの請求書で確認してください。
            </p>
          </section>
        </main>
      </div>
    </div>
  )
}
