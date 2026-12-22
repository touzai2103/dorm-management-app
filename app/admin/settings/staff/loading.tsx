import BackLink from '@/app/components/BackLink'

export default function Loading() {
  return (
    <div className="min-h-screen bg-[#a9b4ba]">
      <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
        <BackLink href="/admin/settings" label="設定" />
        <h1 className="text-base font-bold text-gray-900">管理者と閲覧者</h1>
      </header>
      <main className="px-4 py-6 max-w-3xl mx-auto space-y-6" aria-busy="true">
        <p className="text-center text-sm text-gray-700">読み込んでいます…</p>
        {[0, 1, 2].map(i => (
          <div key={i} className="h-28 rounded-xl bg-white shadow-sm animate-pulse" />
        ))}
      </main>
    </div>
  )
}
