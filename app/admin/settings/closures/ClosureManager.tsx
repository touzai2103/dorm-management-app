'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useAppRouter } from '@/app/components/useAppRouter'
import {
  cancelClosure,
  previewCancelClosure,
  previewClosure,
  saveClosure,
  type ClosureImpact,
  type ClosureInput,
} from '@/app/actions/closures'
import type { ClosureRow } from '@/utils/closures/server'
import {
  CLOSURE_DORMS,
  bentoRange,
  closureDormLabel,
  formatMealRange,
  formatRange,
  isValidPeriod,
  nightRange,
  type ClosurePeriod,
} from '@/utils/closures/rules'

const EMPTY: ClosureInput = { name: '', dorms: [], close_date: '', close_breakfast: true, open_date: '', open_breakfast: true }
const NETWORK_ERROR = '通信できませんでした。電波の良いところで、もう一度押してください。'
const FIELD = 'block w-full min-w-0 rounded-xl border border-gray-300 bg-white py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500'
const INPUT = `${FIELD} px-3`
// 日付と選択リストを横に並べる欄。高さをそろえ、狭い画面でも日付が収まるよう左右の余白を詰める
const PAIRED = `${FIELD} min-h-12 px-2`
// iPhone の日付欄は、標準の見た目のままだと幅の指定が効かず、右の欄に重なる
const DATE = `${PAIRED} appearance-none text-left`
const SECONDARY = 'rounded-xl border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 active:scale-95 active:bg-gray-100 transition-all duration-100 disabled:opacity-60'

function dormNames(c: ClosurePeriod): string {
  return CLOSURE_DORMS.filter(d => c.dorms.includes(d.code)).map(d => closureDormLabel(d.code)).join('・')
}

function formatTime(iso: string): string {
  const jst = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000)
  return `${jst.getUTCMonth() + 1}/${jst.getUTCDate()}`
}

// 閉寮で止まる範囲
function StopList({ period }: { period: ClosurePeriod }) {
  return (
    <ul className="space-y-0.5">
      <li>食事：{formatMealRange(period)}</li>
      {period.dorms.some(d => d !== 'joshi') && <li>当直：{formatRange(nightRange(period), 'の夜')}</li>}
      <li>弁当：{formatRange(bentoRange(period))}</li>
    </ul>
  )
}

export default function ClosureManager({ upcoming, past, isViewer }: { upcoming: ClosureRow[]; past: ClosureRow[]; isViewer: boolean }) {
  const [editing, setEditing] = useState<ClosureRow | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const formRef = useRef<HTMLDivElement>(null)

  function edit(c: ClosureRow | null) {
    setNotice(null)
    setEditing(c)
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const list = (items: ClosureRow[]) => (
    <ul className="divide-y divide-gray-100">
      {items.map(c => (
        <ClosureItem key={c.id} closure={c} isViewer={isViewer} onEdit={() => edit(c)} onCancelled={() => { setEditing(null); setNotice('閉寮を取り消しました') }} />
      ))}
    </ul>
  )

  return (
    <>
      {isViewer ? (
        <p className="rounded-xl bg-white shadow-sm px-4 py-3 text-sm text-gray-500">閲覧専用モードです。閉寮の登録・変更は管理者が行います。</p>
      ) : (
        <div ref={formRef} className="scroll-mt-20 space-y-3">
          {notice && (
            <p role="status" className="rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-700 animate-pop-in">{notice}</p>
          )}
          <ClosureForm
            key={editing?.id ?? 'new'}
            editing={editing}
            onStart={() => setNotice(null)}
            onQuit={() => setEditing(null)}
            onSaved={text => { setEditing(null); setNotice(text) }}
          />
        </div>
      )}

      <section className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
          <h2 className="text-sm font-bold text-gray-700">これからの閉寮</h2>
        </div>
        {upcoming.length === 0 ? <p className="px-4 py-4 text-sm text-gray-500">予定はありません。</p> : list(upcoming)}
      </section>

      {past.length > 0 && (
        <details className="group bg-white rounded-xl shadow-sm overflow-hidden">
          <summary className="px-4 py-2.5 bg-gray-50 cursor-pointer select-none active:bg-gray-200 transition-colors list-none flex items-center gap-2 [&::-webkit-details-marker]:hidden">
            <span className="text-gray-400 transition-transform duration-200 group-open:rotate-90" aria-hidden="true">›</span>
            <span className="text-sm font-bold text-gray-700">終わった閉寮・取り消した閉寮</span>
            <span className="text-xs text-gray-400">{past.length}件</span>
          </summary>
          {list(past)}
        </details>
      )}
    </>
  )
}

function ClosureForm({
  editing,
  onStart,
  onQuit,
  onSaved,
}: {
  editing: ClosureRow | null
  onStart: () => void
  onQuit: () => void
  onSaved: (text: string) => void
}) {
  const router = useAppRouter()
  const [values, setValues] = useState<ClosureInput>(
    editing
      ? {
          name: editing.name,
          dorms: editing.dorms,
          close_date: editing.close_date,
          close_breakfast: editing.close_breakfast,
          open_date: editing.open_date,
          open_breakfast: editing.open_breakfast,
        }
      : EMPTY,
  )
  const [impact, setImpact] = useState<ClosureImpact | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const confirmRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (impact) confirmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [impact])

  // 書き換えたら、確かめ直してもらう
  function set(patch: Partial<ClosureInput>) {
    setValues(prev => ({ ...prev, ...patch }))
    setImpact(null)
    setError(null)
    onStart()
  }

  const datesReady = !!values.close_date && !!values.open_date
  const valid = datesReady && isValidPeriod(values)

  function check() {
    setError(null)
    start(async () => {
      const result = await previewClosure(values, editing?.id ?? null).catch(() => ({ ok: false as const, message: NETWORK_ERROR }))
      if (result.ok) setImpact(result.impact)
      else setError(result.message)
    })
  }

  function save() {
    setError(null)
    start(async () => {
      const result = await saveClosure(values, editing?.id ?? null).catch(() => ({ ok: false as const, message: NETWORK_ERROR }))
      if (!result.ok) {
        setError(result.message)
        return
      }
      setValues(EMPTY)
      setImpact(null)
      onSaved(editing ? '閉寮を変更しました' : '閉寮を登録しました')
      router.refresh()
    })
  }

  return (
    <section className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100 flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-gray-700">{editing ? `「${editing.name}」を変更する` : '閉寮を登録する'}</h2>
        {editing && (
          <button type="button" onClick={onQuit} disabled={pending} className={`${SECONDARY} px-3 py-1 text-xs`}>変更をやめる</button>
        )}
      </div>
      <div className="p-4 space-y-4">
        <fieldset disabled={pending} className="space-y-4">
          <div>
            <p className="text-sm font-medium text-gray-700 mb-1.5">どの寮を閉めますか</p>
            <div className="flex flex-wrap gap-2">
              {CLOSURE_DORMS.map(d => {
                const selected = values.dorms.includes(d.code)
                return (
                  <button
                    key={d.code}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => set({ dorms: selected ? values.dorms.filter(c => c !== d.code) : [...values.dorms, d.code] })}
                    className={`rounded-xl border-2 px-3 py-2 text-sm font-bold active:scale-95 transition-all duration-100 ${
                      selected ? 'border-blue-600 bg-blue-50 text-blue-700 active:bg-blue-100' : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50 active:bg-gray-100'
                    }`}
                  >
                    {selected && '✓ '}{d.label}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block min-w-0">
              <span className="block text-sm font-medium text-gray-700 mb-1">閉める日</span>
              <input type="date" value={values.close_date} onChange={e => set({ close_date: e.target.value })} className={DATE} />
            </label>
            <label className="block min-w-0">
              <span className="block text-sm font-medium text-gray-700 mb-1">その日の食事</span>
              <select value={values.close_breakfast ? 'yes' : 'no'} onChange={e => set({ close_breakfast: e.target.value === 'yes' })} className={PAIRED}>
                <option value="yes">朝食まで出す</option>
                <option value="no">朝食も出さない</option>
              </select>
            </label>
            <label className="block min-w-0">
              <span className="block text-sm font-medium text-gray-700 mb-1">開ける日</span>
              <input type="date" value={values.open_date} min={values.close_date || undefined} onChange={e => set({ open_date: e.target.value })} className={DATE} />
            </label>
            <label className="block min-w-0">
              <span className="block text-sm font-medium text-gray-700 mb-1">その日の食事</span>
              <select value={values.open_breakfast ? 'yes' : 'no'} onChange={e => set({ open_breakfast: e.target.value === 'yes' })} className={PAIRED}>
                <option value="yes">朝食から出す</option>
                <option value="no">夕食から出す</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="block text-sm font-medium text-gray-700 mb-1">名前<span className="ml-1 text-xs font-normal text-gray-400">（生徒にも見えます）</span></span>
            <input type="text" value={values.name} maxLength={20} placeholder="年末年始" onChange={e => set({ name: e.target.value })} className={INPUT} />
          </label>
        </fieldset>

        {datesReady && (valid ? (
          <div className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-700">
            <p className="font-bold mb-1">止まるもの</p>
            <StopList period={values} />
          </div>
        ) : (
          <p className="text-xs text-red-600">止まる食事がありません。閉める日と開ける日を確かめてください。</p>
        ))}

        {error && <p role="alert" className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</p>}

        {impact ? (
          <div ref={confirmRef} role="alertdialog" aria-label="閉寮の確認" className="rounded-xl border-2 border-blue-300 bg-blue-50 p-4 space-y-3 animate-page-in">
            <p className="text-sm font-bold text-gray-900">{dormNames(values)}を閉めます</p>
            <ImpactList impact={impact} />
            <div className="flex gap-3">
              <button type="button" onClick={() => setImpact(null)} disabled={pending} className={`${SECONDARY} flex-1 py-2.5 text-sm`}>やめる</button>
              <button
                type="button"
                onClick={save}
                disabled={pending}
                className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-medium text-white hover:bg-blue-700 active:scale-95 active:bg-blue-800 transition-all duration-100 disabled:opacity-60"
              >
                {pending ? '保存しています…' : editing ? '変更する' : '登録する'}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={check}
            disabled={pending || !valid || values.dorms.length === 0 || !values.name.trim()}
            className="w-full rounded-xl bg-blue-600 py-3 text-sm font-medium text-white hover:bg-blue-700 active:scale-95 active:bg-blue-800 transition-all duration-100 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {pending ? '調べています…' : '影響を確かめて、登録へ進む'}
          </button>
        )}
      </div>
    </section>
  )
}

// 登録する前に見せる、影響するものの数
function ImpactList({ impact }: { impact: ClosureImpact }) {
  const nothing = impact.meals + impact.bento + impact.duties === 0
  return (
    <div className="space-y-2 text-sm text-gray-700">
      {nothing ? (
        <p>この期間に「食べる」と申告された食事、注文済みの弁当、記録済みの当直はありません。</p>
      ) : (
        <ul className="list-disc pl-5 space-y-1">
          {impact.meals > 0 && <li>「食べる」と申告済みの食事が{impact.meals}食あります。申告は消えませんが、食数に数えません。</li>}
          {impact.bento > 0 && <li>注文済みの弁当が{impact.bento}件あります。自動では取り消されないので、弁当注文アプリで取り消してください。</li>}
          {impact.duties > 0 && <li>記録済みの当直が{impact.duties}件あります。自動では消えないので、当直の画面で確かめてください。</li>}
        </ul>
      )}
      {impact.unknownStudents + impact.unknownTeachers > 0 && (
        <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
          男子寮のどちらの建物か分からない人（
          {[impact.unknownStudents > 0 && `生徒${impact.unknownStudents}人`, impact.unknownTeachers > 0 && `先生${impact.unknownTeachers}人`].filter(Boolean).join('・')}
          ）の食事は止まりません。{impact.unknownStudents > 0 && (
            <>生徒は<Link href="/admin/settings" className="underline active:opacity-60">設定の「部屋が登録されていない生徒」</Link>から、</>
          )}{impact.unknownTeachers > 0 && '先生は一覧の名前から、'}建物を入れてください。
        </p>
      )}
    </div>
  )
}

function ClosureItem({ closure: c, isViewer, onEdit, onCancelled }: { closure: ClosureRow; isViewer: boolean; onEdit: () => void; onCancelled: () => void }) {
  const router = useAppRouter()
  const [impact, setImpact] = useState<ClosureImpact | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  function ask() {
    setError(null)
    start(async () => {
      const result = await previewCancelClosure(c.id).catch(() => ({ ok: false as const, message: NETWORK_ERROR }))
      if (result.ok) setImpact(result.impact)
      else setError(result.message)
    })
  }
  function cancel() {
    setError(null)
    start(async () => {
      const result = await cancelClosure(c.id).catch(() => ({ ok: false as const, message: NETWORK_ERROR }))
      if (!result.ok) {
        setError(result.message)
        return
      }
      setImpact(null)
      onCancelled()
      router.refresh()
    })
  }

  return (
    <li className="px-4 py-3 space-y-2">
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-bold ${c.cancelled_at ? 'text-gray-400 line-through' : 'text-gray-800'}`}>{c.name}</p>
          <p className="text-xs text-gray-500 mt-0.5">{dormNames(c)}</p>
        </div>
        {!isViewer && !c.cancelled_at && (
          <div className="shrink-0 flex gap-2">
            <button type="button" onClick={onEdit} disabled={pending} className={`${SECONDARY} px-3 py-1.5 text-xs`}>変更</button>
            <button
              type="button"
              onClick={ask}
              disabled={pending}
              className="rounded-xl border border-red-300 bg-white px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 active:scale-95 active:bg-red-100 transition-all duration-100 disabled:opacity-60"
            >
              取り消す
            </button>
          </div>
        )}
      </div>
      <div className="text-xs text-gray-700 leading-relaxed"><StopList period={c} /></div>
      <p className="text-xs text-gray-400">
        {c.created_by_name}が{formatTime(c.created_at)}に登録
        {c.updated_by_name && `、${c.updated_by_name}が${formatTime(c.updated_at)}に変更`}
        {c.cancelled_at && `、${c.cancelled_by_name}が${formatTime(c.cancelled_at)}に取り消し`}
      </p>
      {impact && (
        <div role="alertdialog" aria-label="閉寮の取り消し" className="rounded-xl border-2 border-red-300 bg-red-50 p-3 space-y-2 animate-page-in">
          <p className="text-sm text-gray-800">
            「{c.name}」を取り消しますか？食事・当直・弁当は、閉寮の前の状態に戻ります。
            {impact.meals > 0 && `「食べる」と申告されていた${impact.meals}食も戻り、食数に入ります。`}
          </p>
          {impact.lateMeals > 0 && (
            <p className="text-sm text-gray-800">そのうち{impact.lateMeals}食は締切を過ぎていて、生徒は変えられません。</p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => setImpact(null)} disabled={pending} className={`${SECONDARY} flex-1 py-2 text-sm`}>やめる</button>
            <button
              type="button"
              onClick={cancel}
              disabled={pending}
              className="flex-1 rounded-xl bg-red-600 py-2 text-sm font-medium text-white hover:bg-red-700 active:scale-95 active:bg-red-800 transition-all duration-100 disabled:opacity-60"
            >
              {pending ? '取り消しています…' : '取り消す'}
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{error}</p>}
    </li>
  )
}
