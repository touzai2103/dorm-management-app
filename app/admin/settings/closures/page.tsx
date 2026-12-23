import { after } from 'next/server'
import { redirect } from 'next/navigation'
import BackLink from '@/app/components/BackLink'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { getAdminRole } from '@/utils/isAdmin'
import { jstToday } from '@/utils/duty/dates'
import { fetchAllClosures } from '@/utils/closures/server'
import { mealRange } from '@/utils/closures/rules'
import { syncRooms } from '@/utils/appsheet/roomSync'
import ClosureManager from './ClosureManager'

export const dynamic = 'force-dynamic'

export default async function ClosuresPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const role = await getAdminRole(user.id)
  if (!role) redirect('/')

  const admin = createAdminClient()
  const closures = await fetchAllClosures(admin)
  // 登録するときに生徒の建物が新しくなっているよう、画面を返したあとで弁当注文アプリの部屋を取り込む
  if (closures && role === 'admin') after(async () => { await syncRooms(admin) })

  const today = jstToday()
  const isUpcoming = (c: NonNullable<typeof closures>[number]) => !c.cancelled_at && mealRange(c).to >= today

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
        <BackLink href="/admin/settings" label="設定" />
        <h1 className="text-base font-bold text-gray-900">閉寮</h1>
      </header>
      <main className="px-4 py-6 max-w-3xl mx-auto space-y-6">
        {closures === null ? (
          <p role="alert" className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            閉寮を読み込めませんでした。時間をおいてページを開き直してください。
          </p>
        ) : (
          <ClosureManager
            upcoming={closures.filter(isUpcoming).sort((a, b) => a.close_date.localeCompare(b.close_date))}
            past={closures.filter(c => !isUpcoming(c))}
            isViewer={role === 'viewer'}
          />
        )}
      </main>
    </div>
  )
}
