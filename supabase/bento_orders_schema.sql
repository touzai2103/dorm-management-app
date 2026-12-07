-- 弁当注文機能 追加スキーマ（フェーズ0〜1用ドラフト）
-- 開発用Supabaseプロジェクトの SQL エディタで実行してください。本番プロジェクトでは実行しないこと。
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
