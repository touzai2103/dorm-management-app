import { GuideGroup, GuideSection } from '@/app/guide/GuideSection'
import BackLink from '@/app/components/BackLink'
import AddToHomeButton from '@/app/components/AddToHomeButton'
import ShareAppUrl from '@/app/components/ShareAppUrl'
import QRCode from 'qrcode'
import { signOut } from '@/app/actions/auth'

const Row = ({ label, description }: { label: React.ReactNode; description: string }) => (
  <div className="flex items-center gap-3">
    <div className="shrink-0 w-16 flex justify-center">{label}</div>
    <p className="text-sm text-gray-700">{description}</p>
  </div>
)

const Step = ({ num, children }: { num: number; children: React.ReactNode }) => (
  <div className="flex items-start gap-3">
    <span className="shrink-0 w-6 h-6 rounded-full bg-blue-500 text-white text-xs font-bold flex items-center justify-center mt-0.5">
      {num}
    </span>
    <p className="text-sm text-gray-700 leading-relaxed">{children}</p>
  </div>
)

export default async function StaffGuidePage() {
  // 生徒に渡すこのアプリのURL（本番・開発でそれぞれの環境のURLになる）。
  // openExternalBrowser=1 を付けると、LINEで押したときにLINEの中ではなく Safari・Chrome で開く（ホーム画面に追加できるように）
  const appUrl = `${(process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/$/, '')}/?openExternalBrowser=1`
  const qrSvg = await QRCode.toString(appUrl, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })

  return (
    <div className="min-h-screen bg-[#a9b4ba] animate-page-in">
      <header className="bg-[#ebe7df] border-b border-[#d5cfc7] px-4 py-3 sticky top-0 z-20 flex items-center gap-3">
        <BackLink href="/admin" />
        <h1 className="text-base font-bold text-gray-900">使い方ガイド（スタッフ）</h1>
      </header>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-4">
        <p className="px-1 text-sm text-gray-700">見出しを押すと、説明が開きます。</p>

        <GuideGroup title="基本">
          <GuideSection title="管理画面の4つのタブ">
            <p className="text-sm text-gray-700 leading-relaxed">
              管理画面は、上のタブで切り替えます。
            </p>
            <div className="space-y-2 text-sm text-gray-700 leading-relaxed">
              <p>
                <span className="font-bold">食事</span>…今日と明日の食事の数と、生徒ごとの申告の一覧です。生徒の詳細画面もここから開きます。
              </p>
              <p>
                <span className="font-bold">弁当</span>…今日の弁当の数、公開設定、弁当注文アプリへの送信、名簿の照合です。送れていない注文があると、赤い件数が出ます。
              </p>
              <p>
                <span className="font-bold">当直</span>…男子寮の当直の集計、締め、印刷、謝礼の額です。
              </p>
              <p>
                <span className="font-bold">設定</span>…閉寮、部屋が登録されていない生徒、管理者と閲覧者、削除済みの生徒です。承認待ちの人がいると、件数が出ます。
              </p>
            </div>
          </GuideSection>

          <GuideSection title="申告一覧表の見方">
            <p className="text-sm text-gray-700 leading-relaxed">
              「食事」のタブの一番上に、今日と明日の朝食・夕食の数が寮ごとに出ます。その下が申告一覧表です。
            </p>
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
            <Row
              label={<span className="w-8 h-7 rounded bg-gray-200 text-xs text-gray-500 inline-flex items-center justify-center">閉寮</span>}
              description="寮が閉まるため食事を出さない日（朝か夕だけのときは、その半分が灰色の「閉」）"
            />
            <p className="text-xs text-gray-500 leading-relaxed">
              ※ 黄色のセルは生徒がまだアプリを操作していない日です。状況を確認するときの目安にしてください。閉寮の食事は、合計にも未申告にも入りません。
            </p>
          </GuideSection>

          <GuideSection title="生徒情報の管理">
            <p className="text-sm text-gray-700 leading-relaxed">
              一覧表の生徒名をタップすると、その生徒の詳細画面が開きます。
            </p>
            <div className="space-y-2 text-sm text-gray-700 leading-relaxed">
              <p>
                <span className="font-bold">登録情報の編集</span>…氏名・ふりがな・携帯番号・部活などを変更できます。入力すると自動で保存されます。
                氏名は姓と名の間にスペース、ふりがなはひらがな、携帯番号は11桁の数字で入力してください（全角の数字やハイフンは自動で直します）。ほかの在籍中の生徒と同じ携帯番号は登録できません。
              </p>
              <p>
                <span className="font-bold">部屋</span>…弁当注文アプリの名簿と照合できた生徒の建物と部屋番号は、弁当注文アプリから毎日自動で入ります。直すときは弁当注文アプリで直してください。照合できていない生徒は、詳細画面で建物と部屋番号を入れます（必須）。部屋が入っていない生徒は「設定」の「部屋が登録されていない生徒」に並びます。
              </p>
              <p>
                <span className="font-bold">食事申告（代理変更）</span>…生徒に代わって朝食・夕食を変更できます。締切済みの日付も変更でき、変更した内容は「代理変更履歴」に残ります。閉寮の食事は変更できません。
              </p>
              <p>
                <span className="font-bold">今日の弁当</span>…照合済みの生徒は、今日の行にその日の弁当の注文内容が表示されます。
              </p>
              <p>
                <span className="font-bold">前後の生徒への移動</span>…詳細画面から、一覧と同じ並びで前後の生徒に移動できます。
              </p>
            </div>
          </GuideSection>
        </GuideGroup>

        <GuideGroup title="登録と退寮">
          <GuideSection title="新入生が入寮した時">
            <p className="text-sm text-gray-700 leading-relaxed">
              生徒の登録は、生徒が自分のスマートフォンで行います。スタッフは登録を案内し、足りない情報を補います。
            </p>
            <div className="space-y-3">
              <Step num={1}>下のボタンでこのアプリのURLをコピーし、LINEで生徒に送ります。その場で渡すときは、QRコードを表示して生徒のカメラで読み取ってもらうこともできます。</Step>
              <div className="pl-9">
                <ShareAppUrl url={appUrl} qrSvg={qrSvg} />
              </div>
              <Step num={2}>
                生徒がURLを開き、LINEでログインして「寮生・先生として登録する」を選びます。氏名・ふりがな・携帯番号・所属寮・部活・入学年度を入力して登録すると、すぐに食事の申告ができるようになります。
              </Step>
              <Step num={3}>
                生徒に、このアプリをホーム画面に追加してもらいます（生徒の画面のヘッダーにある「ホーム画面に追加」ボタンから追加できます）。
              </Step>
              <Step num={4}>
                申告一覧表に生徒が表示されたことを確認し、生徒名をタップして登録内容を確かめます。部屋は、弁当注文アプリの名簿と照合できると自動で入ります。
              </Step>
              <Step num={5}>
                弁当を注文できるようにするには、これまでどおり弁当注文アプリの生徒の名簿に登録したうえで、管理画面の「弁当」を開きます。開くと自動で照合されます。「確認が必要な生徒」に出たときは、名簿から本人を選んでください。
              </Step>
            </div>
            <p className="text-xs text-gray-500 leading-relaxed">
              ※ 弁当の公開設定が「選んだ生徒だけ」のときは、公開設定の一覧でその生徒をオンにしないと、注文ボタンが表示されません。
            </p>
            <p className="text-xs text-gray-500 leading-relaxed">
              ※ 氏名・ふりがな・携帯番号の入力の決まりは、「生徒情報の管理」と同じです。生徒が間違えて登録したときは、詳細画面で直せます。
            </p>
          </GuideSection>

          <GuideSection title="先生が食事の申告や当直をする時">
            <p className="text-sm text-gray-700 leading-relaxed">
              先生も、生徒と同じURLからLINEでログインして登録します。
            </p>
            <div className="space-y-3">
              <Step num={1}>最初の画面で「寮生・先生として登録する」を選びます。「管理画面を使う申請をする」は、食事の数などを管理する担当の方だけが使うものです。</Step>
              <Step num={2}>登録の画面の「部活」で「教師」を選びます。入学年度の入力は要りません。</Step>
              <Step num={3}>当直をする先生は、管理者がその先生の詳細画面の登録情報にある「当直をする先生」を「あり」にします。</Step>
            </div>
            <p className="text-xs text-gray-500 leading-relaxed">
              ※ 間違えて管理画面の申請をした先生は、「設定」の「管理者と閲覧者」で却下すると、もう一度ログインして登録し直せます。
            </p>
          </GuideSection>

          <GuideSection title="卒業生が退寮した時">
            <div className="space-y-3">
              <Step num={1}>申告一覧表で退寮する生徒の名前をタップし、詳細画面を開きます。</Step>
              <Step num={2}>
                画面の下の「このユーザーを削除する」を押し、確認が2回出るので、どちらも「削除する」を押します。生徒は一覧から外れ、このアプリにログインできなくなります。
              </Step>
              <Step num={3}>これまでどおり、弁当注文アプリの生徒の名簿でも退寮の処理をします。</Step>
            </div>
            <p className="text-sm text-gray-700 leading-relaxed">
              削除した生徒の登録情報や食事の履歴は消えずに残り、「設定」の「削除済みの生徒」から確認できます。
            </p>
            <div className="space-y-2 text-sm text-gray-700 leading-relaxed">
              <p>
                <span className="font-bold">間違えて削除したとき</span>…「削除済みの生徒」から生徒を開き、「在籍に戻す」を押します。生徒が同じLINEアカウントでログインし直すと、元のデータにそのままつながります。
              </p>
              <p>
                <span className="font-bold">データも消したいとき</span>…「削除済みの生徒」から生徒を開き、「完全に削除する」を押します。登録情報や食事の履歴がすべて消え、元に戻せません（だれが削除したかと、生徒の氏名だけは「操作の履歴」に残ります）。弁当の注文や当直の記録がある人は、記録を残すため完全には削除できません（「削除」した状態のままで、一覧や画面には出ません）。
              </p>
            </div>
            <p className="text-xs text-gray-500 leading-relaxed">
              ※ 削除した生徒が、同じLINEアカウントや同じ氏名・携帯番号で新しく登録し直そうとしても、登録できません（「寮の先生に連絡してください」と表示されます）。登録し直させる場合は「在籍に戻す」を使ってください。
            </p>
          </GuideSection>

          <GuideSection title="スタッフの追加・権限管理">
            <p className="text-sm text-gray-700 leading-relaxed">
              管理画面を使う人は、LINEでログインしたあと、最初の画面で「管理画面を使う申請をする」を選びます。申請が届くと、管理画面の上の「設定」に件数が出ます。
            </p>
            <p className="text-sm text-gray-700 leading-relaxed">
              「設定」の「管理者と閲覧者」を押すとその場で一覧が開き、承認・却下・権限の変更・削除ができます。
            </p>
            <p className="text-sm text-gray-700 leading-relaxed">
              生徒の登録情報の変更・削除、スタッフの承認や権限の変更、弁当の公開設定と名簿の照合は、だれがいつ行ったかが「設定」の「操作の履歴」に残ります。生徒の分は、その生徒の詳細画面の下にも出ます。生徒や先生の画面には出ません。
            </p>
            <div className="space-y-1.5 text-sm text-gray-700">
              <p><span className="font-bold">管理者</span>…すべての操作が可能</p>
              <p><span className="font-bold">閲覧者</span>…申告一覧・弁当・当直・設定の閲覧のみ可能</p>
            </div>
          </GuideSection>
        </GuideGroup>

        <GuideGroup title="弁当・当直・閉寮">
          <GuideSection title="弁当">
            <p className="text-sm text-gray-700 leading-relaxed">
              生徒はこのアプリから翌日分の弁当を注文できます（前日の18時〜24時）。
              このアプリで受けた注文は、タブレットで使っている「弁当注文アプリ」に自動で記録されます。そのため、毎日の注文一覧や毎月の請求書は、これまでどおり弁当注文アプリで確認できます。
            </p>
            <p className="text-sm text-gray-700 leading-relaxed">
              管理画面の上の「弁当」から、次のものを確認・設定します。
            </p>
            <div className="space-y-2 text-sm text-gray-700 leading-relaxed">
              <p>
                <span className="font-bold">今日の弁当</span>…一番上に、今日の弁当をメニューごとの合計個数で表示します。メニューの行をタップすると、注文した生徒の名前が開きます。タブレットからの注文も含みます。
              </p>
              <p>
                <span className="font-bold">公開設定</span>…生徒の画面に弁当の注文ボタンを出すかどうかを決めます。「公開しない」「選んだ生徒だけ」「全員に公開」から選びます。「全員に公開」は確認のあとに切り替わります。先生（部活が「教師」）は対象外です。
                トラブルのときや長い休みで弁当がない期間は「公開しない」にすると、生徒の画面から注文ボタンが消えます。
              </p>
              <p>
                <span className="font-bold">弁当注文アプリへの送信</span>…このアプリで受けた注文のうち、通信の不具合などで弁当注文アプリに記録できなかったものが、理由と一緒に一覧に出ます。理由の文に書いてあることを確かめてから、「まとめて再送する」で送り直してください。送れていない注文があると、管理画面の上の「弁当」に赤い件数が出ます。
              </p>
              <p>
                <span className="font-bold">名簿の照合</span>…このアプリに登録した生徒が、弁当注文アプリの生徒の名簿の誰にあたるかを、電話番号（一致しなければふりがな）で自動的に照らし合わせます。照合できた生徒だけが弁当を注文できます（請求書を正しい生徒に付けるため）。
                「確認が必要な生徒」が出たときは、名簿から本人を選んでください。照合先が間違っていたときは「照合済みの生徒」から変更できます。
              </p>
            </div>
            <p className="text-sm text-gray-700 leading-relaxed">
              生徒の注文画面に出るメニューは、弁当注文アプリのメニューで生徒用になっているものだけです。これまでどおり毎日18時までに設定してください。土日など弁当がない日は、生徒用をオフにしておくと注文できません。
            </p>
            <p className="text-sm text-gray-700 leading-relaxed">
              タブレットでの注文は、アプリが使えないときの予備として引き続き使えます。同じ生徒が同じ日の分をタブレットで注文済みのときは、このアプリからは注文できないようになっています（二重の注文を防ぐため）。
            </p>
            <p className="text-xs text-gray-500 leading-relaxed">
              ※ 24時以降の変更・取消の連絡を受けたときは、このアプリでは直せません。これまでどおり、弁当注文アプリで直接修正してください。
            </p>
            <p className="text-xs text-gray-500 leading-relaxed">
              ※ 生徒の氏名・ふりがな・電話番号・在籍の変更は、弁当注文アプリの生徒の名簿で行ってください。照合はその名簿をもとに行います。なお、弁当注文アプリの名簿の電話番号は保護者（請求先）の番号、このアプリの携帯番号は生徒本人の番号です。
            </p>
          </GuideSection>

          <GuideSection title="男子寮の当直の記録">
            <p className="text-sm text-gray-700 leading-relaxed">
              コーポUM・コーポ二本木に泊まった先生が、自分のスマホで当直を記録します。日付は当直に入った日（泊まった夜の日付）です。同じ日・同じ寮には1人しか記録できません。
            </p>
            <div className="space-y-2 text-sm text-gray-700 leading-relaxed">
              <p>
                <span className="font-bold">準備</span>…先生の詳細画面（部活が「教師」の人）の登録情報にある「当直をする先生」を「あり」にすると、その先生のホームに当直の帯が出ます。
              </p>
              <p>
                <span className="font-bold">先生の画面</span>…ホームの紫の帯の「当直を記録」から当直のページを開き、当直に入った日の「UM」か「二本木」を押して記録します。翌朝に記録するときは「昨夜」の行を押します。今夜の分は正午から記録できます。押し間違えたときは、もう一度押すと取り消せます。
              </p>
              <p>
                <span className="font-bold">記録できる期間</span>…今月の分です。毎月3日までは前の月の分も記録できます。期間を過ぎた分は、管理者が追加します。
              </p>
              <p>
                <span className="font-bold">未記録</span>…使い始めた日から昨日までで、だれも記録していない寮の数です。先生の画面には全員に同じ件数が出ます。先生の画面では、前の月の分は4日から出なくなるので、月初めに管理画面で確かめてください。
              </p>
              <p>
                <span className="font-bold">集計と締め</span>…管理画面の上の「当直」から、月ごとに先生ごとの泊数・謝礼と、日ごとの当直を確認できます。未記録の件数と日は「締め」の欄に出ます。支払いの前に、未記録が残っていないかを確かめて「締める」を押します。締めると、先生の画面からその月を変えられなくなります。締められるのは、月が終わったあとです。
              </p>
              <p>
                <span className="font-bold">あとからの修正</span>…空いている日は、「日ごとの当直」の表の「未記録 ＋」や「＋」を押し、先生の名前を選んで「追加」を押します。記録のある日は、先生の名前を押すと、もう一方の寮への変更と削除ができます（締めた月も直せます）。変更はすべて、同じページの「当直の変更履歴」に残ります。
              </p>
              <p>
                <span className="font-bold">印刷</span>…当直のページの「印刷用のページ」から、これまでの紙と同じ形（A4横）で印刷・PDFに保存できます。備考の欄に出す内容は、当直のページの「備考」に書きます。
              </p>
              <p>
                <span className="font-bold">謝礼の額</span>…当直のページの下の「当直の設定」で、いつの当直から何円にするかを決めます。すでに記録した当直の額は変わりません。
              </p>
            </div>
          </GuideSection>

          <GuideSection title="寮を閉めるとき（閉寮）">
            <p className="text-sm text-gray-700 leading-relaxed">
              年末年始などで寮を閉めるときは、管理画面の「設定」→「閉寮」で期間を登録します。閉める寮の食事・当直・弁当がまとめて止まります。
            </p>
            <div className="space-y-3">
              <Step num={1}>閉める寮（女子寮・コーポUM・コーポ二本木）を選びます。1つだけでも、全部でも選べます。</Step>
              <Step num={2}>閉める日と開ける日、その日の食事をどこまで（どこから）出すか、名前を入れます。名前は生徒の画面にも出ます。</Step>
              <Step num={3}>「影響を確かめて、登録へ進む」を押し、止まる期間と、すでにある申告・弁当の注文・当直の記録の件数を確かめて「登録する」を押します。</Step>
            </div>
            <div className="space-y-2 text-sm text-gray-700 leading-relaxed">
              <p>
                <span className="font-bold">食事</span>…止まる食事は「閉寮」と出て、申告できません。食数にも未申告にも入りません。
              </p>
              <p>
                <span className="font-bold">当直</span>…夕食も翌日の朝食も出さない夜は「閉寮」と出て、記録は要りません。
              </p>
              <p>
                <span className="font-bold">弁当</span>…朝食も夕食も出さない日は、その寮の生徒は注文できません。閉める日と開ける日は注文できます。すでに入っている注文は自動では取り消されません。
              </p>
              <p>
                <span className="font-bold">変更・取り消し</span>…閉寮の画面からできます。申告は消えずに残っているので、取り消すと元に戻ります。
              </p>
            </div>
            <p className="text-xs text-gray-500 leading-relaxed">
              ※ タブレットからの弁当の注文は止まりません。全部の寮を閉める日は、弁当注文アプリでメニューの生徒用をオフにしてください。
            </p>
          </GuideSection>
        </GuideGroup>

        <GuideGroup title="困ったとき">
          <GuideSection title="生徒がログインできないとき">
            <p className="text-sm text-gray-700 leading-relaxed">
              ログインに失敗すると、ログイン画面に赤い枠で理由が表示されます。次の順に試してもらってください。
            </p>
            <div className="space-y-3">
              <Step num={1}>画面に「もう一度ログインする」ボタンが出ていれば、それを押して、LINEの画面で「許可する」を押します。ボタンが出ていなければ、「新入生が入寮した時」でコピーしたURLをLINEで押して、Safari・Chromeで開き直します。</Step>
              <Step num={2}>「LINEでログイン」を1回だけ押し、LINEの画面で「許可する」を押します。</Step>
              <Step num={3}>それでもだめなときは、表示された文と機種（iPhone・Android）、使ったブラウザを控えて、アプリの担当者に伝えてください。</Step>
            </div>
            <p className="text-xs text-gray-500 leading-relaxed">
              ※ ホーム画面のアイコンを消して追加し直した場合も、もう一度LINEでのログインが必要です。
            </p>
          </GuideSection>

          <GuideSection title="生徒がLINEのアカウントを作り直したとき">
            <p className="text-sm text-gray-700 leading-relaxed">
              機種変更などでLINEのアカウントを新しく作り直すと、このアプリでは別の人として扱われ、登録の画面になります。そのまま登録しようとしても、携帯番号が元の登録と重なるため登録できません。次の手順で、元のデータ（食事の申告や弁当の注文の記録）につなぎ直します。
            </p>
            <div className="space-y-3">
              <Step num={1}>一覧からその生徒を開き、「このユーザーを削除する」を押します。</Step>
              <Step num={2}>「設定」の「削除済みの生徒」からその生徒を開き、「在籍に戻す」を押します。</Step>
              <Step num={3}>生徒に、新しいLINEのアカウントでログインしてもらい、登録の画面で元と同じ氏名・携帯番号を入力して「登録する」を押してもらいます。元のデータにそのままつながります。</Step>
            </div>
            <p className="text-xs text-gray-500 leading-relaxed">
              ※ 氏名・携帯番号が元の登録と少しでも違うと、つながりません。管理画面で元の登録を確かめてから伝えてください。
            </p>
          </GuideSection>
        </GuideGroup>

        <GuideGroup title="自分のスマホの設定">
          <GuideSection title="ホーム画面への追加">
            <p className="text-sm text-gray-700 leading-relaxed">
              下のボタンから、スマートフォンのホーム画面にショートカットを追加できます。次回からはアプリのように素早く開けます。
            </p>
            {/* ホーム画面から開いているときはボタン自体が表示されない */}
            <AddToHomeButton />
            <p className="text-xs text-gray-500 leading-relaxed">
              ※ すでにホーム画面から開いている場合、ボタンは表示されません。
            </p>
          </GuideSection>

          <GuideSection title="ログアウト">
            <p className="text-sm text-gray-700 leading-relaxed">
              ふだんはログアウトする必要はありません。違うLINEアカウントでログインしてしまったときや、うまく動かないときにログインし直す場合に使ってください。
            </p>
            <form action={signOut}>
              <button
                type="submit"
                className="w-full rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50 active:scale-95 active:bg-gray-100 transition-all duration-100"
              >
                ログアウト
              </button>
            </form>
          </GuideSection>
        </GuideGroup>
      </div>
    </div>
  )
}
