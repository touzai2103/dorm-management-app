import BackLink from '@/app/components/BackLink'
import AddToHomeButton from '@/app/components/AddToHomeButton'

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="bg-white rounded-2xl shadow-sm p-5 space-y-3">
    <h2 className="text-sm font-bold text-gray-800">{title}</h2>
    {children}
  </section>
)

const Row = ({ label, description }: { label: React.ReactNode; description: string }) => (
  <div className="flex items-center gap-3">
    <div className="shrink-0 w-16 flex justify-center">{label}</div>
    <p className="text-sm text-gray-700">{description}</p>
  </div>
)

export default function StaffGuidePage() {
  return (
    <div className="min-h-screen bg-gray-50 animate-page-in">
      <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
        <BackLink href="/admin" />
        <h1 className="text-base font-bold text-gray-900">使い方ガイド（スタッフ）</h1>
      </header>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-4">
        <Section title="申告一覧表の見方">
          <p className="text-sm text-gray-700 leading-relaxed">
            生徒ごとに今日から14日先までの朝食・夕食申告状況が横並びで表示されます。各セルの左が朝食、右が夕食です。
          </p>
          <Row
            label={<span className="text-red-500 text-lg font-bold">●</span>}
            description="食べる（申告済み）"
          />
          <Row
            label={<span className="text-gray-500 text-lg">✕</span>}
            description="食べない（申告済み）"
          />
          <Row
            label={<span className="w-8 h-7 rounded bg-amber-200 inline-block" />}
            description="一度も申告操作されていない日"
          />
          <p className="text-xs text-gray-500 leading-relaxed">
            ※ アンバー色のセルは生徒がまだアプリを操作していない日です。スタッフが状況確認の際の目安にしてください。
          </p>
          <p className="text-xs text-gray-500 leading-relaxed">
            ※ 生徒の申告はボタンをタップした時点で自動保存されます。保存ボタンはありません。
          </p>
        </Section>

        <Section title="合計行">
          <p className="text-sm text-gray-700 leading-relaxed">
            各列の上部に寮ごとの朝食・夕食の申告人数合計が表示されます。食材の手配や発注の目安にご活用ください。
          </p>
        </Section>

        <Section title="今日・明日のサマリー">
          <p className="text-sm text-gray-700 leading-relaxed">
            一覧の上に、今日・明日の寮ごとの朝食・夕食の人数が大きく表示されます。スマートフォンでは2枚のカード、PC・タブレットでは横長の1行で表示されます。
          </p>
        </Section>

        <Section title="生徒情報の管理">
          <p className="text-sm text-gray-700 leading-relaxed">
            一覧表の生徒名をタップすると、その生徒の詳細画面が開きます。
          </p>
          <div className="space-y-2 text-sm text-gray-700 leading-relaxed">
            <p>
              <span className="font-bold">登録情報の編集</span>…氏名・ふりがな・携帯番号・部屋番号・部活などを変更できます。入力すると自動で保存されます。
              氏名は姓と名の間にスペース、ふりがなはひらがな、携帯番号は11桁の数字で入力してください（全角の数字やハイフンは自動で直します）。ほかの在籍中の生徒と同じ携帯番号は登録できません。
            </p>
            <p>
              <span className="font-bold">食事申告（代理変更）</span>…生徒に代わって朝食・夕食を変更できます。締切済みの日付も変更でき、変更した内容は「代理変更履歴」に残ります。
            </p>
            <p>
              <span className="font-bold">今日の弁当</span>…照合済みの生徒は、今日の行にその日の弁当の注文内容が表示されます。
            </p>
            <p>
              <span className="font-bold">前後の生徒への移動</span>…詳細画面から、一覧と同じ並びで前後の生徒に移動できます。
            </p>
          </div>
        </Section>

        <Section title="生徒の削除と在籍に戻す">
          <p className="text-sm text-gray-700 leading-relaxed">
            退寮した生徒は、詳細画面の「このユーザーを削除する」で一覧から外します。削除した生徒はログインできなくなりますが、登録情報や食事の履歴は残り、一覧の下の「削除済みの生徒」から確認できます。
          </p>
          <div className="space-y-2 text-sm text-gray-700 leading-relaxed">
            <p>
              <span className="font-bold">在籍に戻す</span>…削除済みの生徒の詳細画面から戻せます。生徒が同じLINEアカウントでログインし直すと、元のデータにそのままつながります。
            </p>
            <p>
              <span className="font-bold">完全に削除する</span>…削除済みの生徒のデータを消します。元に戻せません。
            </p>
          </div>
          <p className="text-xs text-gray-500 leading-relaxed">
            ※ 削除した生徒が、同じLINEアカウントや同じ氏名・携帯番号で新しく登録し直そうとしても、登録できません（「寮の先生に連絡してください」と表示されます）。登録し直させる場合は「在籍に戻す」を使ってください。
          </p>
        </Section>

        <Section title="弁当注文の管理">
          <p className="text-sm text-gray-700 leading-relaxed">
            生徒は寮アプリから翌日分の弁当を注文できます（前日の18時〜24時）。
            寮アプリで受けた注文は、タブレットで使っている「弁当注文アプリ」に自動で記録されます。そのため、毎日の注文一覧や毎月の請求書は、これまでどおり弁当注文アプリで確認できます。
          </p>
          <p className="text-sm text-gray-700 leading-relaxed">
            ヘッダー左側の「弁当注文の管理」ボタンから、次のものを確認・設定します。
          </p>
          <div className="space-y-2 text-sm text-gray-700 leading-relaxed">
            <p>
              <span className="font-bold">今日の弁当</span>…一番上に、今日の弁当をメニューごとの合計個数で表示します。メニューの行をタップすると、注文した生徒の名前が開きます。タブレットからの注文も含みます。
            </p>
            <p>
              <span className="font-bold">公開設定</span>…生徒の画面に弁当の注文ボタンを出すかどうかを決めます。「公開しない」「選んだ生徒だけ」「全員に公開」から選びます。「全員に公開」は確認のあとに切り替わります。先生（部活が「教師」）は対象外です。
            </p>
            <p>
              <span className="font-bold">弁当注文アプリへの送信</span>…寮アプリで受けた注文のうち、通信の不具合などで弁当注文アプリに記録できなかったものが一覧に出ます。「まとめて再送する」で送り直してください。送れていない注文があると、管理画面のヘッダーに赤い件数表示が出ます。
            </p>
            <p>
              <span className="font-bold">名簿の照合</span>…寮アプリに登録した生徒が、弁当注文アプリの生徒の名簿の誰にあたるかを、電話番号（一致しなければふりがな）で自動的に照らし合わせます。照合できた生徒だけが弁当を注文できます（請求書を正しい生徒に付けるため）。
              「確認が必要な生徒」が出たときは、名簿から本人を選んでください。照合先が間違っていたときは「照合済みの生徒」から変更できます。
            </p>
          </div>
          <p className="text-xs text-gray-500 leading-relaxed">
            ※ 24時以降の変更・取消の連絡を受けたときは、寮アプリでは直せません。これまでどおり、弁当注文アプリで直接修正してください。
          </p>
          <p className="text-xs text-gray-500 leading-relaxed">
            ※ 生徒の氏名・ふりがな・電話番号・在籍の変更は、弁当注文アプリの生徒の名簿で行ってください。照合はその名簿をもとに行います。なお、弁当注文アプリの名簿の電話番号は保護者（請求先）の番号、寮アプリの携帯番号は生徒本人の番号です。
          </p>
        </Section>

        <Section title="ホーム画面への追加">
          <p className="text-sm text-gray-700 leading-relaxed">
            下のボタンから、スマートフォンのホーム画面にショートカットを追加できます。次回からはアプリのように素早く開けます。
          </p>
          {/* ホーム画面から開いているときはボタン自体が表示されない */}
          <AddToHomeButton />
          <p className="text-xs text-gray-500 leading-relaxed">
            ※ すでにホーム画面から開いている場合、ボタンは表示されません。
          </p>
        </Section>

        <Section title="スタッフの追加・権限管理">
          <p className="text-sm text-gray-700 leading-relaxed">
            ページ下部の「スタッフ管理」からスタッフアカウントの承認・権限変更・削除が行えます。
          </p>
          <div className="space-y-1.5 text-sm text-gray-700">
            <p><span className="font-bold">管理者</span>…すべての操作が可能</p>
            <p><span className="font-bold">閲覧者</span>…申告一覧・弁当注文の管理の閲覧のみ可能</p>
          </div>
        </Section>
      </div>
    </div>
  )
}
