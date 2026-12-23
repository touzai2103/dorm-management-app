# DORM

寮生が朝食・夕食の申告と、昼食の弁当の注文を、自分のスマホから行うためのアプリです。先生は食事の申告と当直の記録に、スタッフは申告の一覧の確認や、寮生の情報の管理に使います。

## できること

**寮生**

- 朝食・夕食の申告（2日前の24時まで）
- 昼食の弁当の注文（前日の18時〜24時に、翌日の分だけ）
- LINEでログイン。ホーム画面に追加すると、アプリのように開ける

**先生**

- 朝食・夕食の申告（寮生と同じ）
- 男子寮の当直の記録（管理者が「当直あり」にした先生だけ）

**スタッフ（管理画面の4つのタブ）**

- 食事：今日と明日の食数、申告の一覧、寮生の代わりの変更、寮生の情報の管理
- 弁当：公開設定、今日の弁当のまとめ、名簿との照合、送信の失敗の確認
- 当直：先生ごとの集計と謝礼、未記録の確認、記録の追加・変更・削除、月の締め、印刷
- 設定：閉寮、部屋が登録されていない寮生、管理者と閲覧者、削除済みの寮生

## 使っているもの

- Next.js 15（App Router）、React、Tailwind CSS
- Supabase（データベースとログイン）
- LINEログイン
- Google Sheets API（弁当の注文を AppSheet のスプレッドシートに書き込む）
- Vercel（公開）

## 資料

| 資料 | 中身 |
| --- | --- |
| [docs/bento-order.md](docs/bento-order.md) | 弁当注文機能の仕組みと決まり |
| [docs/status.md](docs/status.md) | 今の状態、これまでの流れ、残っている課題、公開の前にすること |
| [docs/duty-records.md](docs/duty-records.md) | 当直の記録の仕組みと決まり |
| [docs/closures.md](docs/closures.md) | 閉寮と、寮生の部屋の連動の仕組みと決まり |
| [docs/design-guidelines.md](docs/design-guidelines.md) | 画面の色・部品・操作感・言葉づかいの決まり。画面を足したり直したりするときは、先に読む |
| [docs/student-guide.md](docs/student-guide.md) | 寮生用の使い方ガイドの内容 |
| [docs/line-login-pwa.md](docs/line-login-pwa.md) | LINEログインとホーム画面のアプリで起きた問題と対策。LINEログインを使うアプリを作るときの確認リスト |

## 開発の始め方

1. `npm install` で依存パッケージを入れる
2. `.env.local` に環境変数を書く（名前は [docs/bento-order.md の「環境変数」](docs/bento-order.md#環境変数) を参照）。開発では、本番ではなく開発用の Supabase と AppSheet の複製を指す
3. `npm run dev` で開発用サーバーを起動し、http://localhost:3000 を開く

本番に出すのは、main に取り込んだときだけです（Vercel が自動で公開します）。
