import Link from 'next/link'

export type AdminTab = 'meals' | 'bento' | 'duty' | 'settings'
export type AdminBadges = { unsentBento: number; pendingAdmins: number }

const TABS: { key: AdminTab; label: string; href: string }[] = [
  { key: 'meals', label: '食事', href: '/admin' },
  { key: 'bento', label: '弁当', href: '/admin/bento' },
  { key: 'duty', label: '当直', href: '/admin/duty' },
  { key: 'settings', label: '設定', href: '/admin/settings' },
]

function Badge({ count, color, label }: { count: number; color: string; label: string }) {
  return (
    <span className={`rounded-full px-1.5 min-w-5 text-center text-xs leading-5 font-medium text-white ${color}`} aria-label={`${label}${count}件`}>
      {count}
    </span>
  )
}

// 管理画面の4つのタブに共通のヘッダー。読み込み中の画面でも同じ形で出す（そのときは件数の印なし）
export default function AdminHeader({ active, badges }: { active: AdminTab; badges?: AdminBadges }) {
  return (
    // 上向きの影：端末によってヘッダーの上にすき間ができても、下を流れる行を見せない
    <header className="bg-[#ebe7df] border-b border-[#d5cfc7] sticky top-0 z-20 shadow-[0_-40px_0_#ebe7df]">
      <div className="px-4 pt-3 pb-1 flex items-center justify-between gap-3">
        <h1 className="text-base font-bold text-gray-900">寮の管理</h1>
        <Link
          href="/guide/staff"
          className="shrink-0 rounded-full border border-gray-400 px-3 py-1.5 text-xs text-gray-600 hover:border-gray-600 hover:text-gray-800 hover:bg-gray-100 active:scale-95 active:bg-gray-200 transition-all duration-100"
        >
          使い方ガイド
        </Link>
        {/* CSV出力（/api/admin/csv）は使われていないため休眠中。再開するときはここにボタンを戻す */}
      </div>
      <nav aria-label="管理画面の切り替え" className="flex md:max-w-xl">
        {TABS.map(tab => {
          const selected = tab.key === active
          return (
            <Link
              key={tab.key}
              href={tab.href}
              aria-current={selected ? 'page' : undefined}
              className={`flex-1 flex items-center justify-center gap-1.5 border-b-[3px] py-2.5 text-sm transition-colors duration-100 active:bg-black/10 ${
                selected ? 'border-blue-600 font-bold text-blue-700' : 'border-transparent text-gray-600 hover:bg-black/5 hover:text-gray-800'
              }`}
            >
              {tab.label}
              {tab.key === 'bento' && !!badges?.unsentBento && <Badge count={badges.unsentBento} color="bg-red-600" label="送信失敗" />}
              {tab.key === 'settings' && !!badges?.pendingAdmins && <Badge count={badges.pendingAdmins} color="bg-amber-500" label="承認待ち" />}
            </Link>
          )
        })}
      </nav>
    </header>
  )
}
