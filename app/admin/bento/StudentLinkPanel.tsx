'use client'

import { useEffect, useState, useTransition } from 'react'
import { useAppRouter } from '@/app/components/useAppRouter'
import { linkStudentManually, unlinkStudent } from '@/app/actions/bento'
import InlineConfirmButton from '@/app/components/InlineConfirmButton'

type StudentInfo = {
  id: string
  name: string
  furigana: string
  phone: string
  dormitory: string
  enrollmentYear: number | null
}

export type LinkPanelData = {
  newlyLinkedCount: number
  ambiguous: { local: StudentInfo; candidates: StudentInfo[] }[]
  unmatchedLocal: StudentInfo[]
  unmatchedAppSheet: StudentInfo[]
  staleLinks: { local: StudentInfo; appsheetName: string | null }[]
  linked: { local: StudentInfo; appsheetName: string | null }[]
  enrolledLocalCount: number
  // 弁当の対象外として照合しない先生の人数
  excludedTeacherCount: number
}

function describe(s: StudentInfo): string {
  const parts = [s.furigana, s.phone, s.dormitory, s.enrollmentYear ? `${s.enrollmentYear}年度入学` : ''].filter(Boolean)
  return parts.join('・')
}

function Section({ title, count, note, children }: {
  title: string
  count: number
  note?: string
  children: React.ReactNode
}) {
  return (
    <section className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
        <span className="text-sm font-bold text-gray-700">{title}</span>
        <span className="text-xs text-gray-400 ml-2">{count}人</span>
        {note && <p className="text-xs text-gray-500 mt-1">{note}</p>}
      </div>
      {children}
    </section>
  )
}

function ManualLinkRow({ student, options, isViewer, mode = 'link', currentAppSheetName }: {
  student: StudentInfo
  options: StudentInfo[]
  isViewer: boolean
  mode?: 'link' | 'change'
  currentAppSheetName?: string | null
}) {
  const router = useAppRouter()
  const [selected, setSelected] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  return (
    <li className="px-4 py-3 space-y-2">
      <div>
        <div className="text-sm font-medium text-gray-800">{student.name}</div>
        <div className="text-xs text-gray-500">{describe(student)}</div>
        {mode === 'change' && (
          <div className="text-xs text-gray-500">名簿: {currentAppSheetName ?? '（見つかりません）'}</div>
        )}
      </div>
      {!isViewer && mode === 'change' && options.length === 0 && (
        <p className="text-xs text-gray-400">変更先にできる（まだ照合されていない）名簿の生徒がいません</p>
      )}
      {!isViewer && (mode === 'link' || options.length > 0) && (
        <div className="flex gap-2">
          <select
            value={selected}
            onChange={e => setSelected(e.target.value)}
            className="flex-1 min-w-0 rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
          >
            <option value="">{mode === 'change' ? '変更先を名簿から選ぶ' : '名簿から選ぶ'}</option>
            {options.map(o => (
              <option key={o.id} value={o.id}>{o.name}（{describe(o)}）</option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selected || pending}
            onClick={() => {
              setError(null)
              start(async () => {
                const result = await linkStudentManually(student.id, selected, mode)
                if (result?.error) {
                  setError(result.error)
                  return
                }
                router.refresh()
              })
            }}
            className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white disabled:opacity-40 hover:bg-blue-700 active:bg-blue-800"
          >
            {pending ? '保存中...' : mode === 'change' ? '変更' : '決定'}
          </button>
        </div>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </li>
  )
}

function UnlinkRow({ student, appsheetName, isViewer }: {
  student: StudentInfo
  appsheetName: string | null
  isViewer: boolean
}) {
  const router = useAppRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  return (
    <li className="px-4 py-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-medium text-gray-800">{student.name}</div>
          <div className="text-xs text-gray-500">
            名簿: {appsheetName ?? '（見つかりません）'}
          </div>
        </div>
      </div>
      {!isViewer && (
        <InlineConfirmButton
          label="照合を取り消す"
          pendingLabel="取り消しています..."
          pending={pending}
          steps={[{
            title: '照合を取り消す',
            message: `「${student.name}」の照合を取り消しますか？取り消すと、この生徒は弁当を注文できなくなります。`,
            confirmLabel: '取り消す',
          }]}
          onConfirm={() => {
            setError(null)
            start(async () => {
              const result = await unlinkStudent(student.id)
              if (result?.error) {
                setError(result.error)
                return
              }
              router.refresh()
            })
          }}
        />
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </li>
  )
}

export default function StudentLinkPanel({ data, isViewer }: { data: LinkPanelData; isViewer: boolean }) {
  const router = useAppRouter()
  // 照合の欄は公開設定より後に表示されるため、今回新たに照合できた生徒は公開設定の一覧にまだ出ていない。
  // 一度だけ画面を読み直して一覧に反映する（読み直した後は新たな照合が0人になるので繰り返さない）。
  // 読み直すと件数が0になるので、「今回N人を照合しました」の表示は最初の値を覚えておく
  const [newlyLinkedCount] = useState(data.newlyLinkedCount)
  useEffect(() => {
    if (data.newlyLinkedCount > 0) router.refresh()
  }, [data.newlyLinkedCount, router])
  const linkedCount = data.linked.length
  const remaining = data.enrolledLocalCount - linkedCount
  const exceptionCount = data.ambiguous.length + data.unmatchedLocal.length + data.staleLinks.length

  return (
    <>
      <section className="bg-white rounded-xl shadow-sm px-4 py-4">
        <h2 className="text-sm font-bold text-gray-700">名簿の照合</h2>
        <p className="text-xs text-gray-500 mt-1">
          寮アプリの生徒が、弁当注文アプリの名簿の誰にあたるかを、電話番号、一致しなければふりがなで自動的に照らし合わせます。照合できた生徒だけが弁当を注文できます。
        </p>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-3xl font-bold text-gray-800">{linkedCount}</span>
          <span className="text-sm text-gray-500">/ {data.enrolledLocalCount}人 照合済み</span>
          {remaining > 0 && <span className="text-xs text-amber-600 ml-2">残り{remaining}人</span>}
        </div>
        {data.excludedTeacherCount > 0 && (
          <p className="mt-1 text-xs text-gray-500">教師（{data.excludedTeacherCount}人）は弁当の対象外のため照合しません</p>
        )}
        {newlyLinkedCount > 0 && (
          <p className="mt-2 text-xs text-green-700">今回、{newlyLinkedCount}人を自動で照合しました</p>
        )}
        <p className={`mt-2 text-sm ${exceptionCount > 0 ? 'text-amber-700' : 'text-gray-600'}`}>
          {exceptionCount > 0
            ? `確認が必要な生徒が${exceptionCount}人います`
            : '確認が必要な生徒はいません'}
        </p>
      </section>

      {data.ambiguous.length > 0 && (
        <Section
          title="候補が複数ある生徒"
          count={data.ambiguous.length}
          note="電話番号またはふりがなが一致する生徒が複数いるか、電話番号とふりがなが別の生徒を指しています。正しい生徒を選んでください。"
        >
          <ul className="divide-y divide-gray-100">
            {data.ambiguous.map(({ local, candidates }) => (
              <ManualLinkRow key={local.id} student={local} options={candidates} isViewer={isViewer} />
            ))}
          </ul>
        </Section>
      )}

      {data.unmatchedLocal.length > 0 && (
        <Section
          title="一致する生徒がいない"
          count={data.unmatchedLocal.length}
          note="電話番号もふりがなも名簿と一致しませんでした。名簿から本人を選ぶか、弁当注文アプリの登録内容を直してからページを開き直してください。"
        >
          <ul className="divide-y divide-gray-100">
            {data.unmatchedLocal.map(local => (
              <ManualLinkRow key={local.id} student={local} options={data.unmatchedAppSheet} isViewer={isViewer} />
            ))}
          </ul>
        </Section>
      )}

      {data.staleLinks.length > 0 && (
        <Section
          title="名簿で在籍でなくなった生徒"
          count={data.staleLinks.length}
          note="照合した名簿の生徒が、弁当注文アプリで退寮済みになっているか、見つかりません。寮アプリ側でも退寮の処理をするか、照合を取り消してください。"
        >
          <ul className="divide-y divide-gray-100">
            {data.staleLinks.map(({ local, appsheetName }) => (
              <UnlinkRow key={local.id} student={local} appsheetName={appsheetName} isViewer={isViewer} />
            ))}
          </ul>
        </Section>
      )}

      {data.unmatchedAppSheet.length > 0 && (
        <details className="group bg-white rounded-xl shadow-sm overflow-hidden">
          <summary className="px-4 py-2.5 bg-gray-50 cursor-pointer select-none text-sm font-bold text-gray-700 active:bg-gray-200 transition-colors">
            寮アプリに登録されていない名簿の生徒
            <span className="text-xs font-normal text-gray-400 ml-2">{data.unmatchedAppSheet.length}人</span>
          </summary>
          <p className="px-4 pt-2 text-xs text-gray-500">
            弁当注文アプリでは在籍中ですが、寮アプリのどの生徒とも照合できていません（まだ寮アプリに登録していない生徒です）。
          </p>
          <ul className="divide-y divide-gray-100">
            {data.unmatchedAppSheet.map(s => (
              <li key={s.id} className="px-4 py-2 text-sm text-gray-800 flex justify-between gap-2">
                <span className="font-medium">{s.name}</span>
                <span className="text-xs text-gray-500 text-right">{describe(s)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {data.linked.length > 0 && (
        <details className="group bg-white rounded-xl shadow-sm overflow-hidden">
          <summary className="px-4 py-2.5 bg-gray-50 cursor-pointer select-none text-sm font-bold text-gray-700 active:bg-gray-200 transition-colors">
            照合済みの生徒
            <span className="text-xs font-normal text-gray-400 ml-2">{data.linked.length}人</span>
          </summary>
          <ul className="divide-y divide-gray-100">
            {data.linked.map(({ local, appsheetName }) => (
              <ManualLinkRow
                key={local.id}
                student={local}
                options={data.unmatchedAppSheet}
                isViewer={isViewer}
                mode="change"
                currentAppSheetName={appsheetName}
              />
            ))}
          </ul>
        </details>
      )}
    </>
  )
}
