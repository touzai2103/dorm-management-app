import BackLink from '@/app/components/BackLink'
import { signOut } from '@/app/actions/auth'
import { createAdminClient } from '@/utils/supabase/admin'
import { getCurrentBentoStudent } from '@/utils/bento/student'
import { isBentoEnabledFor } from '@/utils/bento/availability'

// ログイン中の生徒に弁当が公開されているかで内容が変わるため、ビルド時に作らず毎回その場で作る
export const dynamic = 'force-dynamic'

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

function deadlineExample() {
  const jstNow = new Date(Date.now() + 9 * 60 * 60 * 1000)
  const target = new Date(Date.UTC(jstNow.getUTCFullYear(), jstNow.getUTCMonth(), jstNow.getUTCDate() + 4))
  const deadline = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate() - 2))
  const fmt = (d: Date) => `${d.getUTCMonth() + 1}月${d.getUTCDate()}日（${WEEKDAYS[d.getUTCDay()]}）`
  return `例：${fmt(target)}の食事は、${fmt(deadline)}の24時が締切です。`
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="bg-white rounded-2xl shadow-sm p-5 space-y-3">
    <h2 className="text-sm font-bold text-gray-800">{title}</h2>
    {children}
  </section>
)

const Step = ({ num, text }: { num: number; text: string }) => (
  <div className="flex items-start gap-3">
    <span className="shrink-0 w-6 h-6 rounded-full bg-blue-500 text-white text-xs font-bold flex items-center justify-center mt-0.5">
      {num}
    </span>
    <p className="text-sm text-gray-700 leading-relaxed">{text}</p>
  </div>
)


export default async function StudentGuidePage() {
  // 弁当の説明は、弁当を注文できる生徒にだけ表示する
  const admin = createAdminClient()
  const student = await getCurrentBentoStudent(admin)
  const showBento = !!student && (await isBentoEnabledFor(admin, student.id))

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
        <BackLink href="/" />
        <h1 className="text-base font-bold text-gray-900">使い方ガイド</h1>
      </header>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-4">
        <Section title="食事の申告方法">
          <Step num={1} text="カレンダーから申告したい日付を探します。" />
          <Step num={2} text="「朝食」「夕食」のボタンをタップして切り替えます。緑色になったら「食べる」の申告です。" />
          <Step num={3} text="タップした時点で自動保存されます。保存ボタンは不要です。" />
        </Section>

        <Section title="朝食・夕食の申告の締切">
          <p className="text-sm text-gray-700 leading-relaxed">
            朝食・夕食の各日の申告締切は <span className="font-bold text-gray-900">2日前の24時</span> です。
            締切を過ぎた日はグレーアウトされ、変更できなくなります。
          </p>
          <p className="text-sm text-gray-700 leading-relaxed">
            寮が閉まる期間の食事には「閉寮」と表示され、申告は不要です。
          </p>
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 leading-relaxed">
            {deadlineExample()}
          </div>
        </Section>

        {showBento && <Section title="昼食（弁当）の注文">
          <p className="text-sm text-gray-700 leading-relaxed">
            弁当は <span className="font-bold text-gray-900">前日の18時から24時まで</span>、<span className="font-bold text-gray-900">翌日の分だけ</span> 注文できます。
          </p>
          <Step num={1} text="カレンダーの「明日」の行にある「🍱 弁当を注文する」ボタンをタップします（18時より前は「弁当注文 受付は18時から」と表示され、押せません）。" />
          <Step num={2} text="メニューごとに「＋」「−」で数量を選びます。下に合計金額が表示されます。" />
          <Step num={3} text="「注文する」をタップすると注文完了です。カレンダーのボタンが「注文済み（点数・金額）」に変わります。" />
          <p className="text-sm text-gray-700 leading-relaxed">
            24時までなら、もう一度ボタンをタップして数量を変えて「変更を保存する」、または「注文を取り消す」ができます。
          </p>
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 leading-relaxed space-y-1">
            <p>・<span className="font-bold">24時を過ぎると、変更・取消はできません。</span>注文内容をよく確認してから保存してください。</p>
            <p>・土日など弁当のない日の分は、メニューが表示されず注文できません。</p>
            <p>・同じ日の分をタブレットですでに注文している場合は、このアプリからは注文できません（二重の注文を防ぐため）。</p>
            <p>・アプリが使えないときは、これまでどおりタブレットでも注文できます。</p>
            <p>・「注文できません」と表示される場合は、スタッフに確認してください。</p>
          </div>
          <p className="text-sm text-gray-700 leading-relaxed">
            注文画面の下には、過去1週間の注文履歴と今月の弁当代の目安が表示されます。履歴と目安にはタブレットからの注文やスタッフが修正した内容も反映されます。目安は確定した金額ではありません。
          </p>
          <p className="text-sm text-gray-700 leading-relaxed">
            カレンダーの「今日」の行には、今日の弁当の注文内容が表示されます。
          </p>
        </Section>}

        <Section title="表示期間">
          <p className="text-sm text-gray-700 leading-relaxed">
            カレンダーには <span className="font-bold text-gray-900">今日から14日先</span> までの日程が表示されます。
          </p>
        </Section>

        <Section title="ホーム画面への追加">
          <p className="text-sm text-gray-700 leading-relaxed">
            ヘッダーの「ホーム画面に追加」ボタンからスマートフォンのホーム画面にショートカットを追加できます。次回からはアプリのように素早く開けます。
          </p>
        </Section>

        {/* ふだんは使わないため、ホームのヘッダーではなくガイドの一番下に置いている */}
        <Section title="ログアウト">
          <p className="text-sm text-gray-700 leading-relaxed">
            ふだんはログアウトする必要はありません。違うLINEアカウントでログインしてしまったときや、うまく動かないときにログインし直す場合に使ってください。
          </p>
          <p className="text-sm text-gray-700 leading-relaxed">
            ログインし直すときにうまくいかない場合は、LINEで送られてきたこのアプリのURLから開き直して、「LINEでログイン」を押してください。
          </p>
          <form action={signOut}>
            <button
              type="submit"
              className="w-full rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50 active:scale-95 active:bg-gray-100 transition-all duration-100"
            >
              ログアウト
            </button>
          </form>
        </Section>
      </div>
    </div>
  )
}
