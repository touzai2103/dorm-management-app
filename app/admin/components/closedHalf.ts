// 食事の一覧表で、朝・夕の片方だけ閉寮のマスの背景。閉まる側の半分を、マスの端から端まで灰色に塗る
// （1日じゅう閉寮のマスと同じ灰色。未申告の色 bg-amber-200 の上にも重ねられる）
export function closedHalfClass(breakfastClosed: boolean, dinnerClosed: boolean): string {
  if (breakfastClosed) return 'bg-[linear-gradient(to_right,var(--color-gray-200)_50%,transparent_50%)]'
  if (dinnerClosed) return 'bg-[linear-gradient(to_left,var(--color-gray-200)_50%,transparent_50%)]'
  return ''
}
