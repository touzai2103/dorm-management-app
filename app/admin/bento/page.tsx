import { redirect } from 'next/navigation'
import Link from 'next/link'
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
import StudentLinkPanel, { type LinkPanelData } from './StudentLinkPanel'
import UnsentOrdersPanel, { type UnsentItem } from './UnsentOrdersPanel'
import { fetchUnsentItems } from '@/utils/bento/sendQueue'
import AvailabilityPanel, { type AvailabilityStudent } from './AvailabilityPanel'
import { BENTO_EXCLUDED_CLUB, fetchBentoMode, fetchEnabledStudentIds, type BentoMode } from '@/utils/bento/availability'
import { fetchEnrolledStudentsInListOrder } from '@/utils/studentOrder'

export const dynamic = 'force-dynamic'

function toInfo(s: AppSheetStudent) {
  return { id: s.id, name: s.name, furigana: s.furigana, phone: s.phone, dormitory: s.dormitory, enrollmentYear: s.enrollmentYear }
}

function toLocal(s: LocalStudent) {
  return { id: s.id, name: s.name, furigana: s.furigana ?? '', phone: s.phone ?? '', dormitory: s.dormitory ?? '', enrollmentYear: s.enrollment_year }
}

export default async function BentoAdminPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const role = await getAdminRole(user.id)
  if (!role) redirect('/')

  let data: LinkPanelData | null = null
  let loadError: string | null = null
  let unsent: UnsentItem[] | null = null
  let availability: { mode: BentoMode; students: AvailabilityStudent[] } | null = null
  const admin = createAdminClient()

  try {
    const items = await fetchUnsentItems(admin)
    const ids = [...new Set(items.map(i => i.student_id))]
    const { data: names } = ids.length > 0
      ? await admin.from('students').select('id, name').in('id', ids)
      : { data: [] as { id: string; name: string }[] }
    const nameById = new Map((names ?? []).map(n => [n.id, n.name]))
    unsent = items.map(i => ({
      key: `${i.student_id}:${i.order_date}`,
      studentName: nameById.get(i.student_id) ?? '（不明な生徒）',
      orderDate: i.order_date,
      status: i.status as UnsentItem['status'],
      attempts: i.attempts,
      lastError: i.last_error,
    }))
  } catch (e) {
    console.error('[BentoAdminPage] unsent load error:', e)
  }

  try {
    const [locals, appsheet] = await Promise.all([
      fetchLocalEnrolledStudents(admin),
      fetchAppSheetStudents(),
    ])

    // 電話番号・ふりがなで一意に決まる生徒は、画面を開いた時点で自動で紐づける
    const applied = await applyStudentLinks(admin, computeStudentLinks(locals, appsheet))
    const newlyLinked = new Map(applied.linked.map(p => [p.local.id, p.appsheet.id]))
    const currentLocals = locals.map(l =>
      newlyLinked.has(l.id) ? { ...l, appsheet_id: newlyLinked.get(l.id)! } : l,
    )

    // 自動紐づけ後の状態で、管理者の判断が必要なものを洗い出す
    const summary = computeStudentLinks(currentLocals, appsheet)
    const appsheetById = new Map(appsheet.map(s => [s.id, s]))

    const [mode, enabledIds, listOrder] = await Promise.all([
      fetchBentoMode(admin),
      fetchEnabledStudentIds(admin),
      fetchEnrolledStudentsInListOrder(admin),
    ])
    const excludedTeacherCount = listOrder.filter(s => s.club === BENTO_EXCLUDED_CLUB).length
    const enabledSet = new Set(enabledIds)
    const linkedIds = new Set(currentLocals.filter(l => l.appsheet_id).map(l => l.id))
    availability = {
      mode,
      // 管理画面の一覧と同じ並び（女子寮 → 男子寮、各寮内は部活 → 入学年度 → ふりがな）。照合済みの生徒だけ
      students: listOrder
        .filter(s => linkedIds.has(s.id))
        .map(s => ({ id: s.id, name: s.name, dormitory: s.dormitory, club: s.club, enabled: enabledSet.has(s.id) })),
    }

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
    console.error('[BentoAdminPage] load error:', e)
    loadError = '弁当アプリ（AppSheet）の名簿、または寮アプリの生徒を読み込めませんでした。時間をおいてページを開き直してください。'
  }

  return (
    <div className="min-h-screen bg-gray-50 animate-page-in">
      <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
        <Link href="/admin" className="text-sm text-gray-600 hover:text-gray-900">← 戻る</Link>
        <h1 className="text-sm font-bold text-gray-800">弁当注文の管理</h1>
      </header>

      <main className="px-4 py-6 max-w-3xl mx-auto space-y-6">
        {loadError && (
          <p className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{loadError}</p>
        )}
        {availability && (
          <AvailabilityPanel mode={availability.mode} students={availability.students} isViewer={role === 'viewer'} />
        )}
        {unsent && <UnsentOrdersPanel items={unsent} isViewer={role === 'viewer'} />}
        {data && <StudentLinkPanel data={data} isViewer={role === 'viewer'} />}
      </main>
    </div>
  )
}
