-- LINEログインの引き継ぎ（2026-12-12 追加）。開発用・本番の両方で一度だけ実行する。何度実行しても同じ結果になる。
-- iPhoneのホーム画面に追加したアプリでLINEログインを始めると、LINEアプリで許可したあとの画面が
-- Safari・Chromeで開き、アプリにはログインが届かない。ログインの開始ごとに1行作り、
-- 許可がどのブラウザで終わっても、始めたアプリがあとから受け取れるようにする。
-- サーバー（service role）だけが読み書きする。RLSを有効にし、ポリシーは作らない。
create table if not exists line_login_requests (
  state text primary key,              -- LINEに渡す state
  handoff_hash text not null,          -- 始めたアプリだけが持つ合言葉（Cookie）のハッシュ
  email text,                          -- LINEで許可されたら入る（ログインに使うアカウント）
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes',
  completed_at timestamptz,            -- LINEでの許可が別のブラウザで終わった時刻
  consumed_at timestamptz              -- アプリがログインを受け取った時刻（1回だけ）
);
create index if not exists idx_line_login_requests_handoff on line_login_requests(handoff_hash);
alter table line_login_requests enable row level security;
