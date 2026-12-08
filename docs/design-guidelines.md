# デザインガイドライン（色・部品・操作感）

画面を追加・改修するときは、このガイドラインに合わせる。迷ったら既存の画面（特に生徒のホーム `app/page.tsx` と寮生の詳細 `app/admin/students/[id]/page.tsx`）の書き方をまねる。
新しい決まりを作ったら、このファイルにも書き足す。

## 前提

- 使う人：寮生（スマホ、LINEでログイン）とスタッフ（スマホとPC）。**スマホ（幅375px）で崩れないこと**を最優先にする。
- スタイルは Tailwind CSS のクラスで書く。色は Tailwind の標準色と、下の「ベース色」だけを使う。
- **明るい配色だけ**で作る。ダークモードには対応しない（`app/globals.css` で背景を薄いグレーに固定し、`color-scheme: light` を指定済み）。`dark:` のクラスは使わない。

## 色

### ベース色

| 用途 | 指定 |
|---|---|
| ページの背景 | `bg-gray-50` |
| カード・パネル | `bg-white rounded-xl shadow-sm`（ガイドの項目は `rounded-2xl`） |
| ヘッダーの背景 | `bg-[#ebe7df]`（ベージュ）、下線 `border-b border-[#d5cfc7]` |
| 一覧の縞模様 | 偶数行 `bg-white`、奇数行 `bg-[#ebe7df]`（食事カレンダー） |
| パネルの見出し帯 | `bg-gray-50 border-b border-gray-100` |
| 区切り線 | `divide-gray-100` / `border-gray-100`〜`border-gray-200` |

### 文字色

| 用途 | 指定 |
|---|---|
| 見出し・強調 | `text-gray-900`（ページ見出し）/ `text-gray-800` |
| 本文 | `text-gray-700` |
| 補足・説明 | `text-gray-500` |
| 控えめなもの（戻るボタン、締切済みなど） | `text-gray-400` |

### 意味ごとの色（同じ意味には必ず同じ色を使う）

| 色 | 意味 | 例 |
|---|---|---|
| 青 `blue-600`（押下 `blue-700`〜`800`） | 主な操作・決定、お知らせ | 登録・承認・再送のボタン、ホームの締切の案内（`bg-blue-50 text-blue-700`）、「今日」「明日」のラベル |
| 緑 `green-500` | 「食べる」・オンの状態、保存 | 食事のトグル、保存ボタン |
| 赤 `red-600` | 取り消せない操作、エラー、失敗 | 削除・取消のボタン、保存失敗のお知らせ、「送信失敗」の件数 |
| オレンジ `orange-600`（薄い背景 `orange-50`、文字 `orange-700`） | **弁当**に関するもの | 弁当注文ボタン、注文済み表示、今日の弁当、公開設定で選択中のもの |
| アンバー `amber-50`〜`200`、文字 `amber-700`〜`800` | 注意書き、要確認 | ガイドの注意枠、未申告のセル、「承認待ち」「確認が必要な生徒」 |
| グレー `gray-100`〜`200` | 押せない・受付前・オフ | 受付前の弁当ボタン、オフのトグル |

## 部品

共通の部品は `app/components/` にある。同じ役割のものを新しく作らず、まずここから使う。

### ヘッダー

- 画面上部に固定する：`sticky top-0 z-20`（一覧の表で横に固定した列が `z-10` なので、それより上にする）、`px-4 py-3`、`flex items-center gap-3`、ベース色のベージュ。
- 左から「戻るボタン → ページ見出し（`text-base font-bold text-gray-900`）→（右側に補助ボタン）」の順。
- 寮生・スタッフの詳細は、角丸で浮かせた形（`top-4 rounded-xl shadow-sm`）。

### 戻るボタン：`BackLink`（`app/components/BackLink.tsx`）

- すべての画面で、左向きの矢印と文字の組み合わせにする。矢印だけ・「←」の文字だけにはしない。
- 文字は基本「戻る」。一覧に戻る画面（寮生・スタッフの詳細）は「一覧」。
- 使い方：`<BackLink href="/admin" />`、`<BackLink href="/admin" label="一覧" scroll={false} />`
- 履歴を戻るなど、リンクではなくボタンにしたい場合は、`BACK_BUTTON_CLASS` と `BackChevron` を使って同じ見た目にする（例：`app/install/page.tsx`）。

### ボタン

| 種類 | 指定 |
|---|---|
| 主な操作（画面の決定） | `w-full rounded-xl bg-blue-600 py-3 text-sm font-medium text-white hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60` |
| 取り消せない操作 | 上の青を赤（`red-600` / `700` / `800`）に替える |
| やめる・キャンセル | `rounded-xl border border-gray-300 bg-white text-gray-700 hover:bg-gray-50` |
| ヘッダーの補助ボタン（使い方ガイドなど） | 丸い枠：`rounded-full border border-gray-400 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 active:scale-95 active:bg-gray-200` |
| 小さな件数表示 | `rounded-full px-2 py-0.5 text-xs font-medium text-white`＋意味の色（赤＝失敗、アンバー＝承認待ち） |

### 確認（取り消せない操作・影響の大きい操作の前）

- ブラウザのポップアップ（`window.confirm` / `alert`）は使わない。画面の中に確認欄を出す。
- 共通部品 `InlineConfirmButton`（`app/components/InlineConfirmButton.tsx`）を使う。独自に作る場合も「説明文＋決定ボタン＋やめるボタン」の形にし、`role="alertdialog"` を付ける（例：公開設定の「全員に公開」）。

### お知らせ・エラー

- 入力欄のエラー：欄のすぐ下に `text-xs text-red-600`。その欄に関係しないもの（権限がない、保存・登録の失敗、削除済みの寮生の案内など）は、欄の下に出さず、フォームの上に枠で出す（失敗は赤の枠、確認が必要な案内はアンバーの枠 `rounded-lg bg-amber-50 border border-amber-200 text-amber-800`、`role="alert"`）。
- 入力を自動で直したとき（全角の数字を半角に、ふりがなのスペースを取り除くなど）：欄を離れたときに直し、欄のすぐ下に `text-xs text-blue-700` で何をしたかを出す（例：「全角の文字を半角に直しました」）。エラーが出ているときはエラーを優先する。
- 寮生の氏名・ふりがな・携帯番号の決まり（整え方・チェック・説明文）は `utils/studentFields.ts` にまとめてあり、新規登録と管理画面の編集で同じものを使う。
- 保存の失敗など、画面全体に関わるもの：ヘッダーのすぐ下に固定して出す赤い帯（`bg-red-600 text-white rounded-xl shadow-lg`、`role="alert"`、✕で閉じられ、数秒で自動で消える）。例：`app/components/MealCalendar.tsx`。
- 読み込めなかった欄：その欄の位置に `rounded-lg bg-red-50 border border-red-200 text-red-700` の枠。ほかの欄は使えるままにする。
- 文面は、何が起きたかと、生徒・スタッフが次にすることを書く（例：「保存できませんでした。電波の良いところで、もう一度押してください。」）。

### 折りたたみ

- 名前などを省略せずに載せたいが、長くなる一覧は、項目ごとに折りたたむ（`<details>` と `<summary>`）。最初は閉じておく。
- 見出しの行の左に右向きの矢印を置き、開いたら下向きに回す（`group-open:rotate-90`、`duration-200`）。見出しの行には、開かなくても分かる件数を出す。例：`app/admin/bento/TodaySummaryPanel.tsx`。

### 読み込み中

- 時間がかかるページには `loading.tsx` を置き、押した瞬間に見出しと「読み込んでいます…」を出す。
- 一部だけ遅いもの（AppSheetの読み込みなど）は `Suspense` でその欄だけ後から出し、ページ全体を待たせない。
- 待っている欄は、薄いグレーの枠を点滅させる（`bg-gray-100 animate-pulse`、またはカードの形で `bg-white animate-pulse`）。

## 操作感

- **押したら必ず反応させる。** 押せるものには、押した瞬間の変化を付ける。
  - 基本：`active:scale-95`＋押下時の色（`active:bg-…`）
  - 小さなボタン（戻るボタンなど）：`active:scale-90 active:bg-black/10`
  - 動きの速さは `transition-all duration-100`〜`200`。トグルの切り替えは `300ms`。
- 画面を開いたときは、ページ全体に `animate-page-in`（0.18秒のフェードイン）を付ける。
- 失敗して元に戻すときは、一瞬で戻さない（人の目には振動したようにしか見えない）。少し待ってから、ゆっくり戻す（`MealCalendar` では最短0.9秒）。
- 押せない状態は、薄く（`disabled:opacity-40`〜`60`）して `cursor-not-allowed` にする。
- **入力したら自動で保存する欄は、日本語入力を邪魔しない。** 例：`app/admin/students/[id]/StudentEditForm.tsx`。
  - 変換中（`isComposing`）は保存を予約せず、変換が確定したとき（`onCompositionEnd`）に保存する。
  - 保存し終わっても、フォームを作り直さない（`key` に保存した値を入れない。人やデータごとのIDだけにする）。作り直すと、変換中の文字が勝手に確定したり、入力中の欄から抜けたりする。

## 文字・言葉

- 時刻は「24時」と書く（「0時」とは書かない）。例：「前日の18時〜24時に注文」「2日前の24時まで申告」。
- 朝食・夕食の申告と、弁当の注文は締切のルールが違うので、説明では必ず分けて書く。
- 生徒向けの画面では、締切後の救済（「LINEで連絡すれば変えられる」など）を書かない。
- 狭い場所（カレンダーの行の中など）では絵文字を使わず、`text-[10px]`〜`text-xs` の小さな文字で短く書く。行の高さを変えない。
- 日本語のふつうの言葉で書く。英語のエラーメッセージや開発用の言葉を、そのまま画面に出さない。
