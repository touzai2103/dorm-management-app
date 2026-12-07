// 【開発用DB専用】AppSheet（複製）の在籍生徒を、開発用Supabaseの students にコピーする。
// コピーするのは 氏名・ふりがな・寮・入学年度 のみ。appsheet_id は入れない（紐づけ処理の動作確認のため）。
// 同じ氏名＋ふりがなの生徒がすでにいる場合は追加しない。
//
// 使い方（プロジェクトのルートで実行。.env.local の接続先を使う）:
//   確認のみ: node --experimental-strip-types scripts/dev-seed-students-from-appsheet.mjs
//   書き込み: node --experimental-strip-types scripts/dev-seed-students-from-appsheet.mjs --write --project-ref=<開発用プロジェクトのref>
//
// --project-ref が .env.local の NEXT_PUBLIC_SUPABASE_URL と一致しないと書き込まない（本番DBへの誤書き込み防止）。

import fs from 'fs'
import path from 'path'

const root = process.cwd()
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/)
  if (!m) continue
  let v = m[2]
  if (/^['"]/.test(v)) v = v.slice(1, -1)
  process.env[m[1]] = v
}

const args = process.argv.slice(2)
const write = args.includes('--write')
const projectRef = args.find(a => a.startsWith('--project-ref='))?.split('=')[1]
const actualRef = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host.split('.')[0]

if (write && projectRef !== actualRef) {
  console.error(`中止: --project-ref (${projectRef ?? '未指定'}) が接続先 (${actualRef}) と一致しません`)
  process.exit(1)
}

const { createClient } = await import(path.join(root, 'node_modules/@supabase/supabase-js/dist/index.mjs'))
const { fetchAppSheetStudents } = await import(path.join(root, 'utils/appsheet/client.ts'))

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

const normalize = v => (v ?? '').normalize('NFKC').replace(/\s+/g, '')

const [{ data: existing, error }, appsheet] = await Promise.all([
  admin.from('students').select('name, furigana'),
  fetchAppSheetStudents(),
])
if (error) throw error

const existingKeys = new Set(existing.map(s => `${normalize(s.name)}|${normalize(s.furigana)}`))
const toInsert = appsheet
  .filter(s => s.isEnrolled)
  .filter(s => !existingKeys.has(`${normalize(s.name)}|${normalize(s.furigana)}`))
  .map(s => ({
    name: s.name,
    furigana: s.furigana,
    dormitory: s.dormitory || null,
    enrollment_year: s.enrollmentYear,
    is_enrolled: true,
  }))

console.log(`接続先: ${actualRef}`)
console.log(`既存の生徒: ${existing.length}人 / 追加予定: ${toInsert.length}人`)

if (!write) {
  console.log('確認のみで終了しました（書き込むには --write --project-ref=... を付けてください）')
  process.exit(0)
}

if (toInsert.length > 0) {
  const { error: insertError } = await admin.from('students').insert(toInsert)
  if (insertError) throw insertError
}
console.log(`${toInsert.length}人を追加しました`)
