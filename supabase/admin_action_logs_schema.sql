-- 管理者の操作の履歴 追加スキーマ
-- 開発用・本番の Supabase プロジェクトの SQL エディタで実行する。何度実行しても同じ結果になる。
-- 既存の表は変えない。実行する前でも、ほかの機能はこれまでどおり動く（履歴だけが残らない）。
create table if not exists admin_action_logs (
  id uuid primary key default gen_random_uuid(),
  acted_at timestamptz not null default now(),
  actor_auth_uid text not null,   -- 操作した管理者
  actor_name text not null,       -- 操作した時点の名前（管理者を削除しても残る）
  action text not null,           -- 操作の種類（utils/adminLog/types.ts の ACTION_LABELS）
  target_type text not null check (target_type in ('student', 'staff', 'setting')),
  target_id text,                 -- 対象の人のID。人を消しても履歴は残すので、外部キーにはしない
  target_name text,               -- 操作した時点の対象の名前
  changes jsonb not null default '[]'::jsonb -- 変えた項目と、変更前・変更後
);
create index if not exists admin_action_logs_acted_idx on admin_action_logs(acted_at desc);
create index if not exists admin_action_logs_target_idx on admin_action_logs(target_id, acted_at desc);

-- 行単位のアクセス制限（RLS）。ポリシーは作らず、権限も外す＝生徒やブラウザの公開用の鍵からは読み書きできない。
-- 読み書きはすべてサーバー側のサービスロールで行う。
alter table admin_action_logs enable row level security;
revoke all on admin_action_logs from anon, authenticated;
