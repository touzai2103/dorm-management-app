import Link from 'next/link'

// 画面上部の「戻る」ボタン。どの画面でも同じ見た目にする（左向きの矢印＋文字）。
// 押したときに、背景の色が付いて少し縮むので、押したことが分かる。
// 押せる範囲を広げるため余白を付け、その分を左にずらして見た目の位置は変えない
export const BACK_BUTTON_CLASS =
  '-ml-2 shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-gray-400 ' +
  'hover:text-gray-700 hover:bg-black/5 active:scale-90 active:bg-black/10 active:text-gray-800 ' +
  'transition-all duration-100 select-none'

export const BackChevron = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4" aria-hidden="true">
    <path fillRule="evenodd" d="M11.78 5.22a.75.75 0 0 1 0 1.06L8.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06l-4.25-4.25a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" />
  </svg>
)

export default function BackLink({ href, label = '戻る', scroll }: { href: string; label?: string; scroll?: boolean }) {
  return (
    <Link href={href} scroll={scroll} className={BACK_BUTTON_CLASS}>
      <BackChevron />
      <span className="text-sm font-medium">{label}</span>
    </Link>
  )
}
