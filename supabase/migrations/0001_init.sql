-- Habit tracker schema. Paste into the Supabase dashboard SQL editor (no Docker needed).
-- Column names match the app's local types exactly.
-- updated_at / deleted_at are TEXT on purpose: the app compares ISO strings for last-write-wins, and a
-- timestamptz column would come back in a different format (+00:00 vs Z) and break that comparison.
-- reminder_time is TEXT "HH:mm" for the same reason. No foreign keys between goals/categories/run_of,
-- so a sync that pushes rows in any order never fails on a missing parent.

create table categories (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  sort integer not null default 0,
  updated_at text not null,
  deleted_at text
);

create table goals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  category_id uuid not null,
  name text not null,
  start_date date not null,
  target_days integer not null check (target_days >= 1),
  reminder_time text,
  status text not null default 'active' check (status in ('active', 'archived')),
  run_of uuid,
  sort integer not null default 0,
  updated_at text not null,
  deleted_at text
);

create table checkins (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  goal_id uuid not null,
  date date not null,
  done boolean not null,
  note text not null default '',
  updated_at text not null,
  primary key (goal_id, date)
);

create table todos (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  date date not null,
  done boolean not null default false,
  updated_at text not null,
  deleted_at text
);

create table daynotes (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null primary key,
  note text not null default '',
  updated_at text not null
);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device_label text,
  time_zone text not null default 'UTC'
);

-- Row-level security: a signed-in user sees and changes only their own rows; anonymous sees nothing.
do $$
declare t text;
begin
  foreach t in array array['categories', 'goals', 'checkins', 'todos', 'daynotes', 'push_subscriptions'] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy "own rows" on %I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Newer Supabase projects do not grant table privileges automatically. Signed-in users need them (row-level
-- security above still limits every user to their own rows). Anonymous visitors get nothing.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- The reminder Edge Function runs as service_role and needs table access too (it bypasses row-level security).
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
