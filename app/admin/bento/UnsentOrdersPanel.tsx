'use client'

import { useState, useTransition } from 'react'
import { useAppRouter } from '@/app/components/useAppRouter'
import { retryBentoSends } from '@/app/actions/bento'

export type UnsentItem = {
  key: string
  studentName: string
  orderDate: string
  status: 'pending' | 'sending' | 'failed'
  attempts: number
  reason: string | null // 失敗の理由と、次にすること
}

const STATUS_LABEL: Record<UnsentItem['status'], string> = {
  pending: '送信待ち',
  sending: '送信中',
  failed: '送信失敗',
}

export default function UnsentOrdersPanel({ items, isViewer }: { items: UnsentItem[]; isViewer: boolean }) {
  const router = useAppRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<{ error?: string; message?: string } | null>(null)

  return (
    <section className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
        <span className="text-sm font-bold text-gray-700">弁当注文アプリへの送信</span>
        <p className="text-xs text-gray-500 mt-1">
          寮アプリで受けた注文は、自動で弁当注文アプリに記録します。送れていない注文がここに出ます。
        </p>
      </div>
      {items.length === 0 ? (
        <p className="px-4 py-3 text-sm text-gray-600">送れていない注文はありません</p>
      ) : (
        <>
          <ul className="divide-y divide-gray-100">
            {items.map(item => (
              <li key={item.key} className="px-4 py-2.5">
                <div className="flex justify-between gap-2 text-sm">
                  <span className="font-medium text-gray-800">{item.studentName}</span>
                  <span className="text-xs text-gray-500">{item.orderDate.replace(/-/g, '/')} 分</span>
                </div>
                <div className={`text-xs mt-0.5 ${item.status === 'failed' ? 'text-red-600' : 'text-gray-500'}`}>
                  {STATUS_LABEL[item.status]}
                  {item.attempts > 0 && `（${item.attempts}回失敗）`}
                </div>
                {item.reason && <p className="mt-0.5 text-xs text-gray-700">{item.reason}</p>}
              </li>
            ))}
          </ul>
          {!isViewer && (
            <div className="px-4 py-3 border-t border-gray-100 space-y-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setResult(null)
                  start(async () => {
                    setResult(await retryBentoSends())
                    router.refresh()
                  })
                }}
                className="w-full rounded-lg bg-blue-600 py-2 text-sm font-medium text-white disabled:opacity-40 hover:bg-blue-700 active:bg-blue-800"
              >
                {pending ? '送信中...' : 'まとめて再送する'}
              </button>
              {result?.message && <p className="text-xs text-green-700">{result.message}</p>}
              {result?.error && <p className="text-xs text-red-600">{result.error}</p>}
            </div>
          )}
        </>
      )}
    </section>
  )
}
