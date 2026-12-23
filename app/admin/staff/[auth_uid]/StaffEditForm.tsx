'use client'

import { useState, useTransition, useRef, useEffect } from 'react'
import {
  updateStaff,
  updateAdminRole,
  removeAdmin,
  type UpdateStaffState,
} from '@/app/actions/admin'
import InlineConfirmButton from '@/app/components/InlineConfirmButton'
import {
  FURIGANA_HINT,
  NAME_HINT,
  PHONE_HINT,
  autoFixNote,
  normalizeFurigana,
  normalizePhone,
} from '@/utils/studentFields'

type FieldErrors = NonNullable<NonNullable<UpdateStaffState>['errors']>

type Staff = {
  auth_uid: string
  name: string
  furigana: string
  phone: string
  role: 'admin' | 'viewer'
}

type FieldValues = {
  name: string
  furigana: string
  phone: string
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

const ROLE_OPTIONS: { value: 'admin' | 'viewer'; label: string }[] = [
  { value: 'viewer', label: '閲覧者' },
  { value: 'admin', label: '管理者' },
]

function StaffEditFormInner({
  staff,
  isViewer,
}: {
  staff: Staff
  isViewer: boolean
}) {
  const [values, setValues] = useState<FieldValues>({
    name: staff.name,
    furigana: staff.furigana,
    phone: staff.phone,
  })
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [errors, setErrors] = useState<FieldErrors>({})
  // 欄に関係しない失敗（権限・保存の失敗など）。フォームの上に出す
  const [formError, setFormError] = useState<string | null>(null)
  // 入力を自動で直したことのお知らせ
  const [notes, setNotes] = useState<{ furigana?: string | null; phone?: string | null }>({})
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const valuesRef = useRef(values)

  const [rolePending, startRole] = useTransition()
  const [deletePending, startDelete] = useTransition()
  const [roleError, setRoleError] = useState<string | null>(null)
  // 役割の変更は、ボタンの下に確認欄を出してから行う（ダイアログは使わない）
  const [pendingRole, setPendingRole] = useState<'admin' | 'viewer' | null>(null)

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current)
    }
  }, [])

  function scheduleAutosave(next: FieldValues) {
    if (isViewer) return
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current)
    setSaveStatus('idle')

    debounceRef.current = setTimeout(async () => {
      setSaveStatus('saving')
      const fd = new FormData()
      fd.set('auth_uid', staff.auth_uid)
      fd.set('name', next.name)
      fd.set('furigana', next.furigana)
      fd.set('phone', next.phone)

      const result = await updateStaff(null, fd)
      if (result?.success) {
        // 保存した値（全角を半角に直したものなど）に入力欄をそろえる。保存中にさらに書き換えた欄はそのままにする
        if (result.saved) {
          const synced = { ...valuesRef.current }
          for (const f of ['name', 'furigana', 'phone'] as const) {
            if (synced[f] === next[f]) synced[f] = result.saved[f]
          }
          valuesRef.current = synced
          setValues(synced)
        }
        setSaveStatus('saved')
        setErrors({})
        setFormError(null)
        savedTimerRef.current = setTimeout(() => setSaveStatus('idle'), 2500)
      } else {
        setSaveStatus('error')
        setErrors(result?.errors ?? {})
        setFormError(result?.formError ?? (result?.errors ? null : '保存できませんでした。時間をおいて、もう一度入力してください。'))
      }
    }, 800)
  }

  // 日本語入力の変換中は保存を予約しない（変換が確定したときに保存する）
  function handleChange(field: keyof FieldValues, value: string, composing = false) {
    const next = { ...valuesRef.current, [field]: value }
    valuesRef.current = next
    setValues(next)
    if (composing) {
      if (debounceRef.current) clearTimeout(debounceRef.current)
      return
    }
    scheduleAutosave(next)
  }

  // 入力欄を離れたときに自動で整える（ふりがなのスペース、携帯番号の全角など）
  function tidy(field: 'furigana' | 'phone', before: string) {
    const after = field === 'furigana' ? normalizeFurigana(before) : normalizePhone(before)
    if (after !== before) handleChange(field, after)
    setNotes(n => ({ ...n, [field]: autoFixNote(field, before, after) }))
  }

  function handleSetRole(role: 'admin' | 'viewer') {
    if (role === staff.role) return
    setRoleError(null)
    setPendingRole(role)
  }

  function confirmSetRole() {
    const role = pendingRole
    if (!role) return
    setPendingRole(null)
    startRole(async () => {
      const result = await updateAdminRole(staff.auth_uid, role)
      if (result?.error) setRoleError(result.error)
    })
  }

  const inputClass = (hasError?: string) =>
    `w-full border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 transition-colors disabled:bg-gray-50 disabled:text-gray-500 ${
      hasError ? 'border-red-400 focus:ring-red-400' : 'border-gray-300 focus:ring-blue-500'
    }`

  return (
    <form onSubmit={e => e.preventDefault()} className="space-y-4">
      <input type="hidden" name="auth_uid" value={staff.auth_uid} />

      {saveStatus === 'saving' && (
        <div className="flex justify-end">
          <span className="text-xs text-gray-400">保存中...</span>
        </div>
      )}
      {saveStatus === 'saved' && (
        <div className="flex justify-end">
          <span className="text-xs text-green-600">保存済み ✓</span>
        </div>
      )}
      {saveStatus === 'error' && formError && (
        <p role="alert" className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {formError}
        </p>
      )}

      {isViewer && (
        <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-500">
          閲覧専用モードです
        </div>
      )}

      <fieldset disabled={isViewer} className={isViewer ? 'opacity-70' : ''}>
        <div className="space-y-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
              氏名<span className="text-red-500 ml-0.5">*</span>
            </label>
            <p className="mb-1 text-xs text-gray-400">{NAME_HINT}</p>
            <input
              id="name" name="name" type="text"
              value={values.name}
              onChange={e => handleChange('name', e.target.value, (e.nativeEvent as InputEvent).isComposing ?? false)}
              onCompositionEnd={e => handleChange('name', e.currentTarget.value)}
              placeholder="山田 太郎"
              required
              className={inputClass(errors.name)}
            />
            {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="furigana" className="block text-sm font-medium text-gray-700 mb-1">
              ふりがな<span className="text-red-500 ml-0.5">*</span>
            </label>
            <p className="mb-1 text-xs text-gray-400">{FURIGANA_HINT}</p>
            <input
              id="furigana" name="furigana" type="text"
              value={values.furigana}
              onChange={e => handleChange('furigana', e.target.value, (e.nativeEvent as InputEvent).isComposing ?? false)}
              onCompositionEnd={e => handleChange('furigana', e.currentTarget.value)}
              onFocus={() => setNotes(n => ({ ...n, furigana: null }))}
              onBlur={e => tidy('furigana', e.currentTarget.value)}
              placeholder="やまだたろう"
              required
              className={inputClass(errors.furigana)}
            />
            {errors.furigana && <p className="mt-1 text-xs text-red-600">{errors.furigana}</p>}
            {!errors.furigana && notes.furigana && <p className="mt-1 text-xs text-blue-700">{notes.furigana}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="phone" className="text-sm font-medium text-gray-700">
                携帯番号<span className="text-red-500 ml-0.5">*</span>
              </label>
              <a
                href={`tel:${values.phone}`}
                className="md:hidden flex items-center gap-1.5 bg-green-500 hover:bg-green-600 active:bg-green-700 text-white text-sm font-medium px-5 py-2 rounded-full transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                  <path fillRule="evenodd" d="M2 3.5A1.5 1.5 0 0 1 3.5 2h1.148a1.5 1.5 0 0 1 1.465 1.175l.716 3.223a1.5 1.5 0 0 1-1.052 1.767l-.933.267c-.41.117-.643.555-.48.95a11.542 11.542 0 0 0 6.254 6.254c.395.163.833-.07.95-.48l.267-.933a1.5 1.5 0 0 1 1.767-1.052l3.223.716A1.5 1.5 0 0 1 18 16.352V17.5a1.5 1.5 0 0 1-1.5 1.5H15c-1.149 0-2.263-.15-3.326-.43A13.022 13.022 0 0 1 2.43 8.326 13.019 13.019 0 0 1 2 5V3.5Z" clipRule="evenodd" />
                </svg>
                架電する
              </a>
            </div>
            <p className="mb-1 text-xs text-gray-400">{PHONE_HINT}</p>
            <input
              id="phone" name="phone" type="tel" inputMode="tel"
              value={values.phone}
              onChange={e => handleChange('phone', e.target.value, (e.nativeEvent as InputEvent).isComposing ?? false)}
              onCompositionEnd={e => handleChange('phone', e.currentTarget.value)}
              onFocus={() => setNotes(n => ({ ...n, phone: null }))}
              onBlur={e => tidy('phone', e.currentTarget.value)}
              placeholder="09012345678"
              required
              className={inputClass(errors.phone)}
            />
            {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
            {!errors.phone && notes.phone && <p className="mt-1 text-xs text-blue-700">{notes.phone}</p>}
          </div>
        </div>
      </fieldset>

      <div className="border-t border-gray-100 pt-4 space-y-3">
        <div className="flex gap-2">
          {ROLE_OPTIONS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              onClick={() => handleSetRole(value)}
              disabled={isViewer || rolePending || staff.role === value}
              className={`flex-1 py-3 text-sm rounded-xl border active:scale-95 transition-all duration-100 font-medium ${
                staff.role === value
                  ? 'bg-orange-500 text-white border-orange-500'
                  : 'border-gray-200 text-gray-600 hover:bg-orange-50'
              } disabled:opacity-60 disabled:cursor-not-allowed`}
            >
              {label}
            </button>
          ))}
        </div>
        {pendingRole && (
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 space-y-2" role="alertdialog" aria-label="権限の変更の確認">
            <p className="text-sm text-gray-700">
              「{staff.name}」の権限を「{pendingRole === 'admin' ? '管理者' : '閲覧者'}」に変更しますか？
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={rolePending}
                onClick={confirmSetRole}
                className="flex-1 rounded-lg bg-blue-600 py-2 text-sm font-medium text-white hover:bg-blue-700 active:bg-blue-800 active:scale-95 transition-all duration-100 disabled:opacity-60"
              >
                変更する
              </button>
              <button
                type="button"
                onClick={() => setPendingRole(null)}
                className="flex-1 rounded-lg border border-gray-300 bg-white py-2 text-sm text-gray-700 hover:bg-gray-50 active:scale-95 transition-all duration-100"
              >
                やめる
              </button>
            </div>
          </div>
        )}
        {roleError && <p className="text-xs text-red-600">{roleError}</p>}
      </div>

      {!isViewer && (
        <div className="border-t border-gray-100 pt-4">
          <InlineConfirmButton
            label="このスタッフを削除する"
            pendingLabel="削除中..."
            pending={deletePending}
            steps={[
              {
                title: 'スタッフを削除',
                message: `「${staff.name}」を削除しますか？`,
                confirmLabel: '削除する',
              },
              {
                title: '本当に削除しますか？',
                message: `この操作は元に戻せません。\n本当に「${staff.name}」を削除してよろしいですか？`,
                confirmLabel: '完全に削除する',
              },
            ]}
            onConfirm={() => {
              startDelete(async () => {
                await removeAdmin(staff.auth_uid)
              })
            }}
          />
        </div>
      )}

    </form>
  )
}

export default function StaffEditForm(props: { staff: Staff; isViewer: boolean }) {
  // スタッフごとに作り直す。保存のたびに作り直すと、入力中の欄から抜けたり日本語の変換が勝手に確定したりするため、
  // 保存した内容（props）が変わっても作り直さない（入力欄の値は自分の state が正。役割の表示は props を直接使う）
  return (
    <StaffEditFormInner
      key={props.staff.auth_uid}
      {...props}
    />
  )
}
