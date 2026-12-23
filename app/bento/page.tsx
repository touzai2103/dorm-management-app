import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import BackLink from '@/app/components/BackLink'
import { createAdminClient } from '@/utils/supabase/admin'
import { fetchAppSheetMenuCached } from '@/utils/appsheet/client'
import { addDays, bentoTargetDate, isBentoOrderOpen, jstToday } from '@/utils/bento/schedule'
import { checkBentoEligibility, getCurrentBentoStudent } from '@/utils/bento/student'
import { fetchActiveOrder, type BentoOrderRow } from '@/utils/bento/orders'
import { fetchStudentOrdersFromAppSheet, type AppSheetDayOrder } from '@/utils/appsheet/studentOrders'
import { isBentoEnabledFor } from '@/utils/bento/availability'
import { fetchClosures, fetchResidence } from '@/utils/closures/server'
import { closureNameOn, isWholeDayClosed } from '@/utils/closures/rules'
import BentoOrderForm, { type MenuCard } from './BentoOrderForm'
import TabletOrderGuard from './TabletOrderGuard'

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

// 注文履歴と今月の目安。弁当注文アプリの大きな表（注文・注文詳細）を読むので、ページを先に出してから後で表示する
async function HistorySection({
  daysPromise,
  targetDate,
  historyFrom,
  today,
  sendPending,
  currentRows,
  menuNames,
}: {
  daysPromise: Promise<AppSheetDayOrder[] | null>
  targetDate: string
  historyFrom: string
  today: string
  sendPending: boolean
  currentRows: BentoOrderRow[]
  menuNames: Map<string, string>
}) {
  const loaded = await daysPromise
  let days = loaded ?? []

  // 明日分のうち、寮アプリからの注文がまだ弁当注文アプリに届いていない間は、寮アプリ側の内容を表示する
  if (sendPending) {
    days = days.filter(d => d.date !== targetDate)
    if (currentRows.length > 0) {
      days.unshift({
        date: targetDate,
        items: currentRows.map(r => ({
          menuId: r.menu_item,
          name: menuNames.get(r.menu_item) ?? '（終了したメニュー）',
          quantity: r.quantity,
          unitPrice: r.unit_price,
        })),
        total: currentRows.reduce((sum, r) => sum + r.quantity * r.unit_price, 0),
        fromThisApp: true,
      })
    }
  }

  const history = days.filter(d => d.date >= historyFrom)
  const monthTotal = days
    .filter(d => d.date.slice(0, 7) === today.slice(0, 7))
    .reduce((sum, d) => sum + d.total, 0)

  return (
    <>
      <section className="bg-white rounded-xl shadow-sm overflow-hidden">
        <h2 className="px-4 py-2.5 bg-gray-50 border-b border-gray-100 text-sm font-bold text-gray-700">
          注文履歴（過去1週間）
        </h2>
        {loaded === null ? (
          <p className="px-4 py-3 text-xs text-red-600">注文履歴を読み込めませんでした。</p>
        ) : history.length === 0 ? (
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
          <span className="text-lg font-bold text-gray-900">{loaded === null ? '—' : yen(monthTotal)}</span>
        </div>
        <p className="text-xs text-gray-500 mt-1">
          タブレットからの注文も含めた、今月の注文の合計です。確定した金額ではありません。請求額は寮からの請求書で確認してください。
        </p>
      </section>
    </>
  )
}

function HistorySkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="h-28 rounded-xl bg-white shadow-sm animate-pulse" />
      <div className="h-20 rounded-xl bg-white shadow-sm animate-pulse" />
    </div>
  )
}

export default async function BentoPage() {
  const admin = createAdminClient()
  const student = await getCurrentBentoStudent(admin)
  if (!student) redirect('/')
  if (!(await isBentoEnabledFor(admin, student.id))) redirect('/')

  const today = jstToday()
  const targetDate = bentoTargetDate()
  const isOpen = isBentoOrderOpen()
  const monthStart = `${today.slice(0, 7)}-01`
  const historyFrom = addDays(today, -7)

  // 履歴と今月の目安は弁当注文アプリを正とする（管理者の修正・タブレットからの注文も反映される）。
  // 待たずに読み始め、注文欄を先に表示する。読めなかったときは null
  const daysPromise: Promise<AppSheetDayOrder[] | null> = student.appsheetId
    ? fetchStudentOrdersFromAppSheet(student.appsheetId, monthStart < historyFrom ? monthStart : historyFrom, targetDate)
        .catch(e => {
          console.error('[BentoPage] history load error:', e)
          return null
        })
    : Promise.resolve([])

  // 朝食も夕食も止まる日は、弁当もない
  const [closures, residence] = await Promise.all([fetchClosures(admin, targetDate, targetDate), fetchResidence(admin, student.id)])
  const isClosed = isWholeDayClosed(closures, residence, targetDate)
  const closureName = closureNameOn(closures, residence, targetDate)

  let loadError: string | null = null
  let eligibilityError: string | null = null
  let menuCards: MenuCard[] = []
  let menuNames = new Map<string, string>()
  let currentRows: BentoOrderRow[] = []
  let sendPending = false

  try {
    const [eligibility, menu, localRows, queue] = await Promise.all([
      checkBentoEligibility(student),
      fetchAppSheetMenuCached(),
      fetchActiveOrder(admin, student.id, targetDate),
      admin.from('bento_sync_queue').select('status').eq('student_id', student.id).eq('order_date', targetDate).maybeSingle(),
    ])
    if (!eligibility.ok) eligibilityError = eligibility.reason
    menuNames = new Map(menu.map(m => [m.id, m.name]))
    menuCards = menu
      .filter(m => m.isForStudents && m.studentPrice !== null)
      .map(m => ({ id: m.id, name: m.name, price: m.studentPrice! }))
    currentRows = localRows
    sendPending = !!queue.data && queue.data.status !== 'done'
  } catch (e) {
    console.error('[BentoPage] load error:', e)
    loadError = 'メニューを読み込めませんでした。時間をおいてもう一度開いてください。'
  }

  // 明日分をタブレットで注文済みか（このアプリで注文していないときだけ確かめる。保存時もサーバーで確かめている）
  const tabletOrderedPromise: Promise<boolean> =
    currentRows.length > 0
      ? Promise.resolve(false)
      : daysPromise.then(days => !!days?.some(d => d.date === targetDate && !d.fromThisApp))

  const currentQuantities = Object.fromEntries(currentRows.map(r => [r.menu_item, r.quantity]))
  // メニューから外れたが、すでに注文に入っている品も表示して変更・取消できるようにする
  const orderedButHidden = currentRows
    .filter(r => !menuCards.some(m => m.id === r.menu_item))
    .map(r => ({ id: r.menu_item, name: menuNames.get(r.menu_item) ?? '（終了したメニュー）', price: r.unit_price, unavailable: true }))

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <div className="max-w-lg mx-auto">
        <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
          <BackLink href="/" />
          <h1 className="text-base font-bold text-gray-900 flex-1">昼食（弁当）の注文</h1>
          <span className="text-xs text-gray-500 truncate">{student.name}</span>
        </header>

        <main className="px-4 py-4 space-y-5">
          <div>
            <div className="text-xs text-gray-700">お届け日</div>
            <div className="text-2xl font-bold text-gray-900">{formatDate(targetDate)}</div>
            <p className="text-xs text-gray-700 mt-1">受付は前日の18時から24時までです。</p>
          </div>

          {loadError ? (
            <p className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{loadError}</p>
          ) : isClosed && currentRows.length === 0 ? (
            <p className="rounded-lg bg-gray-100 px-4 py-3 text-sm text-gray-600">
              閉寮（{closureName}）のため、この日の弁当はありません。
            </p>
          ) : eligibilityError ? (
            <p className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">{eligibilityError}</p>
          ) : (
            <TabletOrderGuard tabletOrderedPromise={tabletOrderedPromise}>
              {isClosed && (
                <p className="mb-4 rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
                  この日は閉寮（{closureName}）になりました。注文が残っているので、下の「注文を取り消す」で取り消してください。
                </p>
              )}
              <BentoOrderForm
                menu={isClosed
                  ? [...menuCards.filter(m => currentQuantities[m.id]), ...orderedButHidden].map(m => ({ ...m, unavailable: true }))
                  : [...menuCards, ...orderedButHidden]}
                initialQuantities={currentQuantities}
                hasOrder={currentRows.length > 0}
                isOpen={isOpen}
              />
            </TabletOrderGuard>
          )}

          <Suspense fallback={<HistorySkeleton />}>
            <HistorySection
              daysPromise={daysPromise}
              targetDate={targetDate}
              historyFrom={historyFrom}
              today={today}
              sendPending={sendPending}
              currentRows={currentRows}
              menuNames={menuNames}
            />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
