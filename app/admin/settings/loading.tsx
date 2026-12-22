import AdminHeader from '@/app/admin/components/AdminHeader'

// 押した瞬間にタブを切り替えて、読み込み中であることを伝える
export default function Loading() {
  return (
    <div className="min-h-screen bg-[#a9b4ba]">
      <AdminHeader active="settings" />
      <main className="px-4 py-6 max-w-3xl mx-auto space-y-6" aria-busy="true">
        <p className="text-center text-sm text-gray-700">読み込んでいます…</p>
        {[0, 1, 2].map(i => (
          <div key={i} className="h-28 rounded-xl bg-white shadow-sm animate-pulse" />
        ))}
      </main>
    </div>
  )
}
