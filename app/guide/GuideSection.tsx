// 使い方ガイドの1項目。長いスクロールにならないよう見出しだけを並べ、押すと説明が開く
export function GuideSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group bg-white">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-3 hover:bg-gray-50 active:bg-gray-200 transition-colors duration-100 [&::-webkit-details-marker]:hidden">
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true" className="h-4 w-4 shrink-0 text-gray-400 transition-transform duration-200 group-open:rotate-90">
          <path strokeLinecap="round" strokeLinejoin="round" d="m7.5 4.5 5.5 5.5-5.5 5.5" />
        </svg>
        <h3 className="text-sm font-bold text-gray-800">{title}</h3>
      </summary>
      <div className="space-y-3 px-5 pb-5 pt-1">{children}</div>
    </details>
  )
}

// 項目のまとまり。見出しの一覧が目次の代わりになる
export function GuideGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 px-1 text-xs font-bold text-gray-700">{title}</h2>
      <div className="divide-y divide-gray-200 overflow-hidden rounded-2xl bg-white shadow-sm">{children}</div>
    </section>
  )
}
