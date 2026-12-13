import BackLink from '@/app/components/BackLink'
import { bentoTargetDate } from '@/utils/bento/schedule'

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

function formatDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dow = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${m}/${d}(${dow})`
}

// 「弁当を注文する」を押した瞬間に画面を切り替えて、読み込み中であることを伝える
// （メニュー・注文履歴は弁当注文アプリから読むため、表示まで1〜2秒かかることがある）
export default function Loading() {
  return (
    <div className="min-h-screen bg-[#a9b4ba]">
      <div className="max-w-lg mx-auto">
        <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
          <BackLink href="/" />
          <h1 className="text-base font-bold text-gray-900 flex-1">昼食（弁当）の注文</h1>
        </header>

        <main className="px-4 py-4 space-y-5" aria-busy="true">
          <div>
            <div className="text-xs text-gray-700">お届け日</div>
            <div className="text-2xl font-bold text-gray-900">{formatDate(bentoTargetDate())}</div>
            <p className="text-xs text-gray-700 mt-1">受付は前日の18時から24時までです。</p>
          </div>
          <p className="text-center text-sm text-gray-700">メニューを読み込んでいます…</p>
          <div className="space-y-2">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="h-16 rounded-xl bg-white shadow-sm animate-pulse" />
            ))}
          </div>
          <div className="h-28 rounded-xl bg-white shadow-sm animate-pulse" />
        </main>
      </div>
    </div>
  )
}
