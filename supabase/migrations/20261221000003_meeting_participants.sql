-- =====================================================================
-- 20261221000003 · Peserta meeting terhubung ke user
-- Peserta internal = baris meeting_participants. Tamu luar tetap teks di external_participants.
-- Kolom lama participants dibiarkan (aplikasi menulis keduanya) supaya versi aplikasi yang
-- sedang live tidak rusak selama migration dan deploy tidak bersamaan.
-- Aman dijalankan ulang.
-- =====================================================================

alter table public.meetings
  add column if not exists external_participants text[] not null default '{}';

update public.meetings
set external_participants = participants
where external_participants = '{}' and participants <> '{}';

create table if not exists public.meeting_participants (
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (meeting_id, user_id)
);

create index if not exists meeting_participants_user_idx on public.meeting_participants (user_id);

alter table public.meeting_participants enable row level security;

-- Baca: ikut aturan baca meeting (subquery ke meetings memakai RLS meetings, termasuk draft).
drop policy if exists "meeting_participants_select" on public.meeting_participants;
create policy "meeting_participants_select" on public.meeting_participants
  for select to authenticated
  using (
    (select public.is_active())
    and exists (select 1 from public.meetings m where m.id = meeting_id)
  );

-- Tulis: hanya yang boleh mengubah meeting, dan peserta harus user aktif.
drop policy if exists "meeting_participants_insert" on public.meeting_participants;
create policy "meeting_participants_insert" on public.meeting_participants
  for insert to authenticated
  with check (
    (select public.is_active())
    and exists (
      select 1 from public.meetings m
      where m.id = meeting_id
        and (m.created_by = (select auth.uid()) or (select public.is_admin()))
    )
    and exists (select 1 from public.profiles p where p.id = user_id and p.status = 'active')
  );

drop policy if exists "meeting_participants_delete" on public.meeting_participants;
create policy "meeting_participants_delete" on public.meeting_participants
  for delete to authenticated
  using (
    (select public.is_active())
    and exists (
      select 1 from public.meetings m
      where m.id = meeting_id
        and (m.created_by = (select auth.uid()) or (select public.is_admin()))
    )
  );

revoke all on public.meeting_participants from anon;
grant select, insert, delete on public.meeting_participants to authenticated;
