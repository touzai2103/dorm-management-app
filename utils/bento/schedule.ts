// 弁当注文の受付時間と対象日（日本時間）。
// AppSheet「生徒用弁当注文フォーム」と同じルール:
//   ・受付は毎日 18:00〜24:00（日本時間）
//   ・注文できるのは常に翌日分だけ
// サーバー・クライアントのどちらからも使える（Node 専用 API を使わない）。

export const ORDER_OPEN_HOUR_JST = 18

const JST_OFFSET_MS = 9 * 60 * 60 * 1000

function jstParts(now: Date) {
  const jst = new Date(now.getTime() + JST_OFFSET_MS)
  return { y: jst.getUTCFullYear(), m: jst.getUTCMonth() + 1, d: jst.getUTCDate(), hour: jst.getUTCHours() }
}

function toDateStr(y: number, m: number, d: number): string {
  return new Date(Date.UTC(y, m - 1, d)).toISOString().split('T')[0]
}

export function jstToday(now: Date = new Date()): string {
  const { y, m, d } = jstParts(now)
  return toDateStr(y, m, d)
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  return toDateStr(y, m, d + days)
}

// 注文対象日（常に翌日）
export function bentoTargetDate(now: Date = new Date()): string {
  return addDays(jstToday(now), 1)
}

export function isBentoOrderOpen(now: Date = new Date()): boolean {
  // 動作確認用：手元の開発サーバー（npm run dev）で .env.local に BENTO_DEV_ALWAYS_OPEN=true があるときだけ、
  // 時間に関係なく受け付ける。本番・プレビュー環境（NODE_ENV=production）では効かない
  if (process.env.NODE_ENV === 'development' && process.env.BENTO_DEV_ALWAYS_OPEN === 'true') return true
  return jstParts(now).hour >= ORDER_OPEN_HOUR_JST
}

// 入学年度から学年を求める（4月始まり）。AppSheet の「学年」と同じ考え方
export function gradeFromEnrollmentYear(enrollmentYear: number | null, now: Date = new Date()): number | null {
  if (enrollmentYear === null) return null
  const { y, m } = jstParts(now)
  const academicYear = m >= 4 ? y : y - 1
  return academicYear - enrollmentYear + 1
}

// 次に受付が始まる（18:00 JST）か、受付が終わる（24:00 JST）までのミリ秒。画面の自動更新に使う
export function msUntilNextBentoBoundary(now: Date = new Date()): number {
  const jstNow = now.getTime() + JST_OFFSET_MS
  const dayStart = Math.floor(jstNow / 86_400_000) * 86_400_000
  const openAt = dayStart + ORDER_OPEN_HOUR_JST * 60 * 60 * 1000
  const next = jstNow < openAt ? openAt : dayStart + 86_400_000
  return next - jstNow
}
