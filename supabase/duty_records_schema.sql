-- 男子寮（コーポUM・コーポ二本木）の当直の実績 追加スキーマ
-- 開発用・本番の Supabase プロジェクトの SQL エディタで実行する。
-- 何度実行しても同じ結果になる。既存テーブル(students)への変更は列の追加のみで、既存の値・機能には影響しない。
-- 実行しただけでは画面は変わらない（当直のボタンは、管理者が先生の詳細画面で「当直あり」をオンにした先生にだけ出る）。
--
-- 寮は dorm 列に次のコードで入れる（画面の名前は utils/duty/constants.ts）
--   um      … コーポUM
--   nihongi … コーポ二本木

-- 当直のボタンを出す先生（部活が「教師」で、管理者がオンにした人だけ）
alter table students add column if not exists duty_enabled boolean not null default false;

-- 当直の実績（1泊1行）。duty_date は泊まった夜の日付
create table if not exists duty_records (
  id uuid primary key default gen_random_uuid(),
  duty_date date not null,
  dorm text not null check (dorm in ('um', 'nihongi')),
  teacher_student_id uuid not null references students(id),
  teacher_name text not null,      -- 記録した時点の名前（先生を削除しても集計に名前が残る）
  fee_yen integer not null check (fee_yen >= 0), -- 記録した時点の謝礼の額（額を変えても過去の月は変わらない）
  created_by_name text not null,
  created_at timestamptz not null default now(),
  updated_by_name text,
  updated_at timestamptz not null default now(),
  -- 同じ日・同じ寮は1人だけ（同時に押されても、あとから届いた方はここで止まる）
  constraint duty_records_date_dorm_key unique (duty_date, dorm),
  -- 1人の先生が同じ夜に2つの寮で当直することはない
  constraint duty_records_date_teacher_key unique (duty_date, teacher_student_id)
);
create index if not exists duty_records_teacher_date_idx on duty_records(teacher_student_id, duty_date);

-- 当直の変更履歴（追加・寮の変更・削除のたびに1行）
create table if not exists duty_change_logs (
  id uuid primary key default gen_random_uuid(),
  duty_date date not null,
  teacher_student_id uuid not null references students(id),
  teacher_name text not null,
  action text not null check (action in ('add', 'move', 'delete')),
  dorm text not null check (dorm in ('um', 'nihongi')),           -- 追加・削除した寮／変更後の寮
  prev_dorm text check (prev_dorm is null or prev_dorm in ('um', 'nihongi')), -- 寮の変更のときの変更前
  changed_by_name text not null,
  changed_by_role text not null check (changed_by_role in ('teacher', 'admin')),
  changed_at timestamptz not null default now()
);
create index if not exists duty_change_logs_teacher_idx on duty_change_logs(teacher_student_id, changed_at desc);

-- 謝礼の額。effective_from 以降の当直にその額を使う（いちばん新しい行が優先）
create table if not exists duty_fee_rates (
  effective_from date primary key,
  fee_yen integer not null check (fee_yen >= 0),
  created_at timestamptz not null default now()
);
insert into duty_fee_rates (effective_from, fee_yen) values ('2000-01-01', 4000) on conflict (effective_from) do nothing;

-- 月ごとの情報（印刷する紙の備考、締め）。month は 'YYYY-MM'
create table if not exists duty_months (
  month text primary key check (month ~ '^\d{4}-\d{2}$'),
  note text not null default '',
  closed_at timestamptz,
  closed_by_name text,
  updated_at timestamptz not null default now()
);

-- 当直の設定（1行だけ）。学校名は印刷する紙に出す（公開リポジトリに書かないため、ここに入れる）
create table if not exists duty_settings (
  id integer primary key default 1 check (id = 1),
  school_name text not null default '',
  updated_at timestamptz not null default now()
);
insert into duty_settings (id) values (1) on conflict (id) do nothing;

-- 行単位のアクセス制限（RLS）。ポリシーは作らない＝ブラウザの公開用の鍵からは読み書きできない。
-- 当直まわりはすべてサーバー側のサービスロールで読み書きする。
alter table duty_records enable row level security;
alter table duty_change_logs enable row level security;
alter table duty_fee_rates enable row level security;
alter table duty_months enable row level security;
alter table duty_settings enable row level security;
