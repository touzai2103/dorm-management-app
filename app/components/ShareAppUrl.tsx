'use client'

import { useState } from 'react'

// 新入生にこのアプリのURLを渡すための欄：URLのコピー（LINEに貼り付ける）とQRコードの表示
export default function ShareAppUrl({ url, qrSvg }: { url: string; qrSvg: string }) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)
  const [showQr, setShowQr] = useState(false)

  async function copy() {
    setCopyError(false)
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setCopyError(true)
    }
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-2">
      <p className="break-all select-all text-xs text-gray-600">{url}</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={copy}
          className={`flex-1 rounded-xl py-2.5 text-sm font-medium text-white transition-all duration-100 active:scale-95 ${
            copied ? 'bg-green-500' : 'bg-blue-600 hover:bg-blue-700 active:bg-blue-800'
          }`}
        >
          {copied ? 'コピーしました ✓' : 'URLをコピーする'}
        </button>
        <button
          type="button"
          onClick={() => setShowQr(v => !v)}
          aria-expanded={showQr}
          className="flex-1 rounded-xl border border-gray-300 bg-white py-2.5 text-sm text-gray-700 transition-all duration-100 hover:bg-gray-50 active:scale-95 active:bg-gray-100"
        >
          {showQr ? 'QRコードを閉じる' : 'QRコードを表示'}
        </button>
      </div>
      {copyError && (
        <p className="text-xs text-red-600">コピーできませんでした。上のURLを長押しして、コピーしてください。</p>
      )}
      {showQr && (
        <div className="flex flex-col items-center gap-1 pt-1">
          {/* QRコードはサーバーで作ったSVG（このアプリのURLだけを入れている） */}
          <div className="w-48 h-48 bg-white p-2 rounded-lg" dangerouslySetInnerHTML={{ __html: qrSvg }} />
          <p className="text-xs text-gray-500">生徒のスマートフォンのカメラで読み取ってもらいます</p>
        </div>
      )}
    </div>
  )
}
