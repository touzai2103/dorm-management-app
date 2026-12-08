-- 寮生のLINEユーザーID（2026-12-08 追加）。開発用・本番の両方で一度だけ実行する。何度実行しても同じ結果になる。
-- 新規登録のときと、管理者が削除するとき（ログイン用アカウントを消す直前）に書き込む。
-- 削除された寮生が同じLINEアカウントで登録し直すのを止め、「在籍に戻す」のあとは再ログインだけで元のデータにつなぐために使う。
alter table students add column if not exists line_user_id text;
create index if not exists idx_students_line_user_id on students(line_user_id);
