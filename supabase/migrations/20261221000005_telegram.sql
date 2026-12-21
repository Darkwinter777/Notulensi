-- =====================================================================
-- 20261221000005 · Notifikasi Telegram
-- - profiles: chat id pribadi, mute, jam tenang
-- - prokers: chat id grup proker (hanya admin)
-- - telegram_link_tokens: token sekali pakai untuk /start, berlaku 15 menit
-- - notification_logs: riwayat kirim + kunci idempotensi
-- Chat id tidak bisa dibaca atau ditulis langsung oleh klien (grant per kolom).
-- Penautan hanya lewat webhook (service role) memakai token sekali pakai.
-- Aman dijalankan ulang.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Kolom baru
-- ---------------------------------------------------------------------

alter table public.profiles
  add column if not exists telegram_chat_id text,
  add column if not exists telegram_notifications_enabled boolean not null default true,
  add column if not exists telegram_quiet_start time,
  add column if not exists telegram_quiet_end time;

alter table public.profiles
  add column if not exists telegram_linked boolean generated always as (telegram_chat_id is not null) stored;

create unique index if not exists profiles_telegram_chat_id_key
  on public.profiles (telegram_chat_id) where telegram_chat_id is not null;

alter table public.prokers
  add column if not exists telegram_chat_id text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'prokers_telegram_chat_id_format') then
    alter table public.prokers
      add constraint prokers_telegram_chat_id_format check (telegram_chat_id is null or telegram_chat_id ~ '^-?[0-9]{1,20}$');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Grant per kolom: chat id tersembunyi dari klien
-- ---------------------------------------------------------------------

revoke select, update on public.profiles from authenticated;
grant select (id, full_name, email, role, status, created_at,
              telegram_notifications_enabled, telegram_quiet_start, telegram_quiet_end, telegram_linked)
  on public.profiles to authenticated;
grant update (full_name, role, status,
              telegram_notifications_enabled, telegram_quiet_start, telegram_quiet_end)
  on public.profiles to authenticated;

-- prokers: admin menulis chat id lewat server (service role setelah requireAdmin).
revoke select, insert, update on public.prokers from authenticated;
grant select (id, name, description, created_at) on public.prokers to authenticated;
grant insert (name, description) on public.prokers to authenticated;
grant update (name, description) on public.prokers to authenticated;

-- ---------------------------------------------------------------------
-- Token penautan
-- ---------------------------------------------------------------------

create table if not exists public.telegram_link_tokens (
  token_hash text primary key check (char_length(token_hash) = 64),
  user_id uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  created_at timestamptz not null default now()
);

create index if not exists telegram_link_tokens_user_idx on public.telegram_link_tokens (user_id);

alter table public.telegram_link_tokens enable row level security;

-- User aktif hanya boleh membuat/menghapus token miliknya. Tidak ada SELECT: hash tidak perlu dibaca.
drop policy if exists "telegram_link_tokens_insert_own" on public.telegram_link_tokens;
create policy "telegram_link_tokens_insert_own" on public.telegram_link_tokens
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_active()));

drop policy if exists "telegram_link_tokens_delete_own" on public.telegram_link_tokens;
create policy "telegram_link_tokens_delete_own" on public.telegram_link_tokens
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.telegram_link_tokens from anon, authenticated;
grant insert (token_hash, user_id), delete on public.telegram_link_tokens to authenticated;
-- DELETE ... WHERE user_id = ... butuh hak baca kolom yang dipakai di filter.
grant select (user_id) on public.telegram_link_tokens to authenticated;

drop policy if exists "telegram_link_tokens_select_own" on public.telegram_link_tokens;
create policy "telegram_link_tokens_select_own" on public.telegram_link_tokens
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Dipanggil webhook (service role). Token dihapus saat dipakai; chat yang sama dilepas dari akun lain.
create or replace function public.consume_telegram_link_token(p_token_hash text, p_chat_id text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  delete from public.telegram_link_tokens where expires_at <= now();

  delete from public.telegram_link_tokens
  where token_hash = p_token_hash
  returning user_id into v_user;

  if v_user is null then
    return null;
  end if;

  if not exists (select 1 from public.profiles where id = v_user and status = 'active') then
    return null;
  end if;

  update public.profiles set telegram_chat_id = null
  where telegram_chat_id = p_chat_id and id <> v_user;

  update public.profiles
  set telegram_chat_id = p_chat_id, telegram_notifications_enabled = true
  where id = v_user;

  delete from public.telegram_link_tokens where user_id = v_user;
  return v_user;
end;
$$;

revoke execute on function public.consume_telegram_link_token(text, text) from anon, authenticated, public;
grant execute on function public.consume_telegram_link_token(text, text) to service_role;

-- Putus tautan oleh user sendiri (klien tidak punya grant UPDATE ke telegram_chat_id).
create or replace function public.disconnect_telegram()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set telegram_chat_id = null where id = (select auth.uid());
$$;

revoke execute on function public.disconnect_telegram() from anon, public;
grant execute on function public.disconnect_telegram() to authenticated;

-- ---------------------------------------------------------------------
-- Log notifikasi
-- ---------------------------------------------------------------------

create table if not exists public.notification_logs (
  id bigint generated always as identity primary key,
  idempotency_key text not null unique check (char_length(idempotency_key) between 1 and 200),
  user_id uuid references public.profiles (id) on delete set null,
  chat_id text,
  kind text not null check (kind in ('pic_assigned', 'meeting_published', 'digest', 'proker_request')),
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index if not exists notification_logs_created_idx on public.notification_logs (created_at desc);
create index if not exists notification_logs_user_idx on public.notification_logs (user_id);

alter table public.notification_logs enable row level security;

-- Hanya admin yang membaca; penulisan hanya oleh service role.
drop policy if exists "notification_logs_select_admin" on public.notification_logs;
create policy "notification_logs_select_admin" on public.notification_logs
  for select to authenticated
  using ((select public.is_admin()));

revoke all on public.notification_logs from anon, authenticated;
grant select on public.notification_logs to authenticated;
