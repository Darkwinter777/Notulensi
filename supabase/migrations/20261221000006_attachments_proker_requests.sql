-- =====================================================================
-- 20261221000006 · Lampiran, pengajuan proker, waktu penutupan action item
-- 1. action_items.closed_at: diisi database saat status menjadi Done/Cancelled,
--    dikosongkan saat dibuka kembali. Dipakai metrik On-Time Rate.
-- 2. attachments + bucket Storage privat 'attachments' (maks 10 MB, MIME dibatasi).
--    Objek disimpan di <action_item_id>/<uuid>.<ext>. Unduh hanya lewat signed URL.
-- 3. proker_requests: user aktif mengajukan proker, admin menyetujui atau menolak
--    lewat decide_proker_request() dalam satu transaksi.
-- Aman dijalankan ulang.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. closed_at
-- ---------------------------------------------------------------------
alter table public.action_items add column if not exists closed_at timestamptz;

-- Backfill: item yang sudah tertutup memakai updated_at sebagai perkiraan terbaik.
update public.action_items
  set closed_at = updated_at
  where status in ('Done', 'Cancelled') and closed_at is null;

create index if not exists action_items_closed_at_idx on public.action_items (closed_at);

-- Klien tidak bisa memalsukan closed_at: nilainya selalu ditentukan trigger ini.
create or replace function public.set_action_item_closed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  now_closed boolean := new.status in ('Done', 'Cancelled');
begin
  if tg_op = 'INSERT' then
    new.closed_at := case when now_closed then now() else null end;
    return new;
  end if;

  if not now_closed then
    new.closed_at := null;
  elsif old.status in ('Done', 'Cancelled') then
    new.closed_at := coalesce(old.closed_at, now());
  else
    new.closed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists set_action_item_closed_at on public.action_items;
create trigger set_action_item_closed_at
  before insert or update on public.action_items
  for each row execute function public.set_action_item_closed_at();

-- ---------------------------------------------------------------------
-- 2. Lampiran
-- ---------------------------------------------------------------------

-- Boleh mengubah action item = pembuat, PIC, atau admin; semuanya harus aktif.
-- Menerima text supaya bisa dipakai dengan nama folder Storage tanpa error cast.
create or replace function public.can_edit_action_item(p_item_id text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_item_id is null
     or p_item_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return exists (
    select 1 from public.action_items ai
    where ai.id = p_item_id::uuid
      and (
        public.is_admin()
        or (public.is_active() and (ai.created_by = auth.uid() or ai.pic_id = auth.uid()))
      )
  );
end;
$$;

revoke execute on function public.can_edit_action_item(text) from anon, public;
grant execute on function public.can_edit_action_item(text) to authenticated;

create table if not exists public.attachments (
  id             uuid primary key default gen_random_uuid(),
  action_item_id uuid not null references public.action_items (id) on delete cascade,
  -- 'general' = lampiran biasa, 'closing' = bukti saat menutup item
  purpose        text not null default 'general' check (purpose in ('general', 'closing')),
  storage_path   text not null unique check (char_length(storage_path) between 40 and 120),
  file_name      text not null check (char_length(file_name) between 1 and 200),
  mime_type      text not null check (mime_type in (
                   'image/png', 'image/jpeg', 'image/webp', 'application/pdf',
                   'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                   'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                   'application/vnd.openxmlformats-officedocument.presentationml.presentation',
                   'text/plain', 'text/csv')),
  size_bytes     integer not null check (size_bytes between 1 and 10485760),
  uploaded_by    uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  created_at     timestamptz not null default now(),
  constraint attachments_path_in_item_folder check (storage_path like action_item_id::text || '/%')
);

create index if not exists attachments_action_item_idx on public.attachments (action_item_id, created_at);

alter table public.attachments enable row level security;

drop policy if exists "attachments_select" on public.attachments;
create policy "attachments_select" on public.attachments
  for select to authenticated using ((select public.is_active()));

drop policy if exists "attachments_insert" on public.attachments;
create policy "attachments_insert" on public.attachments
  for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and public.can_edit_action_item(action_item_id::text)
  );

drop policy if exists "attachments_delete" on public.attachments;
create policy "attachments_delete" on public.attachments
  for delete to authenticated
  using (
    (uploaded_by = (select auth.uid()) and (select public.is_active()))
    or (select public.is_admin())
  );

revoke all on public.attachments from anon;
grant select, insert, delete on public.attachments to authenticated;

-- Bucket privat. Batas ukuran dan MIME ditegakkan oleh Storage sendiri.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'attachments', 'attachments', false, 10485760,
  array[
    'image/png', 'image/jpeg', 'image/webp', 'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain', 'text/csv'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Baca (untuk membuat signed URL): user aktif.
drop policy if exists "attachments_objects_select" on storage.objects;
create policy "attachments_objects_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'attachments' and (select public.is_active()));

-- Unggah: hanya ke folder action item yang boleh diubah. Tidak ada policy update,
-- jadi objek tidak bisa ditimpa.
drop policy if exists "attachments_objects_insert" on storage.objects;
create policy "attachments_objects_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'attachments'
    and public.can_edit_action_item((storage.foldername(name))[1])
  );

-- Hapus: pengunggah objek atau admin.
drop policy if exists "attachments_objects_delete" on storage.objects;
create policy "attachments_objects_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'attachments'
    and ((owner_id = (select auth.uid())::text and (select public.is_active())) or (select public.is_admin()))
  );

-- ---------------------------------------------------------------------
-- 3. Pengajuan proker
-- ---------------------------------------------------------------------
create table if not exists public.proker_requests (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 60),
  description   text check (char_length(description) <= 1000),
  reason        text not null check (char_length(reason) between 1 and 1000),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  decided_by    uuid references public.profiles (id) on delete set null,
  decided_at    timestamptz,
  decision_note text check (char_length(decision_note) <= 500),
  proker_id     uuid references public.prokers (id) on delete set null,
  created_at    timestamptz not null default now()
);

create index if not exists proker_requests_status_idx on public.proker_requests (status, created_at desc);
create index if not exists proker_requests_requested_by_idx on public.proker_requests (requested_by);
-- Satu pengajuan menunggu per nama.
create unique index if not exists proker_requests_pending_name_idx
  on public.proker_requests (lower(name)) where status = 'pending';

alter table public.proker_requests enable row level security;

drop policy if exists "proker_requests_select" on public.proker_requests;
create policy "proker_requests_select" on public.proker_requests
  for select to authenticated
  using (
    (requested_by = (select auth.uid()) and (select public.is_active()))
    or (select public.is_admin())
  );

drop policy if exists "proker_requests_insert" on public.proker_requests;
create policy "proker_requests_insert" on public.proker_requests
  for insert to authenticated
  with check (
    requested_by = (select auth.uid())
    and (select public.is_active())
    and status = 'pending'
    and decided_by is null and decided_at is null and decision_note is null and proker_id is null
  );

drop policy if exists "proker_requests_admin_update" on public.proker_requests;
create policy "proker_requests_admin_update" on public.proker_requests
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.proker_requests from anon;
grant select on public.proker_requests to authenticated;
grant insert (name, description, reason) on public.proker_requests to authenticated;
grant update (status, decided_by, decided_at, decision_note, proker_id) on public.proker_requests to authenticated;

-- Setujui (membuat proker) atau tolak. Security invoker: berjalan dengan hak admin
-- pemanggil, jadi RLS prokers dan proker_requests tetap berlaku.
create or replace function public.decide_proker_request(p_request_id uuid, p_approve boolean, p_note text default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  req public.proker_requests;
  new_proker uuid;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang boleh memutuskan pengajuan' using errcode = '42501';
  end if;

  select * into req from public.proker_requests where id = p_request_id for update;
  if not found then
    raise exception 'Pengajuan tidak ditemukan' using errcode = 'P0002';
  end if;
  if req.status <> 'pending' then
    raise exception 'Pengajuan sudah diputuskan' using errcode = '23514';
  end if;

  if p_approve then
    insert into public.prokers (name, description)
    values (trim(req.name), nullif(trim(coalesce(req.description, '')), ''))
    returning id into new_proker;
  end if;

  update public.proker_requests
    set status = case when p_approve then 'approved' else 'rejected' end,
        decided_by = auth.uid(),
        decided_at = now(),
        decision_note = nullif(trim(coalesce(p_note, '')), ''),
        proker_id = new_proker
    where id = p_request_id;

  return new_proker;
end;
$$;

revoke execute on function public.decide_proker_request(uuid, boolean, text) from anon, public;
grant execute on function public.decide_proker_request(uuid, boolean, text) to authenticated;
