-- 本番プロジェクトのテーブル構造の複製用スクリプト（開発用Supabaseプロジェクトでのみ実行）
-- 2026-12-04時点の本番スキーマを information_schema / pg_indexes から確認して再現したもの。
-- データは含みません（構造のみ）。本番プロジェクトでは実行しないこと。

create table if not exists students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  room_number text,
  created_at timestamptz default now(),
  furigana text,
  phone text,
  dormitory text,
  enrollment_year integer,
  club text not null default '無所属',
  is_enrolled boolean not null default true
);
create index if not exists idx_students_enrollment_furigana on students(enrollment_year, furigana);

create table if not exists meal_declarations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id),
  date date not null,
  breakfast boolean default false,
  dinner boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (student_id, date)
);
create index if not exists idx_meal_declarations_student_date on meal_declarations(student_id, date);

create table if not exists meal_change_logs (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id),
  date date not null,
  meal text not null,
  changed_to boolean not null,
  changed_by_name text not null,
  changed_at timestamptz not null default now(),
  original_value boolean not null,
  changed_by_auth_uid uuid,
  unique (student_id, date, meal)
);

create table if not exists student_auth_links (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references students(id),
  auth_uid uuid not null unique,
  provider text not null,
  created_at timestamptz default now()
);
create index if not exists idx_student_auth_links_auth_uid on student_auth_links(auth_uid);
create index if not exists idx_student_auth_links_student_id on student_auth_links(student_id);

create table if not exists admins (
  auth_uid text primary key,
  created_at timestamptz not null default now(),
  role text not null default 'admin',
  name text,
  furigana text,
  phone text
);

create table if not exists pending_admins (
  auth_uid uuid primary key references auth.users(id),
  name text not null,
  furigana text not null,
  phone text not null,
  requested_at timestamptz not null default now()
);
