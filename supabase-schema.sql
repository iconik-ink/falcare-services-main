-- Falcare Workers Community Chat
-- Run this in Supabase SQL Editor as a project owner.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  email text,
  role text not null default 'worker' check (role in ('worker','admin')),
  status text not null default 'active' check (status in ('active','suspended','removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  channel text not null check (channel in ('general','announcements','questions','work_updates')),
  body text not null check (char_length(trim(body)) between 1 and 3000),
  parent_id uuid references public.messages(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid references public.messages(id) on delete set null,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 3 and 1000),
  status text not null default 'open' check (status in ('open','resolved')),
  resolved_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists messages_channel_created_idx on public.messages(channel,created_at);
create index if not exists comments_message_idx on public.comments(message_id);
create index if not exists reports_status_idx on public.reports(status,created_at desc);

create or replace function public.is_falcare_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and status='active') $$;

create or replace function public.is_falcare_active()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and status='active') $$;

create or replace function public.handle_new_falcare_user()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  insert into public.profiles(id,display_name,email)
  values(new.id,coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name',split_part(new.email,'@',1)),new.email)
  on conflict(id) do update set email=excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_falcare on auth.users;
create trigger on_auth_user_created_falcare after insert on auth.users
for each row execute procedure public.handle_new_falcare_user();

alter table public.profiles enable row level security;
alter table public.messages enable row level security;
alter table public.comments enable row level security;
alter table public.reports enable row level security;

-- Profiles can be seen by active community members; only admins can change roles/status.
drop policy if exists "profiles visible to active members" on public.profiles;
create policy "profiles visible to active members" on public.profiles for select to authenticated
using (public.is_falcare_active() or id=auth.uid());
drop policy if exists "admins update profiles" on public.profiles;
create policy "admins update profiles" on public.profiles for update to authenticated
using (public.is_falcare_admin()) with check (public.is_falcare_admin());

-- Messages: active workers can read and post; announcements are admin-posted.
drop policy if exists "active members read messages" on public.messages;
create policy "active members read messages" on public.messages for select to authenticated
using (public.is_falcare_active());
drop policy if exists "active members post messages" on public.messages;
create policy "active members post messages" on public.messages for insert to authenticated
with check (
  user_id=auth.uid() and public.is_falcare_active()
  and (channel<>'announcements' or public.is_falcare_admin())
  and parent_id is null
);
drop policy if exists "authors or admins delete messages" on public.messages;
create policy "authors or admins delete messages" on public.messages for delete to authenticated
using (user_id=auth.uid() or public.is_falcare_admin());

-- Replies/comments
drop policy if exists "active members read comments" on public.comments;
create policy "active members read comments" on public.comments for select to authenticated
using (public.is_falcare_active());
drop policy if exists "active members add comments" on public.comments;
create policy "active members add comments" on public.comments for insert to authenticated
with check (user_id=auth.uid() and public.is_falcare_active());
drop policy if exists "authors or admins delete comments" on public.comments;
create policy "authors or admins delete comments" on public.comments for delete to authenticated
using (user_id=auth.uid() or public.is_falcare_admin());

-- Reports: workers can submit; only admins can review/resolve.
drop policy if exists "active members submit reports" on public.reports;
create policy "active members submit reports" on public.reports for insert to authenticated
with check (reporter_id=auth.uid() and public.is_falcare_active());
drop policy if exists "admins read reports" on public.reports;
create policy "admins read reports" on public.reports for select to authenticated
using (public.is_falcare_admin());
drop policy if exists "admins resolve reports" on public.reports;
create policy "admins resolve reports" on public.reports for update to authenticated
using (public.is_falcare_admin()) with check (public.is_falcare_admin());

-- Realtime updates for chat feeds.
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.comments;
exception when duplicate_object then null;
when undefined_object then null;
end $$;

-- After the first admin signs in and their profile is created, promote them:
-- update public.profiles set role='admin' where email='YOUR-ADMIN-EMAIL';
