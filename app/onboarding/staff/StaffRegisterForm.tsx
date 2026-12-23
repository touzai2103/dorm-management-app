'use client'

import { useActionState, useState } from 'react'
import { registerStaff, type RegisterStaffState } from '@/app/actions/register-staff'
import {
  FURIGANA_HINT,
  NAME_HINT,
  PHONE_HINT,
  autoFixNote,
  normalizeFurigana,
  normalizePhone,
} from '@/utils/studentFields'

function Field({
  label,
  name,
  type = 'text',
  placeholder,
  inputMode,
  hint,
  error,
  defaultValue,
  autoFix,
}: {
  label: string
  name: string
  type?: string
  placeholder?: string
  inputMode?: React.InputHTMLAttributes<HTMLInputElement>['inputMode']
  hint?: string
  error?: string
  defaultValue?: string
  // 入力欄を離れたときに自動で整える（ふりがなのスペース、携帯番号の全角など）
  autoFix?: 'furigana' | 'phone'
}) {
  const [note, setNote] = useState<string | null>(null)
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium text-gray-700 mb-1">
        {label}<span className="text-red-500 ml-0.5">*</span>
      </label>
      {hint && <p className="mb-1 text-xs text-gray-400">{hint}</p>}
      <input
        id={name}
        name={name}
        type={type}
        inputMode={inputMode}
        placeholder={placeholder}
        required
        defaultValue={defaultValue}
        onFocus={() => setNote(null)}
        onBlur={e => {
          if (!autoFix) return
          const before = e.currentTarget.value
          const after = autoFix === 'furigana' ? normalizeFurigana(before) : normalizePhone(before)
          e.currentTarget.value = after
          setNote(autoFixNote(autoFix, before, after))
        }}
        className={`w-full border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 transition-colors ${
          error
            ? 'border-red-400 focus:ring-red-400'
            : 'border-gray-300 focus:ring-blue-500'
        }`}
      />
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      {!error && note && <p className="mt-1 text-xs text-blue-700">{note}</p>}
    </div>
  )
}

export default function StaffRegisterForm() {
  const [state, action, pending] = useActionState<RegisterStaffState, FormData>(
    registerStaff,
    null
  )

  return (
    <form action={action} className="space-y-4">
      {state?.formError && (
        <p role="alert" className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {state.formError}
        </p>
      )}
      <Field
        label="氏名"
        name="name"
        placeholder="山田 太郎"
        hint={NAME_HINT}
        error={state?.errors?.name}
        defaultValue={state?.values?.name}
      />
      <Field
        label="ふりがな"
        name="furigana"
        placeholder="やまだたろう"
        hint={FURIGANA_HINT}
        error={state?.errors?.furigana}
        defaultValue={state?.values?.furigana}
        autoFix="furigana"
      />
      <Field
        label="携帯番号"
        name="phone"
        type="tel"
        inputMode="tel"
        placeholder="09012345678"
        hint={PHONE_HINT}
        error={state?.errors?.phone}
        defaultValue={state?.values?.phone}
        autoFix="phone"
      />
      <button
        type="submit"
        disabled={pending}
        className="w-full bg-blue-600 text-white rounded-xl py-3 text-sm font-medium hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
      >
        {pending ? '申請中...' : '申請する'}
      </button>
    </form>
  )
}
