import BackLink from '@/app/components/BackLink'

export default function Loading() {
  return (
    <div className="min-h-screen bg-[#a9b4ba]">
      <div className="max-w-lg mx-auto">
        <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
          <BackLink href="/" />
          <h1 className="text-base font-bold text-gray-900">当直の記録</h1>
        </header>
        <div className="p-4 space-y-4" aria-busy="true">
          <p className="text-center text-sm text-gray-700">読み込んでいます…</p>
          <div className="h-16 rounded-xl bg-white shadow-sm animate-pulse" />
          <div className="h-96 rounded-xl bg-white shadow-sm animate-pulse" />
        </div>
      </div>
    </div>
  )
}
