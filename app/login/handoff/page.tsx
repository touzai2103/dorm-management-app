import Image from 'next/image'

// ホーム画面に追加したアプリでLINEログインを始め、LINEで許可したあと、
// 普段使うブラウザ（Safari・Chrome）でこの画面が開いたとき。
// ログインはアプリに引き継がれるので、アプリに戻ってもらう。
export default function LineHandoffPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#a9b4ba] animate-page-in">
      <div className="max-w-sm w-full space-y-6 p-8 bg-white rounded-2xl shadow-lg">
        <div className="text-center">
          <Image
            src="/icon-192.png"
            alt="アプリロゴ"
            width={80}
            height={80}
            className="mx-auto mb-4 rounded-2xl shadow-sm"
            priority
          />
          <h1 className="text-xl font-bold text-gray-900">LINEでの確認ができました</h1>
        </div>

        <div className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-700 leading-relaxed">
          <p className="font-medium">ホーム画面のアプリに戻ってください。</p>
          <p className="mt-1">アプリを開くと、自動でログインします。</p>
        </div>

        <div className="border-t border-gray-100 pt-4 text-xs text-gray-500 leading-relaxed">
          <p>ホーム画面のアプリではなく、このブラウザで使う場合は、下のボタンを押してください。</p>
          <a
            href="/api/auth/line"
            className="mt-2 block w-full rounded-xl border border-gray-300 bg-white py-2.5 text-center text-sm text-gray-700 hover:bg-gray-50 active:scale-95 active:bg-gray-100 transition-all duration-100"
          >
            このブラウザでログインする
          </a>
        </div>
      </div>
    </div>
  )
}
