// 寮生の氏名・ふりがな・携帯番号の整え方と入力チェック。
// 新規登録（app/actions/register.ts）と管理画面の編集（app/actions/admin.ts）で同じ決まりを使う。
// 画面（クライアント）でも、入力欄を離れたときの自動の直しに使う。

// 氏名：全角スペースを半角にし、続いたスペースは1つにまとめる
export function normalizeName(value: string | null | undefined): string {
  return (value ?? '').replace(/[\s　]+/g, ' ').trim()
}

export function validateName(name: string): string | undefined {
  if (!name) return '氏名を入力してください'
  if (name.length > 30) return '30文字以内で入力してください'
  if (!/^\S+ \S+/.test(name)) return '姓と名の間にスペースを入れてください（例: 山田 太郎）'
  return undefined
}

// ふりがな：スペースは不要なので取り除く
export function normalizeFurigana(value: string | null | undefined): string {
  return (value ?? '').replace(/[\s　]+/g, '')
}

export function validateFurigana(furigana: string): string | undefined {
  if (!furigana) return 'ふりがなを入力してください'
  if (!/^[ぁ-んー]+$/.test(furigana)) return 'ひらがなで入力してください'
  return undefined
}

// 携帯番号：全角の数字を半角にし、ハイフン（全角・長音符も）とスペースを取り除く
export function normalizePhone(value: string | null | undefined): string {
  return (value ?? '').normalize('NFKC').replace(/[-‐‑‒–—―−ーｰ\s]/g, '')
}

export function validatePhone(phone: string): string | undefined {
  if (!phone) return '携帯番号を入力してください'
  if (!/^0\d{10}$/.test(phone)) return '携帯番号を11桁の数字で入力してください（例: 09012345678）'
  return undefined
}

export const DUPLICATE_PHONE_MESSAGE = 'この携帯番号は、すでに別の寮生が登録しています。番号を確かめてください。'

// 入力欄の下に出す説明
export const NAME_HINT = '姓と名の間にスペースを入れてください（全角・半角どちらでも可）'
export const FURIGANA_HINT = 'ひらがなで入力してください。スペースは不要です'
export const PHONE_HINT = '携帯番号11桁・ハイフン不要（全角で入力しても半角に直します）'

// 入力欄を離れたときに自動で直したことを知らせる文
export function autoFixNote(field: 'furigana' | 'phone', before: string, after: string): string | null {
  if (before === after) return null
  if (field === 'furigana') return 'スペースを取り除きました'
  return /[^\x00-\x7F]/.test(before) ? '全角の文字を半角に直しました' : 'ハイフンやスペースを取り除きました'
}
