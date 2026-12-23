// AppSheet（弁当受注管理アプリ）の元スプレッドシートを読み書きするサーバー専用ユーティリティ。
// クライアントコンポーネントから import しないこと（サービスアカウントの鍵を使うため）。
//
// 書き込みについての注意（フェーズ0の検証結果）:
//   spreadsheets.values.append() は対象シートで書き込み列がずれる不具合がある。
//   書き込むときは必ず行数を数えて次の行番号を求め、範囲を明示して values.update() を使うこと。

// googleapis（Googleの全サービスの詰め合わせ）ではなく、スプレッドシートだけを切り出した部品を使う。
// 詰め合わせは読み込むだけで時間がかかり、サーバーが休んだあとの最初の表示が遅くなるため。
// Gmail・ドライブなどが必要になったら @googleapis/gmail・@googleapis/drive を足す
import { auth as googleAuth, sheets, sheets_v4 } from '@googleapis/sheets'

const SCOPES = ['https://www.googleapis.com/auth/spreadsheets']

// ---- 回数の上限に当たったときのやり直し ----
// Google Sheets API は、このアプリ全体（サービスアカウント1つ）で読み取り・書き込みとも1分あたり60回まで。
// 18時の受付開始直後に注文が集中して上限に当たる（429）と、すぐには失敗にせず、間をあけてやり直す。
//   ・429 は「実行されずに断られた」ので、書き込みでもやり直してよい
//   ・サーバー側の不調（5xx）や通信の失敗は、読み取りだけやり直す（書き込みは実行済みかもしれず、二重に書くおそれがあるため）
// 待ち時間は 2・5・10・20 秒（合計 約37秒）に、ばらつき（最大1秒）を足す。同時に断られた注文が一斉にやり直して、また当たるのを避ける
const RETRY_WAITS_MS = [2000, 5000, 10000, 20000]

type RetryableError = {
  config?: { method?: string; retryConfig?: { currentRetryAttempt?: number } }
  response?: { status?: number }
}

function shouldRetrySheetsRequest(err: RetryableError): boolean {
  const attempt = err.config?.retryConfig?.currentRetryAttempt ?? 0
  if (attempt >= RETRY_WAITS_MS.length) return false
  const status = err.response?.status
  if (status === 429) return true
  const isRead = (err.config?.method ?? 'GET').toUpperCase() === 'GET'
  return isRead && (status === undefined || status >= 500)
}

export const RETRY_CONFIG = {
  retry: RETRY_WAITS_MS.length,
  noResponseRetries: RETRY_WAITS_MS.length,
  shouldRetry: (err: RetryableError) => shouldRetrySheetsRequest(err),
  retryBackoff: (err: RetryableError) => {
    // 待つ前に回数が1つ増えているので、1回目のやり直しは 1 になっている
    const attempt = (err.config?.retryConfig?.currentRetryAttempt ?? 1) - 1
    const wait = RETRY_WAITS_MS[Math.max(0, Math.min(attempt, RETRY_WAITS_MS.length - 1))] + Math.random() * 1000
    return new Promise<void>(resolve => setTimeout(resolve, wait))
  },
}

let cachedSheets: sheets_v4.Sheets | null = null

export function getSheetsClient(): sheets_v4.Sheets {
  if (cachedSheets) return cachedSheets

  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY
  if (!raw) throw new Error('GOOGLE_SERVICE_ACCOUNT_KEY が設定されていません')

  const key = JSON.parse(raw) as { client_email: string; private_key: string }
  const auth = new googleAuth.JWT({
    email: key.client_email,
    key: key.private_key,
    scopes: SCOPES,
  })

  cachedSheets = sheets({ version: 'v4', auth, retry: true, retryConfig: RETRY_CONFIG })
  return cachedSheets
}

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} が設定されていません`)
  return value
}

// 1行目を見出しとして、各行を { 見出し: 値 } のオブジェクトにして返す
export async function readSheetRows(
  spreadsheetId: string,
  sheetName: string,
): Promise<Record<string, string>[]> {
  const res = await getSheetsClient().spreadsheets.values.get({
    spreadsheetId,
    range: `'${sheetName}'`,
  })
  const [header, ...rows] = res.data.values ?? []
  if (!header) return []

  return rows
    .filter(row => row.some(cell => String(cell ?? '').trim() !== ''))
    .map(row =>
      Object.fromEntries(header.map((key, i) => [String(key), String(row[i] ?? '').trim()])),
    )
}

function isTrue(value: string): boolean {
  return value.toUpperCase() === 'TRUE'
}

function toInt(value: string): number | null {
  const n = Number(value.replace(/[,¥円\s]/g, ''))
  return value !== '' && Number.isFinite(n) ? Math.round(n) : null
}

// ---- 生徒 ----

export type AppSheetStudent = {
  id: string // ID生徒
  clubId: string // ID部活
  roomId: string // ID部屋
  name: string // 名前
  furigana: string // ふりがな
  dormitory: string // 所属寮
  enrollmentYear: number | null // 入学年度
  phone: string // 電話番号
  isEnrolled: boolean // 在籍フラグ
  hasNoArrears: boolean // 滞納フラグ（TRUE＝滞納なし。AppSheet側の命名どおり）
}

export async function fetchAppSheetStudents(): Promise<AppSheetStudent[]> {
  const rows = await readSheetRows(requireEnv('APPSHEET_SHEET_ID_STUDENTS'), '生徒')
  return rows
    .filter(r => r['ID生徒'])
    .map(r => ({
      id: r['ID生徒'],
      clubId: r['ID部活'],
      roomId: r['ID部屋'] ?? '',
      name: r['名前'],
      furigana: r['ふりがな'],
      dormitory: r['所属寮'],
      enrollmentYear: toInt(r['入学年度']),
      phone: r['電話番号'],
      isEnrolled: isTrue(r['在籍フラグ']),
      hasNoArrears: isTrue(r['滞納フラグ']),
    }))
}

// ---- 部屋 ----

export type AppSheetRoom = {
  id: string // ID部屋
  building: string // 建物名（女子寮・コーポUM・コーポ二本木）
  number: string // 部屋番号
}

export async function fetchAppSheetRooms(): Promise<AppSheetRoom[]> {
  const rows = await readSheetRows(requireEnv('APPSHEET_SHEET_ID_ROOMS'), '部屋')
  return rows
    .filter(r => r['ID部屋'])
    .map(r => ({ id: r['ID部屋'], building: r['建物名'] ?? '', number: r['部屋番号'] ?? '' }))
}

// ---- 部活 ----

export type AppSheetClub = {
  id: string // ID部活
  name: string // 部活名
}

export async function fetchAppSheetClubs(): Promise<AppSheetClub[]> {
  const rows = await readSheetRows(requireEnv('APPSHEET_SHEET_ID_CLUBS'), '部活')
  return rows
    .filter(r => r['ID部活'])
    .map(r => ({ id: r['ID部活'], name: r['部活名'] }))
}

// ---- メニュー ----

export type AppSheetMenuItem = {
  id: string // IDメニュー
  name: string // メニュー名
  studentPrice: number | null // 生徒用単価
  isForStudents: boolean // 生徒用フラグ（TRUEのものだけ生徒画面に出す）
  image: string // 画像（AppSheetが保存したファイルパス）
}

export async function fetchAppSheetMenu(): Promise<AppSheetMenuItem[]> {
  const rows = await readSheetRows(requireEnv('APPSHEET_SHEET_ID_MENU'), 'メニュー')
  return rows
    .filter(r => r['IDメニュー'])
    .map(r => ({
      id: r['IDメニュー'],
      name: r['メニュー名'],
      studentPrice: toInt(r['生徒用単価']),
      isForStudents: isTrue(r['生徒用フラグ']),
      image: r['画像'],
    }))
}

// 生徒画面に表示できるメニュー（生徒用フラグがTRUEで、生徒用単価が入っているもの）
export async function fetchStudentMenu(): Promise<AppSheetMenuItem[]> {
  const menu = await fetchAppSheetMenu()
  return menu.filter(m => m.isForStudents && m.studentPrice !== null)
}

// ---- 祝日 ----

// 祝日は年に数回しか変わらないため、6時間はサーバーのメモリに覚えておく
const HOLIDAY_CACHE_MS = 6 * 60 * 60 * 1000
let holidayCache: { at: number; dates: Set<string> } | null = null

// 祝日シートの日付（'YYYY-MM-DD'）の集合
export async function fetchHolidayDates(): Promise<Set<string>> {
  if (holidayCache && Date.now() - holidayCache.at < HOLIDAY_CACHE_MS) return holidayCache.dates
  const rows = await readSheetRows(requireEnv('APPSHEET_SHEET_ID_HOLIDAYS'), '祝日')
  const dates = new Set(
    rows
      .map(r => r['日付'].match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/))
      .filter((m): m is RegExpMatchArray => !!m)
      .map(([, y, m, d]) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`),
  )
  holidayCache = { at: Date.now(), dates }
  return dates
}

// ---- 書き込みに使うサービスアカウント ----

// AppSheet の「作成者」「編集者」に記録するメールアドレス（寮アプリからの注文の目印にもなる）
export function serviceAccountEmail(): string {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY
  if (!raw) throw new Error('GOOGLE_SERVICE_ACCOUNT_KEY が設定されていません')
  return (JSON.parse(raw) as { client_email: string }).client_email
}

// ---- 読み取り回数を減らすための短時間キャッシュ ----
// Google Sheets API の読み取りは1分あたり60回まで。18時の受付開始直後に注文が集中しても上限に届かないよう、
// すぐには変わらない名簿・部活・メニュー名は少しの間サーバーのメモリに覚えておく。

export function cached<T>(ttlMs: number, load: () => Promise<T>): () => Promise<T> {
  let entry: { at: number; value: Promise<T> } | null = null
  return () => {
    if (entry && Date.now() - entry.at < ttlMs) return entry.value
    const value = load()
    entry = { at: Date.now(), value }
    // 失敗した結果は覚えない
    value.catch(() => { if (entry?.value === value) entry = null })
    return value
  }
}

// 注文の受付で使う読み取り用。覚えている時間を過ぎたら読み直すが、waitMs 待っても読めない（上限に当たってやり直し中など）ときは、
// 前に読めた内容を返して先に進む（読み直しはそのまま続け、読めたら次から使う）。
// 生徒が「注文する」を押したとき、スプレッドシートが混んでいても待たせず、失敗させないため。
// まだ一度も読めていない（サーバーが起きた直後など）ときだけは、読めるまで待つ
export function cachedWithFallback<T>(ttlMs: number, waitMs: number, load: () => Promise<T>): () => Promise<T> {
  let lastGood: { at: number; value: T } | null = null
  let inFlight: Promise<T> | null = null
  function refresh(): Promise<T> {
    if (!inFlight) {
      inFlight = load()
        .then(value => { lastGood = { at: Date.now(), value }; return value })
        .finally(() => { inFlight = null })
    }
    return inFlight
  }
  return async () => {
    if (lastGood && Date.now() - lastGood.at < ttlMs) return lastGood.value
    const fresh = refresh()
    if (!lastGood) return fresh
    const fallback = lastGood.value
    fresh.catch(() => {}) // 待つのをやめたあとの失敗で、処理が止まらないようにする
    const timeout = new Promise<T>(resolve => setTimeout(() => resolve(fallback), waitMs))
    return Promise.race([fresh.catch(() => fallback), timeout])
  }
}

// 受付で待つのは最大4秒
export const ORDER_CHECK_WAIT_MS = 4000

export const fetchAppSheetStudentsCached = cachedWithFallback(60 * 1000, ORDER_CHECK_WAIT_MS, fetchAppSheetStudents)
export const fetchAppSheetClubsCached = cached(10 * 60 * 1000, fetchAppSheetClubs)
// 弁当の画面でも使う。混んで読めないときも待たせないよう、前に読めた内容を出す
export const fetchAppSheetMenuCached = cachedWithFallback(60 * 1000, ORDER_CHECK_WAIT_MS, fetchAppSheetMenu)

// 注文を受け付ける直前のメニューの有効確認用（app/actions/bentoOrder.ts）。
// 受付開始直後に注文が集中しても、サーバー1台あたり20秒に1回しか読まない。止めたメニューが反映されるまで最大20秒かかる
export const fetchStudentMenuForOrder = cachedWithFallback(20 * 1000, ORDER_CHECK_WAIT_MS, fetchStudentMenu)
