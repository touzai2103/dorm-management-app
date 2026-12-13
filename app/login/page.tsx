import Image from 'next/image'
import { LineLoginLink, LineLoginProvider, LineLoginWaiting } from './LineLogin'

// 画面には英語のエラー名を出さず、ふつうの言葉で、何をすればよいかを案内する
type LoginError = { message: string; steps?: string[]; retryButton?: boolean }
const ERROR_MESSAGES: Record<string, LoginError> = {
  // LINEで承認したあと、ログインを始めたのとは別のブラウザに戻った（自動のやり直しでも通らなかった）
  invalid_state: {
    message: 'ログインを確認できませんでした。下のボタンからやり直してください。',
    steps: [
      '下の「もう一度ログインする」を押す',
      'LINEの画面が出たら「許可する」を押す',
    ],
    retryButton: true,
  },
  // LINEの画面で「キャンセル」などを押した
  line_cancelled: {
    message: 'LINEでのログインが取り消されました。ログインするには、下の「LINEでログイン」を押し、LINEの画面で「許可する」を押してください。',
  },
}
// LINEやログインの仕組みとのやりとりの失敗（一時的なもの）
const DEFAULT_ERROR: LoginError = {
  message: 'ログインできませんでした。少し時間をおいて、下の「LINEでログイン」をもう一度押してください。何度やってもできないときは、寮のスタッフに伝えてください。',
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { error } = await searchParams
  return (
    <LineLoginProvider>
      <div className="min-h-screen flex items-center justify-center bg-[#a9b4ba] animate-page-in">
        <div className="max-w-sm w-full space-y-8 p-8 bg-white rounded-2xl shadow-lg">
          <div className="text-center">
            <Image
              src="/icon-192.png"
              alt="アプリロゴ"
              width={80}
              height={80}
              className="mx-auto mb-4 rounded-2xl shadow-sm"
              priority
            />
            <h1 className="text-2xl font-bold text-gray-900">DORM</h1>
            <p className="mt-2 text-sm text-gray-500">
              LINEアカウントでログインしてください
            </p>
          </div>

          <LineLoginWaiting />

          {error && (
            <div
              role="alert"
              className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3 leading-relaxed"
            >
              <p>{(ERROR_MESSAGES[error] ?? DEFAULT_ERROR).message}</p>
              {ERROR_MESSAGES[error]?.steps && (
                <ol className="mt-2 list-decimal pl-5 space-y-1">
                  {ERROR_MESSAGES[error].steps!.map(step => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              )}
              {ERROR_MESSAGES[error]?.retryButton && (
                <>
                  {/* openExternalBrowser=1：LINEの中で押すと、LINEが Safari・Chrome で開く。
                      行き先はログインの開始なので、開いたブラウザでそのままログインをやり直す（Safari・Chromeで押したときも同じ） */}
                  <LineLoginLink
                    href="/api/auth/line?openExternalBrowser=1"
                    className="mt-3 block w-full rounded-xl bg-blue-600 py-2.5 text-center text-sm font-medium text-white hover:bg-blue-700 active:scale-95 active:bg-blue-800 transition-all duration-100"
                  >
                    もう一度ログインする
                  </LineLoginLink>
                  <p className="mt-2 text-xs">
                    ボタンを押しても画面が変わらないときは、画面の右下（または右上）のメニューから「ブラウザで開く」を選んでください。
                  </p>
                </>
              )}
            </div>
          )}

          <div className="space-y-3">
            <LineLoginLink
              href="/api/auth/line"
              className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-[#00B900] text-white rounded-xl font-medium hover:bg-[#00a000] active:scale-95 active:bg-[#009000] transition-all duration-100"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
                <path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.630 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314" />
              </svg>
              LINEでログイン
            </LineLoginLink>
          </div>
        </div>
      </div>
    </LineLoginProvider>
  )
}
