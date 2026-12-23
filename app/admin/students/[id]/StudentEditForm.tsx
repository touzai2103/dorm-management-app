'use client'

import { useState, useTransition, useRef, useEffect } from 'react'
import { updateStudent, deleteStudent, type UpdateStudentState } from '@/app/actions/admin'
import DutyEnabledField from './DutyEnabledField'
import InlineConfirmButton from '@/app/components/InlineConfirmButton'
import { CLOSURE_DORMS, closureDormLabel } from '@/utils/closures/rules'
import {
  FURIGANA_HINT,
  NAME_HINT,
  PHONE_HINT,
  autoFixNote,
  normalizeFurigana,
  normalizePhone,
} from '@/utils/studentFields'

type FieldErrors = NonNullable<NonNullable<UpdateStudentState>['errors']>

const CLUB_OPTIONS = ['無所属', '野球部', '男子バレー部', '女子バレー部', '男子バスケ部', '女子バスケ部', '弓道部', '剣道部', '教師']
const enrollmentYears = Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i)

type Student = {
  id: string
  name: string
  furigana: string
  phone: string
  dormitory: string
  enrollment_year: number | null
  club: string
  room_number: string | null
}

// 部屋の情報。建物の列がまだない環境では null（部屋番号だけの欄にする）
type Room = { building: string | null; syncedFromRoster: boolean } | null

type FieldValues = {
  name: string
  furigana: string
  phone: string
  dormitory: string
  club: string
  enrollmentYear: string
  building: string
  roomNumber: string
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

function PhoneCallButton({ phone }: { phone: string }) {
  return (
    <a
      href={`tel:${phone}`}
      className="md:hidden flex items-center gap-1.5 bg-green-500 hover:bg-green-600 active:bg-green-700 text-white text-sm font-medium px-5 py-2 rounded-full transition-colors"
    >
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
        <path fillRule="evenodd" d="M2 3.5A1.5 1.5 0 0 1 3.5 2h1.148a1.5 1.5 0 0 1 1.465 1.175l.716 3.223a1.5 1.5 0 0 1-1.052 1.767l-.933.267c-.41.117-.643.555-.48.95a11.542 11.542 0 0 0 6.254 6.254c.395.163.833-.07.95-.48l.267-.933a1.5 1.5 0 0 1 1.767-1.052l3.223.716A1.5 1.5 0 0 1 18 16.352V17.5a1.5 1.5 0 0 1-1.5 1.5H15c-1.149 0-2.263-.15-3.326-.43A13.022 13.022 0 0 1 2.43 8.326 13.019 13.019 0 0 1 2 5V3.5Z" clipRule="evenodd" />
      </svg>
      架電する
    </a>
  )
}

function Field({
  label,
  name,
  value,
  onChange,
  type = 'text',
  placeholder,
  inputMode,
  hint,
  error,
  required = true,
  callLink,
  autoFix,
}: {
  label: string
  name: string
  value: string
  // composing: 日本語入力の変換中なら true（変換中は保存しない）
  onChange: (v: string, composing: boolean) => void
  type?: string
  placeholder?: string
  inputMode?: React.InputHTMLAttributes<HTMLInputElement>['inputMode']
  hint?: string
  error?: string
  required?: boolean
  callLink?: string
  // 入力欄を離れたときに自動で整える（ふりがなのスペース、携帯番号の全角など）
  autoFix?: 'furigana' | 'phone'
}) {
  const [note, setNote] = useState<string | null>(null)
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label htmlFor={name} className="text-sm font-medium text-gray-700">
          {label}
          {required && <span className="text-red-500 ml-0.5">*</span>}
          {!required && <span className="text-gray-400 text-xs ml-1">（任意）</span>}
        </label>
        {callLink && <PhoneCallButton phone={callLink} />}
      </div>
      {hint && <p className="mb-1 text-xs text-gray-400">{hint}</p>}
      <input
        id={name}
        name={name}
        type={type}
        inputMode={inputMode}
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value, (e.nativeEvent as InputEvent).isComposing ?? false)}
        onCompositionEnd={e => onChange(e.currentTarget.value, false)}
        onFocus={() => setNote(null)}
        onBlur={e => {
          if (!autoFix) return
          const before = e.currentTarget.value
          const after = autoFix === 'furigana' ? normalizeFurigana(before) : normalizePhone(before)
          if (after !== before) onChange(after, false)
          setNote(autoFixNote(autoFix, before, after))
        }}
        required={required}
        className={`w-full border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 transition-colors disabled:bg-gray-50 disabled:text-gray-500 ${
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

function StudentEditFormInner({
  student,
  room,
  dutyEnabled,
  isViewer,
  readOnlyNote,
}: {
  student: Student
  room: Room
  dutyEnabled: boolean | null
  isViewer: boolean
  readOnlyNote?: string
}) {
  const [values, setValues] = useState<FieldValues>({
    name: student.name,
    furigana: student.furigana,
    phone: student.phone,
    dormitory: student.dormitory,
    club: student.club,
    enrollmentYear: student.enrollment_year != null ? String(student.enrollment_year) : String(new Date().getFullYear()),
    building: room?.building ?? '',
    roomNumber: student.room_number ?? '',
  })
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [errors, setErrors] = useState<FieldErrors>({})
  // 欄に関係しない失敗（権限・保存の失敗など）。フォームの上に出す
  const [formError, setFormError] = useState<string | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const valuesRef = useRef(values)

  const [deleting, startDelete] = useTransition()

  const isTeacher = values.club === '教師'
  // 弁当注文アプリの名簿から取り込んだ部屋は見るだけ（所属寮を変えたら、合わなくなるので直せるようにする）
  const roomIsSynced = !!room?.syncedFromRoster && values.dormitory === student.dormitory
  const needsBuilding = !!room && values.dormitory === '男子寮'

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
      fd.set('student_id', student.id)
      fd.set('name', next.name)
      fd.set('furigana', next.furigana)
      fd.set('phone', next.phone)
      fd.set('dormitory', next.dormitory)
      fd.set('club', next.club)
      fd.set('enrollment_year', next.enrollmentYear)
      fd.set('building', next.building)
      fd.set('room_number', next.roomNumber)

      const result = await updateStudent(null, fd)
      if (result?.success) {
        // 保存した値（全角を半角に直したものなど）に入力欄をそろえる。保存中にさらに書き換えた欄はそのままにする
        if (result.saved) {
          const saved = result.saved
          const fields = ['name', 'furigana', 'phone'] as const
          const synced = { ...valuesRef.current }
          let changed = false
          for (const f of fields) {
            if (valuesRef.current[f] === next[f] && saved[f] !== next[f]) {
              synced[f] = saved[f]
              changed = true
            }
          }
          if (changed) {
            valuesRef.current = synced
            setValues(synced)
          }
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

  const selectClass = (hasError?: string) =>
    `w-full border rounded-xl px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 transition-colors disabled:bg-gray-50 disabled:text-gray-500 ${
      hasError ? 'border-red-400 focus:ring-red-400' : 'border-gray-300 focus:ring-blue-500'
    }`

  return (
    <form onSubmit={e => e.preventDefault()} className="space-y-4">
      <input type="hidden" name="student_id" value={student.id} />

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
          {readOnlyNote ?? '閲覧専用モードです'}
        </div>
      )}

      <fieldset disabled={isViewer} className={isViewer ? 'opacity-70' : ''}>
        <div className="space-y-4">
          <Field
            label="氏名"
            name="name"
            value={values.name}
            onChange={(v, composing) => handleChange('name', v, composing)}
            placeholder="山田 太郎"
            hint={NAME_HINT}
            error={errors.name}
          />
          <Field
            label="ふりがな"
            name="furigana"
            value={values.furigana}
            onChange={(v, composing) => handleChange('furigana', v, composing)}
            placeholder="やまだたろう"
            hint={FURIGANA_HINT}
            error={errors.furigana}
            autoFix="furigana"
          />
          <Field
            label="携帯番号"
            name="phone"
            type="tel"
            inputMode="tel"
            value={values.phone}
            onChange={(v, composing) => handleChange('phone', v, composing)}
            placeholder="09012345678"
            hint={PHONE_HINT}
            error={errors.phone}
            autoFix="phone"
            callLink={values.phone}
          />
          <div>
            <label htmlFor="dormitory" className="block text-sm font-medium text-gray-700 mb-1">
              所属寮<span className="text-red-500 ml-0.5">*</span>
            </label>
            <select
              id="dormitory"
              name="dormitory"
              required
              value={values.dormitory}
              onChange={e => handleChange('dormitory', e.target.value)}
              className={selectClass(errors.dormitory)}
            >
              <option value="男子寮">男子寮</option>
              <option value="女子寮">女子寮</option>
            </select>
            {errors.dormitory && (
              <p className="mt-1 text-xs text-red-600">{errors.dormitory}</p>
            )}
          </div>
          <div>
            <label htmlFor="club" className="block text-sm font-medium text-gray-700 mb-1">
              部活<span className="text-red-500 ml-0.5">*</span>
            </label>
            <select
              id="club"
              name="club"
              required
              value={values.club}
              onChange={e => handleChange('club', e.target.value)}
              className={selectClass(errors.club)}
            >
              {CLUB_OPTIONS.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            {errors.club && (
              <p className="mt-1 text-xs text-red-600">{errors.club}</p>
            )}
          </div>
          {isTeacher && <DutyEnabledField studentId={student.id} enabled={dutyEnabled} isViewer={isViewer} />}
          {!isTeacher && (
            <div>
              <label htmlFor="enrollment_year" className="block text-sm font-medium text-gray-700 mb-1">
                入学年度<span className="text-red-500 ml-0.5">*</span>
              </label>
              <select
                id="enrollment_year"
                name="enrollment_year"
                required
                value={values.enrollmentYear}
                onChange={e => handleChange('enrollmentYear', e.target.value)}
                className={selectClass(errors.enrollment_year)}
              >
                {(student.enrollment_year !== null && !enrollmentYears.includes(student.enrollment_year)
                  ? [...enrollmentYears, student.enrollment_year]
                  : enrollmentYears
                ).map(y => (
                  <option key={y} value={y}>{y}年度</option>
                ))}
              </select>
              {errors.enrollment_year && (
                <p className="mt-1 text-xs text-red-600">{errors.enrollment_year}</p>
              )}
            </div>
          )}
          {roomIsSynced ? (
            <div>
              <p className="text-sm font-medium text-gray-700 mb-1">部屋</p>
              <p className="w-full border border-gray-200 bg-gray-50 rounded-xl px-3 py-2.5 text-sm text-gray-800">
                {student.dormitory === '女子寮' ? '女子寮' : closureDormLabel(room!.building ?? '')} {student.room_number}
              </p>
              <p className="mt-1 text-xs text-gray-500">弁当注文アプリの名簿から毎日取り込んでいます。直すときは弁当注文アプリで直してください。</p>
            </div>
          ) : (
            <>
              {needsBuilding && (
                <div>
                  <label htmlFor="building" className="block text-sm font-medium text-gray-700 mb-1">
                    建物{isTeacher ? <span className="text-gray-400 text-xs ml-1">（任意）</span> : <span className="text-red-500 ml-0.5">*</span>}
                  </label>
                  <select
                    id="building"
                    name="building"
                    required={!isTeacher}
                    value={values.building}
                    onChange={e => handleChange('building', e.target.value)}
                    className={selectClass(errors.building)}
                  >
                    {(isTeacher || !values.building) && <option value="">選んでください</option>}
                    {CLOSURE_DORMS.filter(d => d.code !== 'joshi').map(d => (
                      <option key={d.code} value={d.code}>{d.label}</option>
                    ))}
                  </select>
                  {errors.building && <p className="mt-1 text-xs text-red-600">{errors.building}</p>}
                </div>
              )}
              <Field
                label="部屋番号"
                name="room_number"
                value={values.roomNumber}
                onChange={(v, composing) => handleChange('roomNumber', v, composing)}
                required={!isTeacher}
                error={errors.room_number}
              />
              {!isTeacher && !isViewer && (!values.roomNumber || (needsBuilding && !values.building)) && (
                <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                  部屋がまだ登録されていません。{needsBuilding ? '建物と部屋番号' : '部屋番号'}を入れてください（ほかの欄はこのままでも保存されます）。
                </p>
              )}
            </>
          )}
        </div>
      </fieldset>

      {!isViewer && (
        <div className="border-t border-gray-100 pt-4">
          <InlineConfirmButton
            label="このユーザーを削除する"
            pendingLabel="削除中..."
            pending={deleting}
            steps={[
              {
                title: 'ユーザーを削除',
                message: `「${student.name}」を削除しますか？`,
                confirmLabel: '削除する',
              },
              {
                title: '本当に削除しますか？',
                message: `「${student.name}」はログインできなくなり、一覧から外れます。\n登録情報や食事の履歴は残り、あとで「設定」の「削除済みの生徒」から在籍に戻せます。`,
                confirmLabel: '削除する',
              },
            ]}
            onConfirm={() => {
              startDelete(async () => {
                await deleteStudent(student.id)
              })
            }}
          />
        </div>
      )}
    </form>
  )
}

export default function StudentEditForm(props: {
  student: Student
  room: Room
  dutyEnabled: boolean | null
  isViewer: boolean
  readOnlyNote?: string
}) {
  // 生徒ごとに作り直す。保存のたびに作り直すと、入力中の欄から抜けたり日本語の変換が勝手に確定したりするため、
  // 保存した内容（props）が変わっても作り直さない（入力欄の値は自分の state が正）
  return (
    <StudentEditFormInner
      key={props.student.id}
      {...props}
    />
  )
}
