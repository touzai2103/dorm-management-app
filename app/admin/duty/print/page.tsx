import { redirect } from 'next/navigation'
import BackLink from '@/app/components/BackLink'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { getAdminRole } from '@/utils/isAdmin'
import { addDays, firstDate, isMonth, jstToday, lastDate, monthOf } from '@/utils/duty/dates'
import { fetchClosures } from '@/utils/closures/server'
import { loadAdminMonth } from '@/utils/duty/adminData'
import { fetchSchoolName } from '@/utils/duty/server'
import { dormTotals, summarizeByTeacher } from '@/utils/duty/summary'
import PrintButton from './PrintButton'
import DutyPrintSheet from './DutyPrintSheet'

export const dynamic = 'force-dynamic'

// 印刷する紙（A4横・毎月1枚）。今まで紙で使っていた書式に合わせ、行を「先生×寮」の組み合わせにして当直した日に○を付ける
export default async function DutyPrintPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const supabase = await createClient()
  const [{ data: { user } }, { m }] = await Promise.all([supabase.auth.getUser(), searchParams])
  if (!user) redirect('/login')
  if (!(await getAdminRole(user.id))) redirect('/')

  const month = isMonth(m) ? m : monthOf(jstToday())
  const admin = createAdminClient()
  const [{ records, info, furiganaOf }, schoolName, closures] = await Promise.all([
    loadAdminMonth(admin, month),
    fetchSchoolName(admin),
    fetchClosures(admin, firstDate(month), addDays(lastDate(month), 1)),
  ])
  const rows = summarizeByTeacher(records ?? [], furiganaOf)
  const totals = dormTotals(rows)

  return (
    <div className="min-h-screen bg-[#a9b4ba] print:bg-white">
      <style>{'@page { size: A4 landscape; margin: 8mm; } @media print { html, body { background: #fff !important; } }'}</style>
      <header className="print:hidden bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
        <BackLink href={`/admin/duty?m=${month}`} />
        <h1 className="text-base font-bold text-gray-900 flex-1">印刷用のページ</h1>
        <PrintButton />
      </header>
      {records === null && (
        <p role="alert" className="print:hidden m-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          当直の記録を読み込めませんでした。時間をおいてページを開き直してください。
        </p>
      )}
      <p className="print:hidden px-4 pt-3 text-xs text-gray-700">
        印刷の設定で「横向き」「A4」を選んでください。PDFに保存するときは、印刷の画面で保存先に「PDF」を選びます。
      </p>

      <div className="overflow-x-auto p-4 print:p-0 print:overflow-visible">
        <DutyPrintSheet month={month} rows={rows} totals={totals} note={info.note} schoolName={schoolName} closures={closures} />
      </div>
    </div>
  )
}
