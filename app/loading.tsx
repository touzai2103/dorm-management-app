import Image from 'next/image'

export default function Loading() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#a9b4ba]">
      <div className="relative flex items-center justify-center w-32 h-32">
        {/* 浮かび上がるZ */}
        <span className="animate-float-z1 absolute top-0 right-4 text-2xl font-bold text-gray-700 select-none">Z</span>
        <span className="animate-float-z2 absolute top-1 right-9 text-lg font-bold text-gray-600 select-none">z</span>
        <span className="animate-float-z3 absolute top-3 right-14 text-sm font-bold text-gray-500 select-none">z</span>

        {/* ロゴ（呼吸するようにゆっくり拡縮）。ホーム画面のアプリと同じ黄色いアイコンを、角を丸めて出す */}
        <div className="animate-breathe rounded-3xl overflow-hidden shadow-sm">
          <Image src="/icon-192.png" alt="ロゴ" width={96} height={96} priority />
        </div>
      </div>

      <p className="mt-4 text-sm text-gray-700 animate-pulse">読み込み中...</p>
    </div>
  )
}
