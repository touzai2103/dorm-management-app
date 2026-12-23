'use client'

import { useState, useTransition } from 'react'
import { useAppRouter } from '@/app/components/useAppRouter'
import { setDutyEnabled } from '@/app/actions/duty'

// 先生（部活が「教師」）の登録情報に出す「当直をする先生」あり／なし。押すとすぐ保存する。
// enabled が null のときは読み込めなかった（当直の列がまだない環境など）
export default function DutyEnabledField({
  studentId,
  enabled,
  isViewer,
}: {
  studentId: string
  enabled: boolean | null
  isViewer: boolean
}) {
  const router = useAppRouter()
  const [value, setValue] = useState(enabled)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function change(next: boolean) {
    if (value === next) return
    setValue(next)
    setError(null)
    start(async () => {
      let result
      try {
        result = await setDutyEnabled(studentId, next)
      } catch {
        result = { ok: false as const, message: '保存できませんでした。電波の良いところで、もう一度押してください。' }
      }
      if (!result.ok) {
        setValue(!next)
        setError(result.message)
        return
      }
      router.refresh()
    })
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-gray-700">当直をする先生</span>
        {value !== null && (
          // どちらが選ばれているかが一目でわかるよう、2つのボタンで切り替える
          <div role="radiogroup" aria-label="当直をする先生" className="inline-flex shrink-0 rounded-lg bg-gray-100 p-0.5">
            {([true, false] as const).map(option => {
              const selected = value === option
              return (
                <button
                  key={String(option)}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={isViewer || pending}
                  onClick={() => change(option)}
                  className={`px-4 py-1.5 rounded-md text-sm font-bold transition active:scale-95 disabled:active:scale-100 ${
                    selected
                      ? option ? 'bg-purple-600 text-white shadow-sm' : 'bg-white text-gray-700 shadow-sm'
                      : 'text-gray-400 hover:text-gray-600'
                  } ${isViewer ? 'cursor-default' : ''}`}
                >
                  {option ? 'あり' : 'なし'}
                </button>
              )
            })}
          </div>
        )}
      </div>
      {value === null ? (
        <p className="mt-1 text-xs text-red-600">読み込めませんでした。時間をおいてページを開き直してください。</p>
      ) : (
        <p className="mt-1 text-xs text-gray-500">
          {value
            ? 'この先生のホームに当直の帯が出て、当直のページで記録できます。'
            : 'この先生には当直の画面は出ません。当直をする先生なら「あり」にしてください。'}
        </p>
      )}
      {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}
