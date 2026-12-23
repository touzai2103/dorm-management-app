// 管理者の操作の履歴（表は supabase/admin_action_logs_schema.sql）。管理画面だけで使い、生徒・先生の画面には出さない

export const ACTION_LABELS = {
  student_edit: '登録情報を変更',
  student_delete: '生徒を削除',
  student_restore: '在籍に戻した',
  student_purge: '完全に削除',
  staff_approve: '管理画面の申請を承認',
  staff_deny: '管理画面の申請を却下',
  staff_edit: 'スタッフの情報を変更',
  staff_role: '権限を変更',
  staff_remove: 'スタッフを削除',
  bento_mode: '弁当の公開設定を変更',
  bento_student: '弁当を注文できる生徒を変更',
  bento_link: '弁当の名簿と照合',
  bento_unlink: '弁当の名簿との照合を取り消し',
} as const

export type AdminAction = keyof typeof ACTION_LABELS

// before・after がない項目は「変更した」ことだけを残す（携帯番号）
export type LogChange = { label: string; before?: string; after?: string }

export type ActionLog = {
  id: string
  acted_at: string
  actor_name: string
  action: AdminAction
  target_name: string | null
  changes: LogChange[]
}

const text = (value: unknown) => (value === null || value === undefined || value === '' ? 'なし' : String(value))

// 変わった項目だけを取り出す
export function diff(fields: { label: string; before: unknown; after: unknown; secret?: boolean }[]): LogChange[] {
  return fields
    .filter(f => text(f.before) !== text(f.after))
    .map(f => (f.secret ? { label: f.label } : { label: f.label, before: text(f.before), after: text(f.after) }))
}

// 続けて直したときに1つにまとめる：変更前は最初のもの、変更後は最後のものを残し、元に戻った項目は外す
export function mergeChanges(first: LogChange[], next: LogChange[]): LogChange[] {
  const merged = new Map(first.map(c => [c.label, c]))
  for (const c of next) {
    const prev = merged.get(c.label)
    merged.set(c.label, prev && prev.before !== undefined ? { ...c, before: prev.before } : c)
  }
  return [...merged.values()].filter(c => c.before === undefined || c.before !== c.after)
}
