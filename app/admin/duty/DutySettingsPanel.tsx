'use client'

import { useState, useTransition } from 'react'
import { useAppRouter } from '@/app/components/useAppRouter'
import { addDutyFeeRate, saveDutySchoolName } from '@/app/actions/duty'
import type { DutyFeeRate } from '@/utils/duty/server'

function formatDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return `${y}年${m}月${d}日`
}

// 当直の設定：謝礼の額（いつの当直からその額にするか）と、印刷する紙に出す学校名
export default function DutySettingsPanel({
  feeRates,
  schoolName,
  isViewer,
  today,
}: {
  feeRates: DutyFeeRate[]
  schoolName: string
  isViewer: boolean
  today: string
}) {
  const router = useAppRouter()
  const [from, setFrom] = useState(today)
  const [fee, setFee] = useState('')
  const [feePending, startFee] = useTransition()
  const [feeMessage, setFeeMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const [school, setSchool] = useState(schoolName)
  const [savedSchool, setSavedSchool] = useState(schoolName)
  const [schoolPending, startSchool] = useTransition()
  const [schoolMessage, setSchoolMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const current = feeRates.find(r => r.effective_from <= today)

  return (
    <section id="settings" className="scroll-mt-28 bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
        <h2 className="text-sm font-bold text-gray-700">当直の設定</h2>
      </div>
      <div className="p-4 space-y-5">
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-gray-800">謝礼の額（1泊）</h3>
          <p className="text-xs text-gray-500">
            今の額：{current ? `${current.fee_yen.toLocaleString('ja-JP')}円` : '未設定'}。
            額を変えると、指定した日からの当直に新しい額を使います。すでに記録した当直の額は変わりません。
          </p>
          {feeRates.length > 0 && (
            <ul className="rounded-lg border border-gray-100 divide-y divide-gray-100 text-sm">
              {feeRates.map(r => (
                <li key={r.effective_from} className="px-3 py-1.5 flex justify-between gap-3">
                  <span className="text-gray-600">{r.effective_from <= '2000-01-01' ? '最初から' : `${formatDate(r.effective_from)}の当直から`}</span>
                  <span className="tabular-nums text-gray-900">{r.fee_yen.toLocaleString('ja-JP')}円</span>
                </li>
              ))}
            </ul>
          )}
          {!isViewer && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs text-gray-600 space-y-1">
                <span className="block">いつの当直から</span>
                <input
                  type="date"
                  value={from}
                  onChange={e => { setFrom(e.target.value); setFeeMessage(null) }}
                  className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm text-gray-800"
                />
              </label>
              <label className="text-xs text-gray-600 space-y-1">
                <span className="block">額（円）</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={fee}
                  onChange={e => { setFee(e.target.value); setFeeMessage(null) }}
                  placeholder="4000"
                  className="w-28 rounded-lg border border-gray-300 px-2 py-1.5 text-sm text-gray-800"
                />
              </label>
              <button
                type="button"
                disabled={feePending || !fee.trim() || !from}
                onClick={() => {
                  const yen = Number(fee.replace(/[,，円\s]/g, '').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)))
                  startFee(async () => {
                    const result = await addDutyFeeRate(from, yen)
                    if (!result.ok) {
                      setFeeMessage({ type: 'error', text: result.message })
                      return
                    }
                    setFee('')
                    setFeeMessage({ type: 'ok', text: '保存しました' })
                    router.refresh()
                  })
                }}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 active:scale-95 active:bg-blue-800 transition-all duration-100 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {feePending ? '保存しています…' : '額を変える'}
              </button>
            </div>
          )}
          {feeMessage && (
            <p role={feeMessage.type === 'ok' ? 'status' : 'alert'} className={`text-xs ${feeMessage.type === 'ok' ? 'text-green-700' : 'text-red-600'}`}>
              {feeMessage.text}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-bold text-gray-800">印刷する紙の学校名</h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={school}
              onChange={e => { setSchool(e.target.value); setSchoolMessage(null) }}
              disabled={isViewer || schoolPending}
              maxLength={50}
              className="flex-1 min-w-0 rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-800 disabled:bg-gray-50"
            />
            {!isViewer && (
              <button
                type="button"
                disabled={schoolPending || school.trim() === savedSchool.trim()}
                onClick={() => {
                  startSchool(async () => {
                    const result = await saveDutySchoolName(school)
                    if (!result.ok) {
                      setSchoolMessage({ type: 'error', text: result.message })
                      return
                    }
                    setSavedSchool(school)
                    setSchoolMessage({ type: 'ok', text: '保存しました' })
                    router.refresh()
                  })
                }}
                className="shrink-0 rounded-xl bg-green-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-green-700 active:scale-95 active:bg-green-800 transition-all duration-100 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                保存
              </button>
            )}
          </div>
          {schoolMessage && (
            <p role={schoolMessage.type === 'ok' ? 'status' : 'alert'} className={`text-xs ${schoolMessage.type === 'ok' ? 'text-green-700' : 'text-red-600'}`}>
              {schoolMessage.text}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
