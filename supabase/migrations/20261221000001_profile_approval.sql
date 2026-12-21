-- =====================================================================
-- 20261221000001 · Approval user baru
-- User pertama otomatis admin + active. Pendaftar berikutnya member + pending
-- dan tidak bisa membaca atau menulis data apa pun sampai di-approve admin.
-- Aman dijalankan ulang.
-- =====================================================================

-- Kolom status. Default 'active' saat ditambahkan supaya user lama otomatis aktif,
-- lalu default diganti 'pending' untuk pendaftar baru.
alter table public.profiles
  add column if not exists status text not null default 'active'
  check (status in ('pending', 'active', 'rejected'));

alter table public.profiles alter column status set default 'pending';

create index if not exists profiles_status_idx on public.profiles (status);

-- ---------------------------------------------------------------------
-- Helper
-- ---------------------------------------------------------------------
create or replace function public.is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and status = 'active'
  );
$$;

-- Admin yang ditolak atau belum aktif tidak lagi dianggap admin.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and status = 'active'
  );
$$;

revoke execute on function public.is_active() from anon, public;
grant execute on function public.is_active() to authenticated;

-- ---------------------------------------------------------------------
-- Profil otomatis saat sign up
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_first boolean;
begin
  -- Kunci singkat supaya dua pendaftar pertama yang bersamaan tidak sama-sama jadi admin.
  perform pg_advisory_xact_lock(hashtext('public.handle_new_user'));
  is_first := not exists (select 1 from public.profiles);

  insert into public.profiles (id, full_name, email, role, status)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    case when is_first then 'admin' else 'member' end,
    case when is_first then 'active' else 'pending' end
  );
  return new;
end;
$$;

-- Hanya admin yang boleh mengubah role dan status. Email dan id tetap terkunci.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.role is distinct from old.role or new.status is distinct from old.status)
     and not public.is_admin() then
    raise exception 'Hanya admin yang boleh mengubah role atau status' using errcode = '42501';
  end if;
  new.id := old.id;
  new.email := old.email;
  new.created_at := old.created_at;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- RLS: semua akses data wajib user aktif
-- ---------------------------------------------------------------------

-- profiles: user selalu bisa membaca profilnya sendiri (untuk halaman /pending),
-- profil orang lain hanya bila dia sendiri aktif.
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_active()));

drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles
  for update to authenticated
  using ((id = (select auth.uid()) and (select public.is_active())) or (select public.is_admin()))
  with check ((id = (select auth.uid()) and (select public.is_active())) or (select public.is_admin()));

-- prokers (tulis tetap admin; is_admin sudah mensyaratkan aktif)
drop policy if exists "prokers_select" on public.prokers;
create policy "prokers_select" on public.prokers
  for select to authenticated using ((select public.is_active()));

-- meetings
drop policy if exists "meetings_select" on public.meetings;
create policy "meetings_select" on public.meetings
  for select to authenticated using ((select public.is_active()));

drop policy if exists "meetings_insert" on public.meetings;
create policy "meetings_insert" on public.meetings
  for insert to authenticated
  with check (created_by = (select auth.uid()) and (select public.is_active()));

drop policy if exists "meetings_update" on public.meetings;
create policy "meetings_update" on public.meetings
  for update to authenticated
  using ((created_by = (select auth.uid()) and (select public.is_active())) or (select public.is_admin()))
  with check ((created_by = (select auth.uid()) and (select public.is_active())) or (select public.is_admin()));

drop policy if exists "meetings_delete" on public.meetings;
create policy "meetings_delete" on public.meetings
  for delete to authenticated
  using ((created_by = (select auth.uid()) and (select public.is_active())) or (select public.is_admin()));

-- action_items
drop policy if exists "action_items_select" on public.action_items;
create policy "action_items_select" on public.action_items
  for select to authenticated using ((select public.is_active()));

drop policy if exists "action_items_insert" on public.action_items;
create policy "action_items_insert" on public.action_items
  for insert to authenticated
  with check (created_by = (select auth.uid()) and (select public.is_active()));

drop policy if exists "action_items_update" on public.action_items;
create policy "action_items_update" on public.action_items
  for update to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_active())
        and (created_by = (select auth.uid()) or pic_id = (select auth.uid())))
  )
  with check (
    (select public.is_admin())
    or ((select public.is_active())
        and (created_by = (select auth.uid()) or pic_id = (select auth.uid())))
  );

drop policy if exists "action_items_delete" on public.action_items;
create policy "action_items_delete" on public.action_items
  for delete to authenticated
  using ((created_by = (select auth.uid()) and (select public.is_active())) or (select public.is_admin()));

-- action_item_updates (aturan insert/delete diperketat lagi di migration berikutnya)
drop policy if exists "action_item_updates_select" on public.action_item_updates;
create policy "action_item_updates_select" on public.action_item_updates
  for select to authenticated using ((select public.is_active()));

drop policy if exists "action_item_updates_insert" on public.action_item_updates;
create policy "action_item_updates_insert" on public.action_item_updates
  for insert to authenticated
  with check (
    updated_by = (select auth.uid())
    and kind = 'note'
    and (select public.is_active())
    and exists (
      select 1 from public.action_items ai
      where ai.id = action_item_id
        and (
          ai.created_by = (select auth.uid())
          or ai.pic_id = (select auth.uid())
          or (select public.is_admin())
        )
    )
  );

-- ---------------------------------------------------------------------
-- Salin status ke auth.users.raw_app_meta_data supaya middleware bisa membaca
-- status dari JWT tanpa query tambahan. app_metadata tidak bisa diubah user sendiri.
-- Ini hanya untuk redirect cepat; batas akses tetap RLS (is_active) dan guard server.
-- ---------------------------------------------------------------------
create or replace function public.sync_profile_status_claim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update auth.users
     set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
                             || jsonb_build_object('status', new.status, 'role', new.role)
   where id = new.id;
  return new;
end;
$$;

revoke execute on function public.sync_profile_status_claim() from anon, authenticated, public;

drop trigger if exists sync_profile_status_claim on public.profiles;
create trigger sync_profile_status_claim
  after insert or update of status, role on public.profiles
  for each row execute function public.sync_profile_status_claim();

-- Backfill user lama.
update auth.users u
   set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb)
                           || jsonb_build_object('status', p.status, 'role', p.role)
  from public.profiles p
 where p.id = u.id;
