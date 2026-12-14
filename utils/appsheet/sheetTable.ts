// AppSheet の元スプレッドシートを「行番号つきの表」として読み書きする。サーバー専用。
//
// 書き込みの決まり（フェーズ0の検証結果より）:
//   ・values.append() は列がずれる不具合があるため使わない
//   ・行を足すときは、最後の行の下に insertDimension で空行を差し込んでから、範囲を明示して values.update() で書く。
//     差し込みにしておけば、読み込んだあとに AppSheet が同じ位置へ行を足していても上書きせずに済む
//   ・更新・削除の直前には、その行のID（A列）が想定どおりかを読み直して確かめる

import type { sheets_v4 } from '@googleapis/sheets'
import { getSheetsClient } from './client'

export type SheetTable = {
  spreadsheetId: string
  sheetName: string
  sheetGid: number
  header: string[]
  // rows[i] はシートの (i + 2) 行目（1行目は見出し）
  rows: Record<string, string>[]
}

export type CellValue = string | number | boolean | null

function columnLetter(index: number): string {
  let n = index + 1
  let s = ''
  while (n > 0) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

// 文字列はそのまま文字として書く（'2026/12' が日付に、'1e512345' が数値に化けないよう先頭に ' を付ける）。
// 日付・日時は Date 型で書けるよう、呼び出し側で toSheetDate / toSheetDateTime を通した値を渡し、raw: true にする
function encode(value: CellValue | { raw: string }): string | number | boolean {
  if (value === null) return ''
  if (typeof value === 'object') return value.raw
  if (typeof value === 'string') return value === '' ? '' : `'${value}`
  return value
}

// Google Sheets API の読み取りは1分あたり60回までのため、変わらない情報（シートの内部ID）は覚えておく
const gidCache = new Map<string, number>()

async function sheetGid(spreadsheetId: string, sheetName: string): Promise<number> {
  const key = `${spreadsheetId}|${sheetName}`
  const cached = gidCache.get(key)
  if (cached !== undefined) return cached
  const meta = await getSheetsClient().spreadsheets.get({ spreadsheetId, fields: 'sheets.properties' })
  const sheet = meta.data.sheets?.find(s => s.properties?.title === sheetName)
  const gid = sheet?.properties?.sheetId
  if (gid === undefined || gid === null) throw new Error(`シート「${sheetName}」が見つかりません`)
  gidCache.set(key, gid)
  return gid
}

export async function readTable(spreadsheetId: string, sheetName: string): Promise<SheetTable> {
  const [gid, values] = await Promise.all([
    sheetGid(spreadsheetId, sheetName),
    getSheetsClient().spreadsheets.values.get({ spreadsheetId, range: `'${sheetName}'` }),
  ])
  const [header = [], ...rows] = values.data.values ?? []
  const headerStrings = header.map(h => String(h))
  return {
    spreadsheetId,
    sheetName,
    sheetGid: gid,
    header: headerStrings,
    rows: rows.map(row =>
      Object.fromEntries(headerStrings.map((key, i) => [key, String(row[i] ?? '').trim()])),
    ),
  }
}

export function requireColumns(table: SheetTable, columns: string[]) {
  const missing = columns.filter(c => !table.header.includes(c))
  if (missing.length > 0) {
    throw new Error(`「${table.sheetName}」シートに必要な列がありません: ${missing.join(', ')}（AppSheet側で列名が変わった可能性があります）`)
  }
}

function buildRow(table: SheetTable, values: Record<string, CellValue | { raw: string }>) {
  const lastIndex = Math.max(...Object.keys(values).map(k => table.header.indexOf(k)))
  return Array.from({ length: lastIndex + 1 }, (_, i) => {
    const key = table.header[i]
    return key in values ? encode(values[key]) : null
  })
}

function rowsToUpdate(
  table: SheetTable,
  rowNumber: number,
  values: Record<string, CellValue | { raw: string }>,
): sheets_v4.Schema$ValueRange[] {
  // 指定した列だけを書く（他の列＝AppSheetが管理する列には触れない）
  return Object.entries(values).map(([key, value]) => {
    const col = columnLetter(table.header.indexOf(key))
    return { range: `'${table.sheetName}'!${col}${rowNumber}`, values: [[encode(value)]] }
  })
}

// 指定した行のA列（行ID）が、読み込んだときのままかを1回の読み取りでまとめて確かめる。
// 読み込んだあとに AppSheet 側で行の追加・削除があって位置がずれていたら、書き込まずに中止する
export async function verifyRows(table: SheetTable, rowIndexes: number[]) {
  const unique = [...new Set(rowIndexes)]
  if (unique.length === 0) return
  const res = await getSheetsClient().spreadsheets.values.batchGet({
    spreadsheetId: table.spreadsheetId,
    ranges: unique.map(i => `'${table.sheetName}'!A${i + 2}`),
  })
  unique.forEach((rowIndex, k) => {
    const actual = String(res.data.valueRanges?.[k]?.values?.[0]?.[0] ?? '').trim()
    if (actual !== table.rows[rowIndex][table.header[0]]) {
      throw new Error(`「${table.sheetName}」の行の位置が変わったため書き込みを中止しました（再送で直ります）`)
    }
  })
}

export function rowIndexesWhere(table: SheetTable, column: string, values: string[]): number[] {
  return table.rows.flatMap((r, i) => (values.includes(r[column]) ? [i] : []))
}

// 最後の行の下に1行差し込んで書く。書いた行番号を返す
export async function insertRow(
  table: SheetTable,
  values: Record<string, CellValue | { raw: string }>,
): Promise<number> {
  const sheets = getSheetsClient()
  const rowNumber = table.rows.length + 2
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: table.spreadsheetId,
    requestBody: {
      requests: [{
        insertDimension: {
          range: { sheetId: table.sheetGid, dimension: 'ROWS', startIndex: rowNumber - 1, endIndex: rowNumber },
          inheritFromBefore: true,
        },
      }],
    },
  })
  const row = buildRow(table, values)
  await sheets.spreadsheets.values.update({
    spreadsheetId: table.spreadsheetId,
    range: `'${table.sheetName}'!A${rowNumber}:${columnLetter(row.length - 1)}${rowNumber}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [row] },
  })
  // 書いた行を手元の表にも反映しておく（続けて別の行を足すときの行番号のため）
  table.rows.push(
    Object.fromEntries(table.header.map((key, i) => [key, String(row[i] ?? '').replace(/^'/, '')])),
  )
  return rowNumber
}

// id 列の値が expectedId の行の、指定した列だけを書き換える。
// verified: 呼び出し側ですでに verifyRows 済みなら true（読み取り回数を減らすため）
export async function updateRowById(
  table: SheetTable,
  idColumn: string,
  expectedId: string,
  values: Record<string, CellValue | { raw: string }>,
  { verified = false }: { verified?: boolean } = {},
) {
  const index = table.rows.findIndex(r => r[idColumn] === expectedId)
  if (index < 0) throw new Error(`「${table.sheetName}」に ${expectedId} の行がありません`)
  const rowNumber = index + 2
  if (!verified) await verifyRows(table, [index])
  await getSheetsClient().spreadsheets.values.batchUpdate({
    spreadsheetId: table.spreadsheetId,
    requestBody: { valueInputOption: 'USER_ENTERED', data: rowsToUpdate(table, rowNumber, values) },
  })
}

// id 列の値が ids に含まれる行をすべて削除する（下の行から消して行番号のずれを防ぐ）
export async function deleteRowsById(
  table: SheetTable,
  idColumn: string,
  ids: string[],
  { verified = false }: { verified?: boolean } = {},
) {
  const indexes = rowIndexesWhere(table, idColumn, ids)
  const targets = indexes.map(i => ({ rowNumber: i + 2 })).sort((a, b) => b.rowNumber - a.rowNumber)
  if (targets.length === 0) return
  if (!verified) await verifyRows(table, indexes)
  await getSheetsClient().spreadsheets.batchUpdate({
    spreadsheetId: table.spreadsheetId,
    requestBody: {
      requests: targets.map(t => ({
        deleteDimension: {
          range: { sheetId: table.sheetGid, dimension: 'ROWS', startIndex: t.rowNumber - 1, endIndex: t.rowNumber },
        },
      })),
    },
  })
  for (const t of targets) table.rows.splice(t.rowNumber - 2, 1)
}

const JST_OFFSET_MS = 9 * 60 * 60 * 1000

// 'YYYY-MM-DD' → シートに日付として入る 'YYYY/MM/DD'
export function toSheetDate(dateStr: string): { raw: string } {
  return { raw: dateStr.replace(/-/g, '/') }
}

// シートに日時として入る 'YYYY/MM/DD H:mm:ss'（日本時間。AppSheet と同じ形）
export function toSheetDateTime(now: Date = new Date()): { raw: string } {
  const j = new Date(now.getTime() + JST_OFFSET_MS)
  const p = (n: number) => String(n).padStart(2, '0')
  return {
    raw: `${j.getUTCFullYear()}/${p(j.getUTCMonth() + 1)}/${p(j.getUTCDate())} ${j.getUTCHours()}:${p(j.getUTCMinutes())}:${p(j.getUTCSeconds())}`,
  }
}

// AppSheet 形式の8桁のID（例: 3bbf23f9）。既存のIDと重ならないものを作る
export function newAppSheetId(existing: Set<string>): string {
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(4))
    const id = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('')
    // 数字だけ・指数表記に見えるIDは避ける（シートで数値として扱われるのを防ぐ）
    if (!existing.has(id) && /[a-f]/.test(id) && !/^\d+e\d+$/.test(id)) return id
  }
}
