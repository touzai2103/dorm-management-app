'use client'

import { Fragment, useState, useTransition } from 'react'
import { useAppRouter } from '@/app/components/useAppRouter'
import { setBentoMode, setStudentBentoEnabled } from '@/app/actions/bento'
import type { BentoMode } from '@/utils/bento/availability'

export type AvailabilityStudent = { id: string; name: string; dormitory: string; club: string; enabled: boolean }

const MODES: { value: BentoMode; label: string; description: string }[] = [
  { value: 'off', label: '公開しない', description: '誰にも昼食ボタンが表示されません。' },
  { value: 'selected', label: '選んだ生徒だけ', description: '下で選んだ生徒にだけ表示されます（試行用）。' },
  { value: 'all', label: '全員に公開', description: '照合済みのすべての生徒が注文できます。' },
]

function StudentToggle({ student, isViewer }: { student: AvailabilityStudent; isViewer: boolean }) {
  const router = useAppRouter()
  const [enabled, setEnabled] = useState(student.enabled)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  return (
    <li className="px-4 py-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="text-sm text-gray-800">{student.name}</div>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
      <input
        type="checkbox"
        className="w-5 h-5 accent-orange-600"
        checked={enabled}
        disabled={isViewer || pending}
        aria-label={`${student.name}に公開する`}
        onChange={e => {
          const next = e.target.checked
          setEnabled(next)
          setError(null)
          start(async () => {
            const result = await setStudentBentoEnabled(student.id, next)
            if (result?.error) {
              setEnabled(!next)
              setError(result.error)
              return
            }
            router.refresh()
          })
        }}
      />
    </li>
  )
}

export default function AvailabilityPanel({
  mode,
  students,
  isViewer,
}: {
  mode: BentoMode
  students: AvailabilityStudent[]
  isViewer: boolean
}) {
  const router = useAppRouter()
  const [current, setCurrent] = useState(mode)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  // 「全員に公開」は押してすぐには切り替えず、画面内で確認してから切り替える
  const [confirmingAll, setConfirmingAll] = useState(false)
  const enabledCount = students.filter(s => s.enabled).length

  const changeMode = (next: BentoMode) => {
    const prev = current
    setCurrent(next)
    setError(null)
    start(async () => {
      const result = await setBentoMode(next)
      if (result?.error) {
        setCurrent(prev)
        setError(result.error)
        return
      }
      router.refresh()
    })
  }

  return (
    <section className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
        <span className="text-sm font-bold text-gray-700">公開設定</span>
        <p className="text-xs text-gray-500 mt-1">生徒の画面に昼食（弁当）の注文ボタンを出すかどうかを決めます。</p>
      </div>
      <div className="p-3 grid gap-2">
        {MODES.map(m => (
          <button
            key={m.value}
            type="button"
            disabled={isViewer || pending}
            onClick={() => {
              if (m.value === current) return
              if (m.value === 'all') {
                setConfirmingAll(true)
                return
              }
              setConfirmingAll(false)
              changeMode(m.value)
            }}
            className={`text-left rounded-lg border px-3 py-2 active:scale-95 transition-all duration-100 disabled:cursor-not-allowed ${
              current === m.value ? 'border-orange-500 bg-orange-50' : 'border-gray-200 hover:bg-gray-50'
            }`}
          >
            <div className={`text-sm font-bold ${current === m.value ? 'text-orange-700' : 'text-gray-700'}`}>
              {current === m.value ? '● ' : '○ '}{m.label}
            </div>
            <div className="text-xs text-gray-500">{m.description}</div>
          </button>
        ))}
        {confirmingAll && (
          <div className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2.5 space-y-2" role="alertdialog" aria-label="全員に公開の確認">
            <p className="text-sm text-gray-800">
              照合済みの{students.length}人全員に弁当の注文ボタンが表示されます。公開しますか？
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setConfirmingAll(false)
                  changeMode('all')
                }}
                className="flex-1 rounded-lg bg-orange-600 py-2 text-sm font-bold text-white hover:bg-orange-700 active:scale-95 transition-transform disabled:opacity-50"
              >
                公開する
              </button>
              <button
                type="button"
                onClick={() => setConfirmingAll(false)}
                className="flex-1 rounded-lg border border-gray-300 bg-white py-2 text-sm text-gray-700 hover:bg-gray-50 active:scale-95 transition-transform"
              >
                やめる
              </button>
            </div>
          </div>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>

      {current === 'selected' && (
        <div className="border-t border-gray-100">
          <p className="px-4 pt-2 text-xs text-gray-500">
            公開する生徒（{enabledCount}人選択中）。名簿と照合済みの生徒だけが表示されます。
          </p>
          {/* 管理画面の一覧と同じ並びで、寮・部活ごとに見出しをつける */}
          <ul className="divide-y divide-gray-100">
            {students.map((s, i) => {
              const prev = students[i - 1]
              const newDorm = !prev || prev.dormitory !== s.dormitory
              const newClub = newDorm || prev.club !== s.club
              return (
                <Fragment key={s.id}>
                  {newDorm && (
                    <li className="px-4 py-1.5 bg-gray-100 text-xs font-bold text-gray-700">{s.dormitory || '寮未設定'}</li>
                  )}
                  {newClub && (
                    <li className="px-4 py-1 bg-gray-50 text-xs text-gray-500">{s.club}</li>
                  )}
                  <StudentToggle student={s} isViewer={isViewer} />
                </Fragment>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
