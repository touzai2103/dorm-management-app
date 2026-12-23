import { redirect, notFound } from 'next/navigation'
import BackLink from '@/app/components/BackLink'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import StudentEditForm from './StudentEditForm'
import AdminMealCalendar from '@/app/components/AdminMealCalendar'
import AdminChangeLog from '@/app/components/AdminChangeLog'
import ActionLogList from '@/app/admin/components/ActionLogList'
import { fetchActionLogs } from '@/utils/adminLog/server'
import KeyboardNav from '@/app/components/KeyboardNav'
import RestoreStudentButton from './RestoreStudentButton'
import PurgeStudentButton from './PurgeStudentButton'
import { fetchEnrolledStudentsInListOrder, fetchDeletedStudentsInListOrder } from '@/utils/studentOrder'
import { fetchTodayBento } from '@/utils/bento/todayBento'
import DutyAdminSection, { type DutyLog } from './DutyAdminSection'
import { DUTY_TEACHER_CLUB } from '@/utils/duty/constants'
import { isMonth, monthOf } from '@/utils/duty/dates'
import { fetchClosedMonths, fetchMonthRecords } from '@/utils/duty/server'
import { fetchClosures, fetchRoomInfo } from '@/utils/closures/server'
import { residenceOf } from '@/utils/closures/rules'

function getJSTToday(): string {
  const jst = new Date(Date.now() + 9 * 60 * 60 * 1000)
  return jst.toISOString().split('T')[0]
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().split('T')[0]
}

function calcGrade(enrollmentYear: number | null): number | null {
  if (enrollmentYear === null) return null
  const jst = new Date(Date.now() + 9 * 60 * 60 * 1000)
  const month = jst.getUTCMonth() + 1
  const year = jst.getUTCFullYear()
  const academicYear = month >= 4 ? year : year - 1
  return academicYear - enrollmentYear + 1
}

export default async function StudentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ dm?: string }>
}) {
  const supabase = await createClient()
  const adminClient = createAdminClient()

  const [{ data: { user } }, { id }, { data: dbAdmins }] = await Promise.all([
    supabase.auth.getUser(),
    params,
    adminClient.from('admins').select('auth_uid, role'),
  ])
  if (!user) redirect('/login')

  const envAdminUids = (process.env.ADMIN_AUTH_UIDS ?? '')
    .split(',').map(s => s.trim()).filter(Boolean)
  const dbAdminUids = dbAdmins?.map(a => a.auth_uid) ?? []
  const allAdminUids = [...new Set([...envAdminUids, ...dbAdminUids])]

  if (!allAdminUids.includes(user.id)) redirect('/')

  const currentUserRole = envAdminUids.includes(user.id)
    ? 'admin'
    : (dbAdmins?.find(a => a.auth_uid === user.id)?.role ?? 'admin')
  const isCurrentUserViewer = currentUserRole === 'viewer'

  const today = getJSTToday()
  const endDate = addDays(today, 14)

  const [{ data: student }, { data: declarations }, enrolledStudents, deletedStudents, { data: changeLogs }, room, closures, actionLogs] = await Promise.all([
    adminClient
      .from('students')
      .select('id, name, furigana, phone, dormitory, enrollment_year, club, room_number, is_enrolled, appsheet_id')
      .eq('id', id)
      .single(),
    adminClient
      .from('meal_declarations')
      .select('date, breakfast, dinner')
      .eq('student_id', id)
      .gte('date', today)
      .lte('date', endDate),
    fetchEnrolledStudentsInListOrder(adminClient),
    fetchDeletedStudentsInListOrder(adminClient),
    adminClient
      .from('meal_change_logs')
      .select('id, date, meal, changed_to, changed_by_name, changed_at')
      .eq('student_id', id)
      .order('date', { ascending: false })
      .order('changed_at', { ascending: false }),
    fetchRoomInfo(adminClient, id),
    fetchClosures(adminClient, today, endDate),
    fetchActionLogs(adminClient, { targetId: id, limit: 50 }),
  ])

  if (!student) notFound()

  // 先生（部活が「教師」）だけ、当直の欄を出す。表がまだない環境（SQL未実行）では読み込めなかった旨を出す
  const isTeacher = student.club === DUTY_TEACHER_CLUB
  const { dm } = await searchParams
  const dutyMonth = isMonth(dm) ? dm : monthOf(today)
  const duty = isTeacher
    ? await (async () => {
        const [enabledRow, records, closed, logs] = await Promise.all([
          adminClient.from('students').select('duty_enabled').eq('id', id).maybeSingle(),
          fetchMonthRecords(adminClient, dutyMonth),
          fetchClosedMonths(adminClient, [dutyMonth]),
          adminClient
            .from('duty_change_logs')
            .select('id, duty_date, action, dorm, prev_dorm, changed_by_name, changed_by_role, changed_at')
            .eq('teacher_student_id', id)
            .order('changed_at', { ascending: false })
            .limit(50),
        ])
        return {
          unavailable: !!enabledRow.error || records === null || !!logs.error,
          enabled: enabledRow.data?.duty_enabled === true,
          records: (records ?? []).filter(r => r.teacher_student_id === id),
          closed: closed.has(dutyMonth),
          logs: (logs.data ?? []) as DutyLog[],
        }
      })()
    : null

  const declarationMap: Record<string, { breakfast: boolean; dinner: boolean }> = {}
  declarations?.forEach(d => {
    declarationMap[d.date] = { breakfast: d.breakfast ?? false, dinner: d.dinner ?? false }
  })

  // 今日の弁当の注文（AppSheetの名簿と照合済みの在籍生徒だけ）。読み込みに時間がかかることがあるので、待たずに画面を出し、届いたら今日の行に差し込む
  const todayBento = student.is_enrolled !== false && student.appsheet_id
    ? fetchTodayBento(student.appsheet_id, today)
    : null

  // 一覧と同じ並びで前後移動する。削除済みの生徒を開いているときは削除済みの生徒どうしで移動する
  const isDeleted = student.is_enrolled === false
  const studentList = isDeleted ? deletedStudents : enrolledStudents
  const currentIndex = studentList.findIndex(s => s.id === id)
  const prevStudent = currentIndex > 0 ? studentList[currentIndex - 1] : null
  const nextStudent = currentIndex < studentList.length - 1 ? studentList[currentIndex + 1] : null

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <KeyboardNav
        prevHref={prevStudent ? `/admin/students/${prevStudent.id}` : undefined}
        nextHref={nextStudent ? `/admin/students/${nextStudent.id}` : undefined}
      />
      <div className="max-w-lg mx-auto">
        <div className="p-4 space-y-4">
          <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-4 z-10 flex items-center gap-3 shadow-sm rounded-xl">
            <BackLink href={isDeleted ? '/admin/settings' : '/admin'} label={isDeleted ? '設定' : '一覧'} scroll={false} />
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <h1 className="text-base font-bold text-gray-900 truncate">{student.name}</h1>
              {isDeleted && (
                <span className="text-xs rounded-full px-1.5 py-px font-medium shrink-0 bg-gray-200 text-gray-600">
                  削除済み
                </span>
              )}
              {(() => {
                if (isDeleted) {
                  if (student.enrollment_year === null) return null
                  return (
                    <span className="text-xs text-gray-500 shrink-0">
                      {student.enrollment_year}年度入学
                    </span>
                  )
                }
                if (student.club === '教師') {
                  return (
                    <span className="text-xs rounded-full px-1.5 py-px font-medium shrink-0 bg-purple-100 text-purple-700">
                      教師
                    </span>
                  )
                }
                const grade = calcGrade(student.enrollment_year)
                const color =
                  grade === 1 ? 'bg-blue-100 text-blue-700' :
                  grade === 2 ? 'bg-green-100 text-green-700' :
                  'bg-red-100 text-red-700'
                return (
                  <span className={`text-xs rounded-full px-1.5 py-px font-medium shrink-0 ${color}`}>
                    {grade}年生
                  </span>
                )
              })()}
            </div>
            <div className="flex items-center gap-5 shrink-0">
              {prevStudent ? (
                <Link
                  href={`/admin/students/${prevStudent.id}`}
                  title={prevStudent.name}
                  className="w-8 h-8 rounded-full bg-gray-900 flex items-center justify-center text-white hover:bg-gray-700 active:bg-gray-600 transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                    <path fillRule="evenodd" d="M11.78 5.22a.75.75 0 0 1 0 1.06L8.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06l-4.25-4.25a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" />
                  </svg>
                </Link>
              ) : (
                <span className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 text-gray-300">
                    <path fillRule="evenodd" d="M11.78 5.22a.75.75 0 0 1 0 1.06L8.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06l-4.25-4.25a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" />
                  </svg>
                </span>
              )}
              {nextStudent ? (
                <Link
                  href={`/admin/students/${nextStudent.id}`}
                  title={nextStudent.name}
                  className="w-8 h-8 rounded-full bg-gray-900 flex items-center justify-center text-white hover:bg-gray-700 active:bg-gray-600 transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                    <path fillRule="evenodd" d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
                  </svg>
                </Link>
              ) : (
                <span className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 text-gray-300">
                    <path fillRule="evenodd" d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
                  </svg>
                </span>
              )}
            </div>
          </header>

          <div className="bg-white rounded-xl shadow-sm p-5 space-y-4">
            <StudentEditForm
              student={student}
              room={room && { building: room.building, syncedFromRoster: !!room.room_synced_at }}
              isViewer={isCurrentUserViewer || isDeleted}
              readOnlyNote={isDeleted ? '削除済みの生徒です（閲覧のみ）' : undefined}
            />
            {isDeleted && !isCurrentUserViewer && (
              <>
                <RestoreStudentButton studentId={student.id} studentName={student.name} />
                <PurgeStudentButton studentId={student.id} studentName={student.name} furigana={student.furigana} />
              </>
            )}
          </div>

          {duty && (
            <DutyAdminSection
              key={dutyMonth}
              studentId={student.id}
              enabled={duty.enabled}
              month={dutyMonth}
              today={today}
              records={duty.records}
              closed={duty.closed}
              logs={duty.logs}
              isViewer={isCurrentUserViewer || isDeleted}
              unavailable={duty.unavailable}
            />
          )}

          {!isDeleted && (
            <div className="bg-white rounded-xl shadow-sm overflow-hidden">
              <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
                <span className="text-sm font-bold text-gray-700">食事申告（代理変更）</span>
                <span className="text-xs text-gray-400 ml-2">締切済みの日付も変更できます</span>
              </div>
              <AdminMealCalendar
                studentId={student.id}
                declarations={declarationMap}
                today={today}
                readOnly={isCurrentUserViewer}
                closures={closures}
                residence={residenceOf(student.dormitory, room?.building)}
                todayBento={todayBento}
              />
            </div>
          )}

          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
              <span className="text-sm font-bold text-gray-700">代理変更履歴</span>
              <span className="text-xs text-gray-400 ml-2">管理者による変更のみ記録</span>
            </div>
            <AdminChangeLog logs={changeLogs ?? []} />
          </div>

          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
              <span className="text-sm font-bold text-gray-700">操作の履歴</span>
              <span className="text-xs text-gray-400 ml-2">登録情報の変更・削除など、直近50件</span>
            </div>
            <ActionLogList logs={actionLogs} />
          </div>
        </div>
      </div>
    </div>
  )
}
