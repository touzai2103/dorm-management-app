import type { Metadata, Viewport } from "next";
import { Geist_Mono } from "next/font/google";
import "./globals.css";
import NoZoomOnInput from "./components/NoZoomOnInput";
import CleanExternalBrowserParam from "./components/CleanExternalBrowserParam";
import ScrollRestorer from "./components/ScrollRestorer";
import PullToRefresh from "./components/PullToRefresh";
import splashScreens from "./splash-screens.json";

// 文字の形は端末に入っているものを使う（app/globals.css の body）。読み込むのは時計の数字の形（font-mono）だけ
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // 拡大を止める maximumScale は付けない（指で広げて拡大できるようにする）。
  // 入力欄を押したときの iPhone の自動拡大は、NoZoomOnInput（入力中だけ拡大を止める）で防いでいる
}

export const metadata: Metadata = {
  title: "DORM",
  // iPhoneで「ホーム画面に追加」したときの名前
  appleWebApp: { title: "DORM" },
  description: "私たちの生活は誰かの仕事で成り立っています",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ja"
      className={`${geistMono.variable} h-full antialiased`}
      // 見た目の色の指定（CSS）が届く前でも白くならないよう、背景の色だけ直接書いておく（app/globals.css と同じ色）
      style={{ backgroundColor: '#a9b4ba' }}
    >
      <head>
        {/* ホーム画面のアプリ（iPhone・iPad）を起動したとき、サーバーの応答を待つあいだに出す画像。
            ないと真っ白な画面で止まって見える。画像は scripts/generate-splash.mjs で作る（端末の大きさごと）。
            metadata に書くと、このバージョンの Next.js では body の後ろのほうに遅れて出るため、head に直接書く。
            iOS は「ホーム画面に追加」したときに画像を覚えるので、追加し直すまで反映されない */}
        {splashScreens.map(s => (
          <link key={s.url} rel="apple-touch-startup-image" href={s.url} media={s.media} />
        ))}
      </head>
      <body className="min-h-full flex flex-col">
        <ScrollRestorer />
        <PullToRefresh />
        <NoZoomOnInput />
        <CleanExternalBrowserParam />
        {children}
      </body>
    </html>
  );
}
