-- Fase 2: status draft/published untuk meeting.
-- Idempoten. Meeting lama di-backfill menjadi 'published' (default kolom),
-- aplikasi baru menyisipkan 'draft' secara eksplisit lalu menekan Publikasikan.

alter table public.meetings
  add column if not exists status text not null default 'published',
  add column if not exists published_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'meetings_status_check'
  ) then
    alter table public.meetings
      add constraint meetings_status_check check (status in ('draft', 'published'));
  end if;
end $$;

-- Backfill: meeting lama dianggap sudah dipublikasikan sejak dibuat.
update public.meetings
  set published_at = coalesce(published_at, created_at)
  where status = 'published' and published_at is null;

create index if not exists meetings_status_idx on public.meetings (status);

-- Draft hanya terlihat oleh pembuatnya dan admin.
drop policy if exists "meetings_select" on public.meetings;
create policy "meetings_select" on public.meetings
  for select to authenticated
  using (
    (select public.is_active())
    and (
      status = 'published'
      or created_by = (select auth.uid())
      or (select public.is_admin())
    )
  );

-- Meeting yang sudah dipublikasikan tidak bisa kembali menjadi draft,
-- dan published_at diisi oleh database, bukan oleh klien.
create or replace function public.guard_meeting_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'published' then
      new.published_at := coalesce(new.published_at, now());
    else
      new.published_at := null;
    end if;
    return new;
  end if;

  if old.status = 'published' and new.status = 'draft' then
    raise exception 'Meeting yang sudah dipublikasikan tidak bisa dikembalikan ke draft'
      using errcode = '23514';
  end if;

  if old.status = 'draft' and new.status = 'published' then
    new.published_at := now();
  else
    new.published_at := old.published_at;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_meeting_status on public.meetings;
create trigger guard_meeting_status
  before insert or update on public.meetings
  for each row execute function public.guard_meeting_status();
