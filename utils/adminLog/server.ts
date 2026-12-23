// 管理者の操作の履歴の読み書き（サーバー専用。サービスロールのクライアントを渡す）

import type { SupabaseClient } from '@supabase/supabase-js'
import { mergeChanges, type ActionLog, type AdminAction, type LogChange } from './types'

// 詳細画面は入力の途中でも自動で保存するので、同じ人が同じ相手を続けて直した分は、この時間のあいだ1行にまとめる
const MERGE_MS = 5 * 60 * 1000
const EDIT_ACTIONS: AdminAction[] = ['student_edit', 'staff_edit']

export type Actor = { uid: string; name: string }

// 操作が成功したあとに呼ぶ。履歴を残せなくても、操作は成功のままにする
export async function logAdminAction(
  admin: SupabaseClient,
  actor: Actor,
  log: {
    action: AdminAction
    targetType: 'student' | 'staff' | 'setting'
    targetId?: string
    targetName?: string | null
    changes?: LogChange[]
  },
): Promise<void> {
  const changes = log.changes ?? []
  const isEdit = EDIT_ACTIONS.includes(log.action)
  if (isEdit && changes.length === 0) return

  if (isEdit && log.targetId) {
    const { data: last } = await admin
      .from('admin_action_logs')
      .select('id, action, actor_auth_uid, acted_at, changes')
      .eq('target_id', log.targetId)
      .order('acted_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (
      last && last.action === log.action && last.actor_auth_uid === actor.uid &&
      Date.now() - new Date(last.acted_at).getTime() < MERGE_MS
    ) {
      const merged = mergeChanges(last.changes as LogChange[], changes)
      const { error } = merged.length === 0
        ? await admin.from('admin_action_logs').delete().eq('id', last.id)
        : await admin
          .from('admin_action_logs')
          .update({ changes: merged, target_name: log.targetName ?? null, acted_at: new Date().toISOString() })
          .eq('id', last.id)
      if (error) console.error('[adminLog] update error:', JSON.stringify(error))
      return
    }
  }

  const { error } = await admin.from('admin_action_logs').insert({
    actor_auth_uid: actor.uid,
    actor_name: actor.name,
    action: log.action,
    target_type: log.targetType,
    target_id: log.targetId ?? null,
    target_name: log.targetName ?? null,
    changes,
  })
  if (error) console.error('[adminLog] insert error:', JSON.stringify(error))
}

// 「完全に削除する」のとき：だれが何をしたかは残し、変更前・変更後の個人情報は消す
export async function eraseLogDetails(admin: SupabaseClient, targetId: string): Promise<void> {
  const { error } = await admin.from('admin_action_logs').update({ changes: [] }).eq('target_id', targetId)
  if (error) console.error('[adminLog] erase error:', JSON.stringify(error))
}

// 新しい順。表がまだない・読めないときは null（画面で知らせる）
export async function fetchActionLogs(
  admin: SupabaseClient,
  { targetId, limit }: { targetId?: string; limit: number },
): Promise<ActionLog[] | null> {
  let query = admin
    .from('admin_action_logs')
    .select('id, acted_at, actor_name, action, target_name, changes')
    .order('acted_at', { ascending: false })
    .limit(limit)
  if (targetId) query = query.eq('target_id', targetId)
  const { data, error } = await query
  if (error) {
    console.error('[adminLog] read error:', JSON.stringify(error))
    return null
  }
  return data as ActionLog[]
}
