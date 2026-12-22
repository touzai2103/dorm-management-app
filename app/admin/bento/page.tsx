import { Suspense } from 'react'
import { after } from 'next/server'
import BackLink from '@/app/components/BackLink'
import { redirect } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { getAdminRole } from '@/utils/isAdmin'
import { fetchAppSheetStudents, type AppSheetStudent } from '@/utils/appsheet/client'
import {
  applyStudentLinks,
  computeStudentLinks,
  fetchLocalEnrolledStudents,
  type LocalStudent,
} from '@/utils/appsheet/studentLink'
import { syncRooms } from '@/utils/appsheet/roomSync'
import StudentLinkPanel, { type LinkPanelData } from './StudentLinkPanel'
import UnsentOrdersPanel, { type UnsentItem } from './UnsentOrdersPanel'
import { fetchUnsentItems } from '@/utils/bento/sendQueue'
import AvailabilityPanel, { type AvailabilityStudent } from './AvailabilityPanel'
import { BENTO_EXCLUDED_CLUB, fetchBentoMode, fetchEnabledStudentIds, type BentoMode } from '@/utils/bento/availability'
import { fetchEnrolledStudentsInListOrder } from '@/utils/studentOrder'
import TodaySummaryPanel from './TodaySummaryPanel'
import { fetchDaySummary } from '@/utils/bento/daySummary'
import { jstToday } from '@/utils/bento/schedule'

export const dynamic = 'force-dynamic'

function toInfo(s: AppSheetStudent) {
  return { id: s.id, name: s.name, furigana: s.furigana, phone: s.phone, dormitory: s.dormitory, enrollmentYear: s.enrollmentYear }
}

function toLocal(s: LocalStudent) {
  return { id: s.id, name: s.name, furigana: s.furigana ?? '', phone: s.phone ?? '', dormitory: s.dormitory ?? '', enrollmentYear: s.enrollment_year }
}

const ErrorBox = ({ text }: { text: string }) => (
  <p className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{text}</p>
)

async function loadUnsent(admin: SupabaseClient): Promise<UnsentItem[] | null> {
  try {
    const items = await fetchUnsentItems(admin)
    const ids = [...new Set(items.map(i => i.student_id))]
    const { data: names } = ids.length > 0
      ? await admin.from('students').select('id, name').in('id', ids)
      : { data: [] as { id: string; name: string }[] }
    const nameById = new Map((names ?? []).map(n => [n.id, n.name]))
    return items.map(i => ({
      key: `${i.student_id}:${i.order_date}`,
      studentName: nameById.get(i.student_id) ?? '（不明な生徒）',
      orderDate: i.order_date,
      status: i.status as UnsentItem['status'],
      attempts: i.attempts,
      lastError: i.last_error,
    }))
  } catch (e) {
    console.error('[BentoAdminPage] unsent load error:', e)
    return null
  }
}

// 公開設定は寮アプリのDBだけで出せる（照合済みかどうかは保存済みの紐づけを見る）
async function loadAvailability(admin: SupabaseClient) {
  try {
    const [mode, enabledIds, listOrder, locals] = await Promise.all([
      fetchBentoMode(admin),
      fetchEnabledStudentIds(admin),
      fetchEnrolledStudentsInListOrder(admin),
      fetchLocalEnrolledStudents(admin),
    ])
    const enabledSet = new Set(enabledIds)
    const linkedIds = new Set(locals.filter(l => l.appsheet_id).map(l => l.id))
    return {
      mode: mode as BentoMode,
      // 管理画面の一覧と同じ並び（女子寮 → 男子寮、各寮内は部活 → 入学年度 → ふりがな）。照合済みの生徒だけ
      students: listOrder
        .filter(s => linkedIds.has(s.id))
        .map((s): AvailabilityStudent => ({ id: s.id, name: s.name, dormitory: s.dormitory, club: s.club, enabled: enabledSet.has(s.id) })),
      excludedTeacherCount: listOrder.filter(s => s.club === BENTO_EXCLUDED_CLUB).length,
    }
  } catch (e) {
    console.error('[BentoAdminPage] availability load error:', e)
    return null
  }
}

// 名簿の照合。AppSheet（Googleスプレッドシート）の名簿を読むため1秒ほどかかるので、
// ページ本体を待たせず、この欄だけ後から表示する
async function LinkSection({ excludedTeacherCount, isViewer }: { excludedTeacherCount: number; isViewer: boolean }) {
  const admin = createAdminClient()
  let data: LinkPanelData
  try {
    const [locals, appsheet] = await Promise.all([
      fetchLocalEnrolledStudents(admin),
      fetchAppSheetStudents(),
    ])

    // 電話番号・ふりがなで一意に決まる生徒は、画面を開いた時点で自動で紐づける
    const applied = await applyStudentLinks(admin, computeStudentLinks(locals, appsheet))
    // 新しく照合できた生徒の部屋を、画面を返したあとで取り込む
    if (applied.linked.length > 0) after(async () => { await syncRooms(admin) })
    const newlyLinked = new Map(applied.linked.map(p => [p.local.id, p.appsheet.id]))
    const currentLocals = locals.map(l =>
      newlyLinked.has(l.id) ? { ...l, appsheet_id: newlyLinked.get(l.id)! } : l,
    )

    // 自動紐づけ後の状態で、管理者の判断が必要なものを洗い出す
    const summary = computeStudentLinks(currentLocals, appsheet)
    const appsheetById = new Map(appsheet.map(s => [s.id, s]))

    data = {
      newlyLinkedCount: applied.linked.length,
      ambiguous: summary.ambiguous.map(a => ({ local: toLocal(a.local), candidates: a.candidates.map(toInfo) })),
      unmatchedLocal: summary.unmatchedLocal.map(toLocal),
      unmatchedAppSheet: summary.unmatchedAppSheet.map(toInfo),
      staleLinks: summary.staleLinks.map(s => ({
        local: toLocal(s.local),
        appsheetName: s.appsheet?.name ?? null,
      })),
      linked: currentLocals
        .filter(l => l.appsheet_id)
        .map(l => ({ local: toLocal(l), appsheetName: appsheetById.get(l.appsheet_id!)?.name ?? null }))
        .sort((a, b) => a.local.furigana.localeCompare(b.local.furigana, 'ja')),
      enrolledLocalCount: currentLocals.length,
      excludedTeacherCount,
    }
  } catch (e) {
    console.error('[BentoAdminPage] link load error:', e)
    return <ErrorBox text="弁当注文アプリの名簿、または寮アプリの生徒を読み込めませんでした。時間をおいてページを開き直してください。" />
  }
  return <StudentLinkPanel data={data} isViewer={isViewer} />
}

// 今日の弁当のまとめ。AppSheet の注文を読むため少しかかるので、この欄だけ後から表示する
async function TodaySummarySection() {
  const today = jstToday()
  try {
    const summary = await fetchDaySummary(createAdminClient(), today)
    return <TodaySummaryPanel date={today} summary={summary} />
  } catch (e) {
    console.error('[BentoAdminPage] today summary load error:', e)
    return <ErrorBox text="今日の弁当の注文を読み込めませんでした。時間をおいてページを開き直してください。" />
  }
}

const TodaySummaryFallback = () => (
  <section className="bg-white rounded-xl shadow-sm px-4 py-4" aria-busy="true">
    <h2 className="text-sm font-bold text-gray-700">今日の弁当</h2>
    <p className="text-xs text-gray-500 mt-1">弁当アプリの注文を読み込んでいます…</p>
    <div className="mt-3 h-24 rounded-lg bg-gray-100 animate-pulse" />
  </section>
)

const LinkSectionFallback = () => (
  <section className="bg-white rounded-xl shadow-sm px-4 py-4" aria-busy="true">
    <h2 className="text-sm font-bold text-gray-700">名簿の照合</h2>
    <p className="text-xs text-gray-500 mt-1">弁当アプリの名簿を読み込んでいます…</p>
    <div className="mt-3 h-16 rounded-lg bg-gray-100 animate-pulse" />
  </section>
)

export default async function BentoAdminPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const role = await getAdminRole(user.id)
  if (!role) redirect('/')
  const isViewer = role === 'viewer'

  const admin = createAdminClient()
  const [unsent, availability] = await Promise.all([loadUnsent(admin), loadAvailability(admin)])

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
        <BackLink href="/admin" />
        <h1 className="text-base font-bold text-gray-900">弁当注文の管理</h1>
      </header>

      <main className="px-4 py-6 max-w-3xl mx-auto space-y-6">
        <Suspense fallback={<TodaySummaryFallback />}>
          <TodaySummarySection />
        </Suspense>
        {availability ? (
          <AvailabilityPanel mode={availability.mode} students={availability.students} isViewer={isViewer} />
        ) : (
          <ErrorBox text="公開設定を読み込めませんでした。時間をおいてページを開き直してください。" />
        )}
        {unsent && <UnsentOrdersPanel items={unsent} isViewer={isViewer} />}
        <Suspense fallback={<LinkSectionFallback />}>
          <LinkSection excludedTeacherCount={availability?.excludedTeacherCount ?? 0} isViewer={isViewer} />
        </Suspense>
      </main>
    </div>
  )
}
