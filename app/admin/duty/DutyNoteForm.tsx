'use client'

import { useState, useTransition } from 'react'
import { useAppRouter } from '@/app/components/useAppRouter'
import { saveDutyNote } from '@/app/actions/duty'

// 印刷する紙の「備考」（月ごとに自由に書ける）
export default function DutyNoteForm({ month, initialNote, isViewer }: { month: string; initialNote: string; isViewer: boolean }) {
  const router = useAppRouter()
  const [note, setNote] = useState(initialNote)
  const [saved, setSaved] = useState(initialNote)
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  return (
    <section className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100 flex items-baseline gap-2">
        <h2 className="text-sm font-bold text-gray-700">備考</h2>
        <span className="text-xs text-gray-400">印刷する紙の下の備考の欄に出ます</span>
      </div>
      <div className="p-4 space-y-3">
        <textarea
          value={note}
          onChange={e => { setNote(e.target.value); setMessage(null) }}
          disabled={isViewer || pending}
          rows={3}
          maxLength={500}
          placeholder={isViewer ? '' : '例：12/29〜1/3は閉寮'}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-800 focus:border-blue-500 focus:outline-none disabled:bg-gray-50"
        />
        {!isViewer && (
          <button
            type="button"
            disabled={pending || note.trim() === saved.trim()}
            onClick={() => {
              start(async () => {
                const result = await saveDutyNote(month, note)
                if (!result.ok) {
                  setMessage({ type: 'error', text: result.message })
                  return
                }
                setSaved(note)
                setMessage({ type: 'ok', text: '保存しました' })
                router.refresh()
              })
            }}
            className="w-full rounded-xl bg-green-600 py-2.5 text-sm font-medium text-white hover:bg-green-700 active:scale-95 active:bg-green-800 transition-all duration-100 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {pending ? '保存しています…' : '備考を保存'}
          </button>
        )}
        {message && (
          <p role={message.type === 'ok' ? 'status' : 'alert'} className={`text-xs ${message.type === 'ok' ? 'text-green-700' : 'text-red-600'}`}>
            {message.text}
          </p>
        )}
      </div>
    </section>
  )
}
