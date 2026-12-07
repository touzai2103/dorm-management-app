-- 弁当注文機能 追加スキーマ
-- 開発用・本番の Supabase プロジェクトの SQL エディタで実行する（本番は事前に students のバックアップを取ること）。
-- 何度実行しても同じ結果になる。公開設定は「公開しない（off）」で作られるため、実行しても生徒の画面は変わらない。
-- 既存テーブル(students)への変更は列の追加のみ。既存の値・機能には影響しません。
--
-- 列とAppSheet（生徒用弁当注文フォーム／弁当受注管理アプリ）側シートの対応:
--   students.appsheet_id        ← 生徒シートの ID生徒
--   bento_orders.order_group_id ← 注文シートの ID注文（1注文＝複数メニューをまとめる単位）
--   bento_orders.menu_item      ← メニューシートの ID メニュー（メニュー名ではなくIDで保持し、注文詳細のIDメニューに合わせる）
--   bento_orders.quantity       ← 注文詳細シートの 数量
--   bento_orders.unit_price     ← メニューシートの 生徒用単価（注文時点の値をコピーして固定）
--   bento_orders.appsheet_order_id  ← 注文シートの ID注文（送信成功後に控える）
--   bento_orders.appsheet_detail_id ← 注文詳細シートの ID注文詳細（送信成功後に控える）
--
-- AppSheet側の注文受付バリデーション（生徒用弁当注文フォームのForm Show_If / ID生徒のValid_Ifより）:
--   ・受付時間帯: 18:00〜24:00（日本時間）のみ
--   ・対象日は常に翌日固定（注文対象日の初期値 =TODAY()+1）
--   ・選べる生徒は 滞納フラグ=TRUE（滞納なし）かつ 学年<=3 の在籍者のみ
--   ・選べるメニューは メニュー.生徒用フラグ=TRUE のものだけ

alter table students add column if not exists appsheet_id text;
-- AppSheetの生徒1人に紐づく寮アプリの生徒は1人だけ（二重紐づけ防止）
create unique index if not exists students_appsheet_id_key on students(appsheet_id) where appsheet_id is not null;

create table if not exists bento_orders (
  id uuid primary key default gen_random_uuid(),
  order_group_id uuid not null default gen_random_uuid(), -- 同じ注文内の複数メニューをまとめる単位（AppSheetの「注文」1行に対応）
  student_id uuid not null references students(id),
  order_date date not null, -- 注文対象日（翌日分のみ）
  menu_item text not null,
  quantity integer not null check (quantity > 0),
  unit_price integer not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'cancelled')),
  appsheet_order_id text,
  appsheet_detail_id text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bento_orders_student_date_idx on bento_orders(student_id, order_date);
create index if not exists bento_orders_status_idx on bento_orders(status);

-- AppSheetへの送信待ち（1人1日分の注文ごとに1行）。
-- 注文・変更・取消のたびに pending にし、送信に成功したら done、失敗したら failed にする。
-- 取消は bento_orders に有効な行が残らないため、送信が必要なことをこの表で管理する。
create table if not exists bento_sync_queue (
  student_id uuid not null references students(id),
  order_date date not null,
  status text not null default 'pending' check (status in ('pending', 'sending', 'done', 'failed')),
  attempts integer not null default 0,
  last_error text,
  requested_at timestamptz not null default now(), -- 最後に注文が変更された時刻（送信中に変更されたら送り直す）
  updated_at timestamptz not null default now(),
  primary key (student_id, order_date)
);
create index if not exists bento_sync_queue_status_idx on bento_sync_queue(status);

-- 行単位のアクセス制限（RLS）。ポリシーは作らない＝ブラウザの公開用の鍵（anon・ログインユーザー）からは読み書きできない。
-- 弁当まわりはすべてサーバー側のサービスロール（RLSの影響を受けない）で読み書きする。
alter table bento_orders enable row level security;
alter table bento_sync_queue enable row level security;

-- 弁当注文の公開設定（1行だけ）。off＝誰も注文できない / selected＝選んだ生徒だけ / all＝全員
-- 行がない・テーブルがないときは off として扱う（本番に未適用のまま公開しても機能は出ない）
create table if not exists bento_settings (
  id integer primary key default 1 check (id = 1),
  mode text not null default 'off' check (mode in ('off', 'selected', 'all')),
  updated_at timestamptz not null default now()
);
insert into bento_settings (id, mode) values (1, 'off') on conflict (id) do nothing;

-- mode='selected' のときに注文できる生徒（試行用）
create table if not exists bento_enabled_students (
  student_id uuid primary key references students(id),
  created_at timestamptz not null default now()
);

alter table bento_settings enable row level security;
alter table bento_enabled_students enable row level security;
