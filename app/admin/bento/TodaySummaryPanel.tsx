import type { DaySummary } from '@/utils/bento/daySummary'

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

function dateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${m}月${d}日（${weekday}）`
}

// 今日の弁当のまとめ：メニューごとに合計の個数を出し、押すと注文した生徒の名前が開く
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
            <li key={m.menuId}>
              {/* 名前は省略せずに載せ、メニューごとに折りたたむ（押すと注文した生徒が開く） */}
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-gray-50 active:bg-gray-100 transition-colors [&::-webkit-details-marker]:hidden">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-gray-400 transition-transform duration-200 group-open:rotate-90"
                  >
                    <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.168 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z" clipRule="evenodd" />
                  </svg>
                  <span className="min-w-0 flex-1 text-lg font-medium text-gray-800">{m.name}</span>
                  <span className="shrink-0 text-xs text-gray-500">{m.students.length}人</span>
                  <span className="shrink-0 rounded-full bg-orange-50 px-3 py-0.5 text-lg font-bold text-orange-700">
                    {m.total}個
                  </span>
                </summary>
                <ul className="flex flex-wrap gap-1.5 px-4 pb-3 pl-11">
                  {m.students.map((s, i) => (
                    <li key={i} className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                      {s.name}
                      {s.quantity > 1 && <span className="ml-1 font-bold text-orange-700">×{s.quantity}</span>}
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
