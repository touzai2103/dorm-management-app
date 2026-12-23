-- 閉寮と、寮生の部屋（弁当注文アプリの「部屋」との連動） 追加スキーマ
-- 開発用・本番の Supabase プロジェクトの SQL エディタで実行する。
-- 何度実行しても同じ結果になる。既存テーブル(students)への変更は列の追加のみで、既存の値・機能には影響しない。
-- 実行しただけでは画面は変わらない（閉寮を登録するまで、食事・当直・弁当はこれまでどおり）。
--
-- 寮は次のコードで入れる（画面の名前は utils/closures/rules.ts）
--   joshi   … 女子寮
--   um      … コーポUM
--   nihongi … コーポ二本木（um・nihongi は当直の duty_records.dorm と同じ）

-- 男子寮のどちらの建物か（女子寮は dormitory で分かるので空のまま）
alter table students add column if not exists building text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'students_building_check') then
    alter table students add constraint students_building_check check (building is null or building in ('um', 'nihongi'));
  end if;
end $$;

-- 建物と部屋番号を弁当注文アプリから取り込んだ時刻。入っている人の部屋は、寮アプリでは見るだけにする
alter table students add column if not exists room_synced_at timestamptz;

-- 閉寮（1つの期間で1行）。食事の1食ごとに、閉める日のどこから開ける日のどこまでかを持つ
create table if not exists dorm_closures (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 20), -- 生徒の画面にも出る名前（年末年始など）
  dorms text[] not null check (cardinality(dorms) > 0 and dorms <@ array['joshi', 'um', 'nihongi']),
  close_date date not null,                         -- 閉める日
  close_breakfast boolean not null default true,    -- 閉める日の朝食を出すか
  open_date date not null,                          -- 開ける日
  open_breakfast boolean not null default true,     -- 開ける日の朝食から出すか（false なら夕食から）
  created_by_name text not null,
  created_at timestamptz not null default now(),
  updated_by_name text,
  updated_at timestamptz not null default now(),
  -- 取り消しても行は消さず、誰がいつ取り消したかを残す
  cancelled_by_name text,
  cancelled_at timestamptz,
  -- 少なくとも1食は止まる期間だけ
  constraint dorm_closures_period_check check (
    (open_date - close_date) * 2
      + (case when open_breakfast then 0 else 1 end)
      - (case when close_breakfast then 1 else 0 end) > 0
  )
);
create index if not exists dorm_closures_period_idx on dorm_closures(open_date, close_date);

-- 行単位のアクセス制限（RLS）。ポリシーは作らない＝ブラウザの公開用の鍵からは読み書きできない。
-- 読み書きはすべてサーバー側のサービスロールで行う。
alter table dorm_closures enable row level security;
