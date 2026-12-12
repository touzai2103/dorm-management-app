'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { purgeStudent } from '@/app/actions/admin'

const normalize = (s: string) => s.replace(/[\s　]/g, '')

export default function PurgeStudentButton({
  studentId,
  studentName,
  furigana,
}: {
  studentId: string
  studentName: string
  furigana: string
}) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [purging, startPurge] = useTransition()
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [open])

  const matches = input.length > 0 && normalize(input) === normalize(furigana)

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => { setOpen(true); setInput(''); setError(null) }}
        disabled={purging}
        className="w-full rounded-xl py-3 text-sm font-medium border-2 border-red-600 text-red-600 bg-white hover:bg-red-50 active:bg-red-100 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
      >
        {purging ? '削除中...' : '完全に削除する'}
      </button>
    )
  }

  return (
    <div
      ref={boxRef}
      role="alertdialog"
      aria-labelledby="purge-title"
      className="rounded-xl border-2 border-red-300 bg-red-50 p-4 space-y-3 animate-page-in"
    >
      <p id="purge-title" className="text-sm font-bold text-gray-900">完全に削除する</p>
      <p className="text-sm text-gray-700 whitespace-pre-wrap">
        {`「${studentName}」の登録情報・食事申告の記録・代理変更の履歴をすべてDBから削除します。\nこの操作は元に戻せません。`}
      </p>
      <label className="block space-y-1">
        <span className="text-xs text-gray-600">
          確認のため、ふりがな「<span className="font-bold">{furigana}</span>」を入力してください
        </span>
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          autoComplete="off"
          className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-400"
        />
      </label>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => setOpen(false)}
          disabled={purging}
          className="flex-1 py-2.5 text-sm rounded-xl border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 active:scale-95 active:bg-gray-100 transition-all duration-100"
        >
          キャンセル
        </button>
        <button
          type="button"
          disabled={!matches || purging}
          onClick={() => {
            setError(null)
            startPurge(async () => {
              const result = await purgeStudent(studentId, input)
              if (result?.error) setError(result.error)
            })
          }}
          className="flex-1 py-2.5 text-sm rounded-xl font-medium bg-red-600 text-white hover:bg-red-700 active:bg-red-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {purging ? '削除中...' : '完全に削除する'}
        </button>
      </div>
    </div>
  )
}
