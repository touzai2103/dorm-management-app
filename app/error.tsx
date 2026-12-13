'use client'

// 画面の中で予期しないエラーが起きたときの受け皿（英語のエラー画面の代わりに出す）
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="min-h-screen bg-[#a9b4ba] flex items-center justify-center px-6">
      <div className="max-w-sm w-full bg-white rounded-xl shadow-sm p-6 text-center space-y-4">
        <p className="text-base font-bold text-gray-800">うまく表示できませんでした</p>
        <p className="text-sm text-gray-600 leading-relaxed">
          電波の良いところで、もう一度お試しください。
        </p>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white active:bg-blue-700"
          >
            再読み込み
          </button>
          <button
            type="button"
            onClick={() => reset()}
            className="w-full rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 active:bg-gray-100"
          >
            元の画面に戻る
          </button>
        </div>
      </div>
    </div>
  )
}
