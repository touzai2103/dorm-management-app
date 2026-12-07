import Link from 'next/link'

// 押した瞬間に画面を切り替えて、読み込み中であることを伝える（名簿の照合の欄は、ページが出た後に遅れて表示される）
export default function Loading() {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
        <Link href="/admin" className="text-sm text-gray-600 hover:text-gray-900">← 戻る</Link>
        <h1 className="text-sm font-bold text-gray-800">弁当注文の管理</h1>
      </header>
      <main className="px-4 py-6 max-w-3xl mx-auto space-y-6" aria-busy="true">
        <p className="text-center text-sm text-gray-500">読み込んでいます…</p>
        {[0, 1, 2].map(i => (
          <div key={i} className="h-28 rounded-xl bg-white shadow-sm animate-pulse" />
        ))}
      </main>
    </div>
  )
}
