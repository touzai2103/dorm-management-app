import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import NoZoomOnInput from "./components/NoZoomOnInput";
import CleanExternalBrowserParam from "./components/CleanExternalBrowserParam";
import ScrollRestorer from "./components/ScrollRestorer";
import PullToRefresh from "./components/PullToRefresh";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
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
