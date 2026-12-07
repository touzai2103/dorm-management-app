// 寮アプリの生徒（students）と AppSheet の生徒（生徒シート）の対応づけ。
//
// 照合の順番:
//   1. 電話番号（数字だけを比較）が一致し、お互いに候補が1人だけなら紐づける
//   2. 電話番号で一致しなければ、ふりがな（空白は無視）が一致し、お互いに候補が1人だけなら紐づける
//   それ以外（候補が複数、電話番号とふりがなが別の生徒を指す、どちらも一致しない）は管理者が判断する。
//
// サーバー専用（サービスロールの Supabase クライアントを受け取る）。

import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAppSheetStudents, type AppSheetStudent } from './client'
import { BENTO_TARGET_CLUB_FILTER } from '@/utils/bento/availability'

export type LocalStudent = {
  id: string
  name: string
  furigana: string | null
  phone: string | null
  dormitory: string | null
  enrollment_year: number | null
  appsheet_id: string | null
}

export type LinkMethod = 'phone' | 'furigana'

export type StudentLinkSummary = {
  // 自動で紐づけた（dryRun のときは紐づけ予定の）組
  linked: { local: LocalStudent; appsheet: AppSheetStudent; method: LinkMethod }[]
  // 候補が複数ある、または電話番号とふりがなが別の生徒を指していて、自動では決められなかった
  ambiguous: { local: LocalStudent; candidates: AppSheetStudent[] }[]
  // 一致する AppSheet の生徒がいない（寮アプリ側）
  unmatchedLocal: LocalStudent[]
  // どの寮アプリの生徒とも紐づいていない AppSheet の在籍生徒
  unmatchedAppSheet: AppSheetStudent[]
  // すでに紐づけ済みの寮アプリの生徒数（今回の自動紐づけ分は含まない）
  alreadyLinkedCount: number
  // 紐づけ先の AppSheet 生徒が在籍でなくなっている、または見つからない
  staleLinks: { local: LocalStudent; appsheet: AppSheetStudent | null }[]
}

// 電話番号: 全角・ハイフン・空白・メモ書きなどを除いて数字だけにする（+81 は 0 に直す）
export function normalizePhone(value: string | null | undefined): string {
  const digits = (value ?? '').normalize('NFKC').replace(/\D/g, '')
  return digits.startsWith('81') && digits.length >= 11 ? `0${digits.slice(2)}` : digits
}

// ふりがな: 全角・半角の違いと空白を無視し、カタカナはひらがなにそろえる
export function normalizeFurigana(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60))
}

function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    if (!key) continue
    map.set(key, [...(map.get(key) ?? []), item])
  }
  return map
}

export async function fetchLocalEnrolledStudents(admin: SupabaseClient): Promise<LocalStudent[]> {
  const { data, error } = await admin
    .from('students')
    .select('id, name, furigana, phone, dormitory, enrollment_year, appsheet_id')
    .eq('is_enrolled', true)
    // 先生は弁当の対象外なので照合しない（AppSheetの名簿にもいない）
    .or(BENTO_TARGET_CLUB_FILTER)
  if (error) throw new Error(`寮アプリの生徒の取得に失敗しました: ${error.message}`)
  return data ?? []
}

export function computeStudentLinks(
  locals: LocalStudent[],
  appsheetAll: AppSheetStudent[],
): StudentLinkSummary {
  const appsheetById = new Map(appsheetAll.map(s => [s.id, s]))
  const usedAppSheetIds = new Set(locals.map(l => l.appsheet_id).filter((id): id is string => !!id))

  const alreadyLinked = locals.filter(l => l.appsheet_id)
  const staleLinks = alreadyLinked
    .map(local => ({ local, appsheet: appsheetById.get(local.appsheet_id!) ?? null }))
    .filter(({ appsheet }) => !appsheet || !appsheet.isEnrolled)

  // 紐づけ候補になる AppSheet の生徒（在籍中かつ未使用）
  const available = appsheetAll.filter(s => s.isEnrolled && !usedAppSheetIds.has(s.id))
  const unlinkedLocals = locals.filter(l => !l.appsheet_id)

  const appsheetByPhone = groupBy(available, s => normalizePhone(s.phone))
  const appsheetByFurigana = groupBy(available, s => normalizeFurigana(s.furigana))
  const localsByPhone = groupBy(unlinkedLocals, l => normalizePhone(l.phone))
  const localsByFurigana = groupBy(unlinkedLocals, l => normalizeFurigana(l.furigana))

  const linked: StudentLinkSummary['linked'] = []
  const ambiguous: StudentLinkSummary['ambiguous'] = []
  const unmatchedLocal: LocalStudent[] = []
  const claimed = new Set<string>()

  // 1. 電話番号で照合
  const needFurigana: LocalStudent[] = []
  for (const local of unlinkedLocals) {
    const phone = normalizePhone(local.phone)
    const candidates = phone ? appsheetByPhone.get(phone) ?? [] : []
    if (candidates.length === 0) {
      needFurigana.push(local)
      continue
    }

    const sameLocals = localsByPhone.get(phone) ?? []
    if (candidates.length > 1 || sameLocals.length > 1) {
      ambiguous.push({ local, candidates })
      continue
    }

    // 電話番号の相手とは別の生徒に、ふりがながぴったり1人一致する場合は念のため管理者に確認してもらう
    const target = candidates[0]
    const furigana = normalizeFurigana(local.furigana)
    const furiganaCandidates = furigana ? appsheetByFurigana.get(furigana) ?? [] : []
    const conflicting =
      furiganaCandidates.length === 1 &&
      furiganaCandidates[0].id !== target.id &&
      normalizeFurigana(target.furigana) !== furigana
    if (conflicting) {
      ambiguous.push({ local, candidates: [target, furiganaCandidates[0]] })
      continue
    }

    linked.push({ local, appsheet: target, method: 'phone' })
    claimed.add(target.id)
  }

  // 2. 電話番号で一致しなかった生徒をふりがなで照合（電話番号で決まった相手は除く）
  for (const local of needFurigana) {
    const furigana = normalizeFurigana(local.furigana)
    const candidates = furigana
      ? (appsheetByFurigana.get(furigana) ?? []).filter(s => !claimed.has(s.id))
      : []
    const sameLocals = furigana
      ? (localsByFurigana.get(furigana) ?? []).filter(l => needFurigana.includes(l))
      : []

    if (candidates.length === 0) {
      unmatchedLocal.push(local)
    } else if (candidates.length === 1 && sameLocals.length === 1) {
      linked.push({ local, appsheet: candidates[0], method: 'furigana' })
      claimed.add(candidates[0].id)
    } else {
      ambiguous.push({ local, candidates })
    }
  }

  const unmatchedAppSheet = available.filter(s => !claimed.has(s.id))

  return {
    linked,
    ambiguous,
    unmatchedLocal,
    unmatchedAppSheet,
    alreadyLinkedCount: alreadyLinked.length,
    staleLinks,
  }
}

// AppSheet と寮アプリの生徒を照合し、dryRun でなければ一意に決まった組を students.appsheet_id に書き込む
export async function syncStudentLinks(
  admin: SupabaseClient,
  { dryRun }: { dryRun: boolean },
): Promise<StudentLinkSummary> {
  const [locals, appsheet] = await Promise.all([
    fetchLocalEnrolledStudents(admin),
    fetchAppSheetStudents(),
  ])
  const summary = computeStudentLinks(locals, appsheet)
  return dryRun ? summary : applyStudentLinks(admin, summary)
}

// 指定した1人の生徒だけを照合し、一意に決まれば紐づける（自己登録の直後などに使う）。
// 照合は全員分のデータで行う（同じ電話番号・ふりがなの人が他にいないか確かめるため）が、書き込むのはこの生徒だけ。
// 紐づけた場合は AppSheet の生徒ID、紐づけなかった場合は null を返す。
export async function linkStudentIfMatched(
  admin: SupabaseClient,
  studentId: string,
): Promise<string | null> {
  const summary = await syncStudentLinks(admin, { dryRun: true })
  const pair = summary.linked.find(p => p.local.id === studentId)
  if (!pair) return null

  const applied = await applyStudentLinks(admin, { ...summary, linked: [pair] })
  return applied.linked.length > 0 ? pair.appsheet.id : null
}

// computeStudentLinks の結果のうち linked の組を students.appsheet_id に書き込む。
// 書き込めなかった組は linked から外し、未一致として扱う（次回また自動で試みる）。
export async function applyStudentLinks(
  admin: SupabaseClient,
  summary: StudentLinkSummary,
): Promise<StudentLinkSummary> {
  const succeeded: StudentLinkSummary['linked'] = []
  for (const pair of summary.linked) {
    // 他の操作で先に紐づいていた場合に上書きしないよう、未紐づけのときだけ更新する
    const { data, error } = await admin
      .from('students')
      .update({ appsheet_id: pair.appsheet.id })
      .eq('id', pair.local.id)
      .is('appsheet_id', null)
      .select('id')
    if (error || !data || data.length === 0) {
      console.error('[syncStudentLinks] link failed:', pair.local.id, error?.message ?? 'already linked')
      summary.unmatchedLocal.push(pair.local)
      summary.unmatchedAppSheet.push(pair.appsheet)
      continue
    }
    succeeded.push(pair)
  }
  summary.linked = succeeded
  return summary
}
