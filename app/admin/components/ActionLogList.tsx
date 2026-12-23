import { ACTION_LABELS, type ActionLog } from '@/utils/adminLog/types'

function formatTime(iso: string) {
  const jst = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000)
  const hh = String(jst.getUTCHours()).padStart(2, '0')
  const mm = String(jst.getUTCMinutes()).padStart(2, '0')
  return `${jst.getUTCFullYear()}/${jst.getUTCMonth() + 1}/${jst.getUTCDate()} ${hh}:${mm}`
}

// 管理者の操作の履歴。showTarget は対象の人の名前を出すか（その人の詳細画面では要らない）
export default function ActionLogList({ logs, showTarget = false }: { logs: ActionLog[] | null; showTarget?: boolean }) {
  if (logs === null) {
    return <p role="alert" className="m-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">履歴を読み込めませんでした。時間をおいてページを開き直してください。</p>
  }
  if (logs.length === 0) {
    return <p className="px-4 py-4 text-sm text-gray-400 text-center">履歴はありません</p>
  }
  return (
    <ul className="divide-y divide-gray-100">
      {logs.map(log => (
        <li key={log.id} className="px-4 py-3 space-y-1">
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 text-sm font-medium text-gray-800">
              {ACTION_LABELS[log.action] ?? log.action}
              {showTarget && log.target_name && <span className="block text-xs font-normal text-gray-500">対象：{log.target_name}</span>}
            </p>
            <div className="shrink-0 text-right">
              <p className="text-xs font-medium text-gray-700">{log.actor_name}</p>
              <p className="text-xs text-gray-400">{formatTime(log.acted_at)}</p>
            </div>
          </div>
          {log.changes.map(c => (
            <p key={c.label} className="text-xs text-gray-600 break-words">
              {c.label}：{c.before === undefined ? '変更しました' : `${c.before} → ${c.after}`}
            </p>
          ))}
        </li>
      ))}
    </ul>
  )
}
