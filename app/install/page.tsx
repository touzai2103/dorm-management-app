'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BACK_BUTTON_CLASS, BackChevron } from '@/app/components/BackLink'

function Step({ number, text }: { number: number; text: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="shrink-0 w-6 h-6 rounded-full bg-gray-800 text-white text-xs font-bold flex items-center justify-center mt-0.5">
        {number}
      </span>
      <p className="text-sm text-gray-700 leading-relaxed">{text}</p>
    </div>
  )
}

function SectionHeader({ bgClass, icon, title }: { bgClass: string; icon: React.ReactNode; title: string }) {
  return (
    <div className={`px-4 py-3 ${bgClass} flex items-center gap-2`}>
      {icon}
      <span className="text-white font-bold text-sm">{title}</span>
    </div>
  )
}

const AppleIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white" className="w-5 h-5">
    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/>
  </svg>
)

const AndroidIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white" className="w-5 h-5">
    <path d="M17.523 15.341a.5.5 0 0 1-.023.094l-1.591 4.932a.5.5 0 0 1-.928.085L13.6 17.5H10.4l-1.381 2.952a.5.5 0 0 1-.928-.085L6.5 15.435a.5.5 0 0 1-.023-.094A6.5 6.5 0 1 1 17.523 15.341zM8.854 3.146a.5.5 0 1 0-.708.708l.5.5a.5.5 0 0 0 .708-.708l-.5-.5zm6 0a.5.5 0 1 0-.708.708l.5.5a.5.5 0 0 0 .708-.708l-.5-.5zM9.5 9a.5.5 0 1 0 0 1 .5.5 0 0 0 0-1zm5 0a.5.5 0 1 0 0 1 .5.5 0 0 0 0-1z"/>
  </svg>
)

// LINEアプリの中のブラウザ（「ホーム画面に追加」がない）で開いているか
function isLineInAppBrowser(): boolean {
  return / Line\//i.test(navigator.userAgent)
}

function IOSSteps() {
  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      <SectionHeader bgClass="bg-gray-800" icon={<AppleIcon />} title="iPhone / iPad" />

      {/* Safari */}
      <div className="px-4 pt-4 pb-3">
        <p className="text-xs font-bold text-gray-500 mb-3">Safari の場合</p>
        <div className="space-y-3">
          <Step number={1} text="Safariでこのページを開く" />
          <Step number={2} text="画面右下の「…」（三点リーダー）をタップ" />
          <Step number={3} text="共有ボタン（四角から上矢印が出たアイコン）をタップ" />
          <Step number={4} text="「表示を増やす」をタップ" />
          <Step number={5} text="「ホーム画面に追加」をタップ" />
          <Step number={6} text="右上の「追加」をタップして完了" />
        </div>
      </div>

      <div className="mx-4 border-t border-gray-100" />

      {/* Chrome on iOS */}
      <div className="px-4 pt-3 pb-4">
        <p className="text-xs font-bold text-gray-500 mb-3">Chrome の場合</p>
        <div className="space-y-3">
          <Step number={1} text="Chromeでこのページを開く" />
          <Step number={2} text="上部アドレスバーの右端にある共有ボタン（四角から上矢印が出たアイコン）をタップ" />
          <Step number={3} text="「表示を増やす」をタップ" />
          <Step number={4} text="「ホーム画面に追加」をタップ" />
          <Step number={5} text="右上の「追加」をタップして完了" />
        </div>
      </div>
    </div>
  )
}

function AndroidSteps() {
  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      <SectionHeader bgClass="bg-green-700" icon={<AndroidIcon />} title="Android" />

      {/* Chrome on Android */}
      <div className="px-4 pt-4 pb-3">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xs font-bold bg-blue-100 text-blue-700 rounded-full px-2.5 py-0.5">Chrome（推奨）</span>
        </div>
        <div className="space-y-3">
          <Step number={1} text="Chromeでこのページを開く" />
          <Step number={2} text="右上の「⋮」（メニュー）をタップ" />
          <Step number={3} text="「ホーム画面に追加」または「アプリをインストール」を選択" />
          <Step number={4} text="「追加」または「インストール」をタップして完了" />
        </div>
        <div className="mt-3 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2.5">
          <p className="text-xs text-blue-700">💡 「ホーム画面に追加」が見つからない場合、Chromeを最新版に更新してください。</p>
        </div>
      </div>

      <div className="mx-4 border-t border-gray-100" />

      {/* Other browsers on Android */}
      <div className="px-4 pt-3 pb-4">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xs font-bold bg-gray-100 text-gray-600 rounded-full px-2.5 py-0.5">その他のブラウザ</span>
        </div>
        <div className="space-y-3">
          <Step number={1} text="ブラウザのメニュー（「⋮」や「≡」など）を開く" />
          <Step number={2} text="「ホーム画面に追加」または「ショートカットを追加」を選択" />
        </div>
        <div className="mt-3 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5">
          <p className="text-xs text-gray-600">ブラウザによってメニューの表示が異なります。該当する項目が見つからない場合はChromeのご利用をお試しください。</p>
        </div>
      </div>
    </div>
  )
}

function OtherDeviceSteps({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="group bg-white rounded-xl shadow-sm overflow-hidden">
      <summary className="px-4 py-3 cursor-pointer select-none active:bg-gray-100 transition-colors list-none flex items-center gap-2 [&::-webkit-details-marker]:hidden">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 text-gray-400 transition-transform duration-200 group-open:rotate-90">
          <path fillRule="evenodd" d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
        </svg>
        <span className="text-sm text-gray-600">{label}</span>
      </summary>
      <div className="border-t border-gray-100">{children}</div>
    </details>
  )
}

type Device = 'ios' | 'android' | 'other'

// 開いている端末（iPadOS の Safari は Mac と名乗るので、タッチできるかで見分ける）
function detectDevice(): Device {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'other'
}

export default function InstallPage() {
  const router = useRouter()
  // LINEの中で開いているときだけ、外のブラウザで開き直すためのURLを入れる
  const [externalUrl, setExternalUrl] = useState<string | null>(null)
  // 開いている端末の手順だけを出し、もう一方は折りたたむ（わかるまでは両方出す）
  const [device, setDevice] = useState<Device | null>(null)
  useEffect(() => {
    if (isLineInAppBrowser()) setExternalUrl(`${window.location.origin}/?openExternalBrowser=1`)
    setDevice(detectDevice())
  }, [])

  const handleBack = () => {
    if (window.history.length > 1) {
      router.back()
    } else {
      router.replace('/')
    }
  }

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <div className="max-w-lg mx-auto">
        <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
          <button type="button" onClick={handleBack} className={BACK_BUTTON_CLASS}>
            <BackChevron />
            <span className="text-sm font-medium">戻る</span>
          </button>
          <h1 className="text-base font-bold text-gray-900">ホーム画面に追加する</h1>
        </header>

        <div className="p-4 space-y-4">
          {externalUrl && (
            <div role="alert" className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 space-y-2 text-sm text-amber-800">
              <p className="font-bold">LINEの中で開いているため、このままではホーム画面に追加できません。</p>
              <p>下のボタンを押して、Safari や Chrome で開き直してください。開かないときは、画面右下（または右上）のメニューから「ブラウザで開く」を選んでください。</p>
              {/* openExternalBrowser=1 を付けたURLは、LINEがアプリの外のブラウザで開く（画面内の移動ではなく、ページを読み込み直す必要があるため a を使う） */}
              <a
                href={externalUrl}
                className="block w-full rounded-xl bg-blue-600 py-2.5 text-center text-sm font-medium text-white hover:bg-blue-700 active:scale-95 active:bg-blue-800 transition-all duration-100"
              >
                Safari・Chromeで開き直す
              </a>
            </div>
          )}

          <p className="text-sm text-gray-700">
            このアプリをスマートフォンのホーム画面に追加すると、アプリのように起動できます。
          </p>

          {device === 'ios' ? (
            <>
              <IOSSteps />
              <OtherDeviceSteps label="Android の手順"><AndroidSteps /></OtherDeviceSteps>
            </>
          ) : device === 'android' ? (
            <>
              <AndroidSteps />
              <OtherDeviceSteps label="iPhone・iPad の手順"><IOSSteps /></OtherDeviceSteps>
            </>
          ) : (
            <>
              <IOSSteps />
              <AndroidSteps />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
