import { dormLabel } from '@/utils/duty/constants'
import { formatMonthDay } from '@/utils/duty/dates'
import type { DutyLog } from '@/utils/duty/server'

function formatTime(iso: string) {
  const jst = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000)
  return `${jst.getUTCMonth() + 1}/${jst.getUTCDate()} ${String(jst.getUTCHours()).padStart(2, '0')}:${String(jst.getUTCMinutes()).padStart(2, '0')}`
}

function logText(log: DutyLog) {
  if (log.action === 'add') return `${dormLabel(log.dorm)}を記録`
  if (log.action === 'delete') return `${dormLabel(log.dorm)}を削除`
  return `${dormLabel(log.prev_dorm ?? log.dorm)} → ${dormLabel(log.dorm)}`
}

// その月の当直の変更履歴（先生本人の記録・取り消しも含む）。logs が null のときは読み込めなかった
export default function DutyChangeLog({ logs }: { logs: DutyLog[] | null }) {
  if (logs === null) {
    return (
      <p role="alert" className="m-4 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
        変更履歴を読み込めませんでした。時間をおいてページを開き直してください。
      </p>
    )
  }
  if (logs.length === 0) {
    return <p className="px-4 py-4 text-sm text-gray-400 text-center">この月の当直の変更履歴はありません</p>
  }
  return (
    <ul className="divide-y divide-gray-100">
      {logs.map(log => (
        <li key={log.id} className="px-4 py-2 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-gray-800">{formatMonthDay(log.duty_date)} {log.teacher_name}</p>
            <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${
              log.action === 'delete' ? 'bg-red-50 text-red-700' : log.action === 'move' ? 'bg-amber-50 text-amber-800' : 'bg-purple-50 text-purple-700'
            }`}>
              {logText(log)}
            </span>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs font-medium text-gray-700">{log.changed_by_role === 'teacher' ? '本人' : log.changed_by_name}</p>
            <p className="text-xs text-gray-400">{formatTime(log.changed_at)}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}
