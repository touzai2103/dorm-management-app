'use client'

import { useEffect, useRef, useState } from 'react'

type Step = {
  title: string
  message: string
  confirmLabel: string
}

// 押したボタンの場所で、そのまま確認欄に切り替わるボタン（ダイアログを使わない）
export default function InlineConfirmButton({
  label,
  pendingLabel,
  pending,
  steps,
  variant = 'danger',
  onConfirm,
}: {
  label: string
  pendingLabel: string
  pending: boolean
  steps: Step[]
  variant?: 'danger' | 'primary'
  onConfirm: () => void
}) {
  const [stepIndex, setStepIndex] = useState<number | null>(null)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (stepIndex !== null) {
      boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [stepIndex])

  const solid =
    variant === 'danger'
      ? 'bg-red-600 text-white hover:bg-red-700 active:bg-red-800'
      : 'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800'

  if (stepIndex === null) {
    return (
      <button
        type="button"
        onClick={() => setStepIndex(0)}
        disabled={pending}
        className={`w-full rounded-xl py-3 text-sm font-medium active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed transition-all duration-100 ${solid}`}
      >
        {pending ? pendingLabel : label}
      </button>
    )
  }

  const step = steps[stepIndex]
  const isLast = stepIndex === steps.length - 1

  return (
    <div
      ref={boxRef}
      role="alertdialog"
      aria-labelledby="inline-confirm-title"
      className={`rounded-xl border-2 p-4 space-y-3 animate-page-in ${
        variant === 'danger' ? 'border-red-300 bg-red-50' : 'border-blue-300 bg-blue-50'
      }`}
    >
      <p id="inline-confirm-title" className="text-sm font-bold text-gray-900">{step.title}</p>
      <p className="text-sm text-gray-700 whitespace-pre-wrap">{step.message}</p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => setStepIndex(null)}
          className="flex-1 py-2.5 text-sm rounded-xl border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 active:scale-95 active:bg-gray-100 transition-all duration-100"
        >
          キャンセル
        </button>
        <button
          type="button"
          onClick={() => {
            if (isLast) {
              setStepIndex(null)
              onConfirm()
            } else {
              setStepIndex(stepIndex + 1)
            }
          }}
          className={`flex-1 py-2.5 text-sm rounded-xl font-medium active:scale-95 transition-all duration-100 ${solid}`}
        >
          {step.confirmLabel}
        </button>
      </div>
    </div>
  )
}
