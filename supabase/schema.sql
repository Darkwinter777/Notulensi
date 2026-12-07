-- =====================================================================
-- Notulen: Meeting Notes & Action Item Tracker
-- Jalankan seluruh file ini sekali di Supabase SQL Editor.
-- Aman dijalankan ulang (idempotent) untuk tabel, fungsi, trigger dan policy.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tabel
-- ---------------------------------------------------------------------

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  email       text,
  role        text not null default 'member' check (role in ('admin', 'member')),
  created_at  timestamptz not null default now()
);

create table if not exists public.prokers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(name) between 1 and 60),
  description text,
  created_at  timestamptz not null default now()
);

create table if not exists public.meetings (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 1 and 200),
  meeting_date date not null,
  participants text[] not null default '{}',
  agenda       text,
  discussion   text,
  decisions    text,
  created_by   uuid not null default auth.uid()
               constraint meetings_created_by_fkey references public.profiles (id) on delete restrict,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.action_items (
  id          uuid primary key default gen_random_uuid(),
  meeting_id  uuid constraint action_items_meeting_id_fkey references public.meetings (id) on delete set null,
  title       text not null check (char_length(title) between 1 and 200),
  description text,
  pic_id      uuid constraint action_items_pic_id_fkey references public.profiles (id) on delete set null,
  deadline    date,
  status      text not null default 'Not Started'
              check (status in ('Not Started', 'In Progress', 'On Hold', 'Done', 'Cancelled')),
  priority    text not null default 'Medium' check (priority in ('Low', 'Medium', 'High')),
  proker_id   uuid constraint action_items_proker_id_fkey references public.prokers (id) on delete set null,
  created_by  uuid not null default auth.uid()
              constraint action_items_created_by_fkey references public.profiles (id) on delete restrict,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.action_item_updates (
  id             uuid primary key default gen_random_uuid(),
  action_item_id uuid not null
                 constraint action_item_updates_action_item_id_fkey references public.action_items (id) on delete cascade,
  content        text not null check (char_length(content) between 1 and 4000),
  -- 'note' = ditulis user, 'change' = dicatat otomatis saat status/PIC/deadline berubah
  kind           text not null default 'note' check (kind in ('note', 'change')),
  updated_by     uuid not null default auth.uid()
                 constraint action_item_updates_updated_by_fkey references public.profiles (id) on delete restrict,
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. Index
-- ---------------------------------------------------------------------

create index if not exists meetings_meeting_date_idx on public.meetings (meeting_date desc);
create index if not exists meetings_created_by_idx on public.meetings (created_by);
create index if not exists action_items_meeting_id_idx on public.action_items (meeting_id);
create index if not exists action_items_pic_id_idx on public.action_items (pic_id);
create index if not exists action_items_proker_id_idx on public.action_items (proker_id);
create index if not exists action_items_created_by_idx on public.action_items (created_by);
create index if not exists action_items_status_deadline_idx on public.action_items (status, deadline);
create index if not exists action_item_updates_item_idx on public.action_item_updates (action_item_id, created_at desc);

-- ---------------------------------------------------------------------
-- 3. Fungsi bantu
-- ---------------------------------------------------------------------

-- Dipakai di policy. SECURITY DEFINER supaya tidak memicu RLS rekursif di profiles.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- Profil dibuat otomatis saat user mendaftar.
-- User pertama yang mendaftar menjadi admin, sisanya member.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    case when exists (select 1 from public.profiles) then 'member' else 'admin' end
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Hanya admin yang boleh mengubah role. Email dan id tidak boleh diubah dari klien.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Hanya admin yang boleh mengubah role' using errcode = '42501';
  end if;
  new.id := old.id;
  new.email := old.email;
  new.created_at := old.created_at;
  return new;
end;
$$;

drop trigger if exists guard_profile_update on public.profiles;
create trigger guard_profile_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- updated_at otomatis, created_by tidak bisa dipalsukan saat update.
create or replace function public.touch_row()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  return new;
end;
$$;

drop trigger if exists touch_meetings on public.meetings;
create trigger touch_meetings
  before update on public.meetings
  for each row execute function public.touch_row();

drop trigger if exists touch_action_items on public.action_items;
create trigger touch_action_items
  before update on public.action_items
  for each row execute function public.touch_row();

-- Catat perubahan status, PIC dan deadline ke history secara otomatis.
create or replace function public.log_action_item_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changes text[] := '{}';
  old_pic text;
  new_pic text;
begin
  if new.status is distinct from old.status then
    changes := changes || format('Status: %s → %s', old.status, new.status);
  end if;

  if new.pic_id is distinct from old.pic_id then
    select full_name into old_pic from public.profiles where id = old.pic_id;
    select full_name into new_pic from public.profiles where id = new.pic_id;
    changes := changes || format('PIC: %s → %s', coalesce(old_pic, '-'), coalesce(new_pic, '-'));
  end if;

  if new.deadline is distinct from old.deadline then
    changes := changes || format(
      'Deadline: %s → %s',
      coalesce(to_char(old.deadline, 'DD-MM-YYYY'), '-'),
      coalesce(to_char(new.deadline, 'DD-MM-YYYY'), '-')
    );
  end if;

  if array_length(changes, 1) > 0 and auth.uid() is not null then
    insert into public.action_item_updates (action_item_id, content, kind, updated_by)
    values (new.id, array_to_string(changes, E'\n'), 'change', auth.uid());
  end if;

  return new;
end;
$$;

drop trigger if exists log_action_item_change on public.action_items;
create trigger log_action_item_change
  after update on public.action_items
  for each row execute function public.log_action_item_change();

-- ---------------------------------------------------------------------
-- 4. Row Level Security
-- ---------------------------------------------------------------------
-- Ringkasan aturan:
--   profiles             semua user login bisa baca (untuk pilih PIC); ubah profil sendiri;
--                        admin bisa ubah semua (termasuk role)
--   prokers              semua user login bisa baca; hanya admin yang bisa tambah/ubah/hapus
--   meetings             semua user login bisa baca dan membuat; ubah/hapus oleh pembuat atau admin
--   action_items         semua user login bisa baca dan membuat; ubah oleh pembuat, PIC atau admin;
--                        hapus oleh pembuat atau admin
--   action_item_updates  semua user login bisa baca; tulis oleh yang boleh mengubah action item;
--                        hapus oleh penulisnya atau admin; tidak bisa diedit
-- User anonim (belum login) tidak mendapat akses apa pun.

alter table public.profiles enable row level security;
alter table public.prokers enable row level security;
alter table public.meetings enable row level security;
alter table public.action_items enable row level security;
alter table public.action_item_updates enable row level security;

-- profiles
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select to authenticated using (true);

drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));

-- prokers
drop policy if exists "prokers_select" on public.prokers;
create policy "prokers_select" on public.prokers
  for select to authenticated using (true);

drop policy if exists "prokers_admin_insert" on public.prokers;
create policy "prokers_admin_insert" on public.prokers
  for insert to authenticated with check ((select public.is_admin()));

drop policy if exists "prokers_admin_update" on public.prokers;
create policy "prokers_admin_update" on public.prokers
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "prokers_admin_delete" on public.prokers;
create policy "prokers_admin_delete" on public.prokers
  for delete to authenticated using ((select public.is_admin()));

-- meetings
drop policy if exists "meetings_select" on public.meetings;
create policy "meetings_select" on public.meetings
  for select to authenticated using (true);

drop policy if exists "meetings_insert" on public.meetings;
create policy "meetings_insert" on public.meetings
  for insert to authenticated with check (created_by = (select auth.uid()));

drop policy if exists "meetings_update" on public.meetings;
create policy "meetings_update" on public.meetings
  for update to authenticated
  using (created_by = (select auth.uid()) or (select public.is_admin()))
  with check (created_by = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "meetings_delete" on public.meetings;
create policy "meetings_delete" on public.meetings
  for delete to authenticated
  using (created_by = (select auth.uid()) or (select public.is_admin()));

-- action_items
drop policy if exists "action_items_select" on public.action_items;
create policy "action_items_select" on public.action_items
  for select to authenticated using (true);

drop policy if exists "action_items_insert" on public.action_items;
create policy "action_items_insert" on public.action_items
  for insert to authenticated with check (created_by = (select auth.uid()));

drop policy if exists "action_items_update" on public.action_items;
create policy "action_items_update" on public.action_items
  for update to authenticated
  using (
    created_by = (select auth.uid())
    or pic_id = (select auth.uid())
    or (select public.is_admin())
  )
  with check (
    created_by = (select auth.uid())
    or pic_id = (select auth.uid())
    or (select public.is_admin())
  );

drop policy if exists "action_items_delete" on public.action_items;
create policy "action_items_delete" on public.action_items
  for delete to authenticated
  using (created_by = (select auth.uid()) or (select public.is_admin()));

-- action_item_updates
drop policy if exists "action_item_updates_select" on public.action_item_updates;
create policy "action_item_updates_select" on public.action_item_updates
  for select to authenticated using (true);

drop policy if exists "action_item_updates_insert" on public.action_item_updates;
create policy "action_item_updates_insert" on public.action_item_updates
  for insert to authenticated
  with check (
    updated_by = (select auth.uid())
    and kind = 'note'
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

drop policy if exists "action_item_updates_delete" on public.action_item_updates;
create policy "action_item_updates_delete" on public.action_item_updates
  for delete to authenticated
  using (updated_by = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------
-- 5. Hak akses dasar
-- ---------------------------------------------------------------------
revoke all on public.profiles, public.prokers, public.meetings,
              public.action_items, public.action_item_updates from anon;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.prokers, public.meetings,
      public.action_items to authenticated;
grant select, insert, delete on public.action_item_updates to authenticated;

revoke execute on function public.is_admin() from anon, public;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------
-- 6. Data awal Proker (opsional, boleh dihapus)
-- ---------------------------------------------------------------------
insert into public.prokers (name) values ('XOC'), ('SDM'), ('IMSO'), ('CPB')
on conflict (name) do nothing;
