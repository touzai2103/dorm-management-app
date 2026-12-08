import type { DaySummary } from '@/utils/bento/daySummary'

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

function dateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${m}月${d}日（${weekday}）`
}

// 今日の弁当のまとめ：メニューごとに合計の個数と、注文した生徒の名前を並べる
export default function TodaySummaryPanel({ date, summary }: { date: string; summary: DaySummary }) {
  return (
    <section className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="bg-gray-50 border-b border-gray-100 px-4 py-3 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-bold text-gray-700">
          今日の弁当<span className="ml-1.5 text-xs font-normal text-gray-500">{dateLabel(date)}</span>
        </h2>
        {summary.menus.length > 0 && (
          <p className="text-xs text-gray-500 shrink-0">
            合計 <span className="text-base font-bold text-orange-700">{summary.totalQuantity}</span> 個・{summary.studentCount}人
          </p>
        )}
      </div>

      {summary.menus.length === 0 ? (
        <p className="px-4 py-4 text-sm text-gray-500">今日の弁当の注文はありません。</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {summary.menus.map(m => (
            <li key={m.menuId} className="px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium text-gray-800 min-w-0">{m.name}</p>
                <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-0.5 text-sm font-bold text-orange-700">
                  {m.total}個
                </span>
              </div>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {m.students.map((s, i) => (
                  <li key={i} className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                    {s.name}
                    {s.quantity > 1 && <span className="ml-1 font-bold text-orange-700">×{s.quantity}</span>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
