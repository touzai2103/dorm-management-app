// 閉寮で止まっている食事。トグルの代わりに、同じ場所に少し大きく灰色で出す（押せない）
export default function ClosedMeal({ label }: { label: string }) {
  return (
    <div className="w-12 flex flex-col items-center gap-1" aria-label={`${label}は閉寮のためありません`}>
      <span className="text-xs text-gray-500">{label}</span>
      <span className="w-14 h-7 -my-0.5 shrink-0 rounded-lg bg-gray-300/70 text-gray-700 text-xs font-medium flex items-center justify-center">閉寮</span>
      <span className="text-xs" aria-hidden="true">&nbsp;</span>
    </div>
  )
}
