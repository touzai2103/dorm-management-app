'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useReducer, useState, useTransition } from 'react'
import {
  approvePendingAdmin,
  denyPendingAdmin,
  type AdminActionState,
} from '@/app/actions/admin'

type PendingAdmin = {
  auth_uid: string
  name: string
  furigana: string
  phone: string
  requested_at: string
}

type ManagedAdmin = {
  auth_uid: string
  name: string | null
  furigana: string
  role: 'admin' | 'viewer'
}

type ActiveConfirm = { type: 'approve' | 'deny'; authUid: string }

export default function AdminMgmt({
  pendingAdmins,
  managedAdmins,
  isViewer,
}: {
  pendingAdmins: PendingAdmin[]
  managedAdmins: ManagedAdmin[]
  isViewer: boolean
}) {
  // 押したボタンの行の中で、その場で確認欄に切り替える（画面中央のダイアログは使わない）
  const [active, setActive] = useState<ActiveConfirm | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()
  const [, redraw] = useReducer((n: number) => n + 1, 0)

  function run(fn: () => Promise<AdminActionState>) {
    startTransition(async () => {
      setError(null)
      const result = await fn()
      if (result?.error) setError(result.error)
      else {
        setActive(null)
        router.refresh()
        // 新しい一覧が届いても、まれに画面に出ないまま止まることがある（React 19.1 と Next.js 15.5 で確認）。
        // 何か1つ状態が変わると出るので、少しあとに軽く描き直させる
        setTimeout(redraw, 300)
        setTimeout(redraw, 1500)
      }
    })
  }

  if (pendingAdmins.length === 0 && managedAdmins.length === 0) {
    return <p className="px-4 py-3 text-xs text-gray-500">登録されているスタッフはいません</p>
  }

  return (
    <>
      {pendingAdmins.length > 0 && (
        <div>
          <div className="px-4 py-1.5 bg-amber-50 border-b border-amber-100 flex items-center gap-2">
            <span className="text-xs font-bold text-amber-700">承認待ち</span>
            <span className="text-xs text-amber-500">{pendingAdmins.length}件</span>
          </div>
          <ul className="divide-y divide-gray-100">
            {pendingAdmins.map(p => {
              const isActive = active?.authUid === p.auth_uid
              return (
                <li key={p.auth_uid} className={`px-4 py-3 space-y-3 transition-colors ${isActive ? 'bg-gray-50' : ''}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-800">{p.name}</p>
                      <p className="text-xs text-gray-400 truncate">{p.furigana} · {p.phone}</p>
                    </div>
                    {!isViewer && !isActive && (
                      <div className="flex gap-2 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => { setError(null); setActive({ type: 'approve', authUid: p.auth_uid }) }}
                          disabled={isPending}
                          className="px-3 py-1.5 text-xs rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 active:scale-95 active:bg-blue-800 disabled:opacity-60 transition-all duration-100"
                        >
                          承認
                        </button>
                        <button
                          type="button"
                          onClick={() => { setError(null); setActive({ type: 'deny', authUid: p.auth_uid }) }}
                          disabled={isPending}
                          className="px-3 py-1.5 text-xs rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 active:scale-95 active:bg-gray-100 disabled:opacity-60 transition-all duration-100"
                        >
                          却下
                        </button>
                      </div>
                    )}
                  </div>

                  {!isViewer && isActive && active.type === 'deny' && (
                    <div role="alertdialog" aria-label="申請を却下" className="rounded-xl border-2 border-red-300 bg-red-50 p-3 space-y-3 animate-page-in">
                      <p className="text-sm font-bold text-gray-900">申請を却下しますか？</p>
                      <p className="text-xs text-gray-700 leading-relaxed">
                        「{p.name}」の申請と、このログイン情報を削除します。<br />
                        寮生が間違えて申請した場合は、却下後にもう一度ログインして「寮生として登録する」を選んでもらってください。
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setActive(null)}
                          disabled={isPending}
                          className="flex-1 py-2 text-sm rounded-xl border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 active:scale-95 active:bg-gray-100 disabled:opacity-60 transition-all duration-100"
                        >
                          キャンセル
                        </button>
                        <button
                          type="button"
                          onClick={() => run(() => denyPendingAdmin(p.auth_uid))}
                          disabled={isPending}
                          className="flex-1 py-2 text-sm rounded-xl bg-red-600 text-white font-medium hover:bg-red-700 active:scale-95 active:bg-red-800 disabled:opacity-60 transition-all duration-100"
                        >
                          {isPending ? '却下中...' : '却下する'}
                        </button>
                      </div>
                    </div>
                  )}

                  {!isViewer && isActive && active.type === 'approve' && (
                    <div role="alertdialog" aria-label="承認する" className="rounded-xl border-2 border-blue-300 bg-blue-50 p-3 space-y-3 animate-page-in">
                      <p className="text-sm font-bold text-gray-900">スタッフとして承認しますか？</p>
                      <p className="text-xs text-gray-700 leading-relaxed">
                        「{p.name}」に付与する権限を選んでください。<br />
                        寮生が間違えて申請した場合は、承認せず「却下」してください。
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => run(() => approvePendingAdmin(p.auth_uid, 'viewer'))}
                          disabled={isPending}
                          className="flex-1 py-2 text-sm rounded-xl border border-gray-300 bg-white text-gray-700 font-medium hover:bg-gray-50 active:scale-95 active:bg-gray-100 disabled:opacity-60 transition-colors"
                        >
                          閲覧者
                        </button>
                        <button
                          type="button"
                          onClick={() => run(() => approvePendingAdmin(p.auth_uid, 'admin'))}
                          disabled={isPending}
                          className="flex-1 py-2 text-sm rounded-xl bg-blue-600 text-white font-medium hover:bg-blue-700 active:scale-95 active:bg-blue-800 disabled:opacity-60 transition-all duration-100"
                        >
                          管理者
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActive(null)}
                        disabled={isPending}
                        className="w-full py-1.5 text-xs text-gray-500 hover:text-gray-700 active:text-gray-900 active:bg-gray-100 rounded-lg transition-colors"
                      >
                        キャンセル
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          {error && <p className="px-4 pb-3 text-xs text-red-600 text-center">{error}</p>}
        </div>
      )}

      {managedAdmins.length > 0 && (
        <div>
          <div className="px-4 py-1.5 bg-gray-50 text-xs font-medium text-gray-500">
            スタッフ
          </div>
          <ul className="divide-y divide-gray-100">
            {managedAdmins.map(a => (
              <li key={a.auth_uid}>
                <Link
                  href={`/admin/staff/${a.auth_uid}`}
                  className="px-4 py-3 flex items-center justify-between group hover:bg-gray-50 active:bg-gray-200 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      a.role === 'admin'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-gray-100 text-gray-600'
                    }`}>
                      {a.role === 'admin' ? '管理者' : '閲覧者'}
                    </span>
                    <span className="text-sm text-gray-800">{a.name ?? '（氏名不明）'}</span>
                  </div>
                  <span className="flex items-center gap-1 text-xs text-blue-600 transition-colors group-hover:text-blue-800">
                    管理
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5">
                      <path fillRule="evenodd" d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
                    </svg>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}
