-- =====================================================================
-- 20261221000002 · Audit trail append-only
-- Baris kind = 'change' hanya bisa ditulis oleh trigger (security definer) dan tidak bisa
-- diubah atau dihapus oleh siapa pun lewat API, termasuk admin dan pelaku perubahan.
-- Catatan manual (kind = 'note') tetap: penulis atau admin boleh menghapus, tidak bisa diedit.
-- Sekaligus: catatan penutup wajib saat status menjadi Done/Cancelled dan alasan wajib saat
-- deadline digeser. Keduanya ikut tercatat di history.
-- Aman dijalankan ulang. Catatan: jangan jalankan ulang schema.sql setelah migration ini,
-- karena schema.sql memasang lagi trigger log lama.
-- =====================================================================

-- closing_note disimpan permanen (dikosongkan lagi saat item dibuka kembali).
-- deadline_change_reason hanya kendaraan: trigger membacanya lalu mengosongkannya.
alter table public.action_items
  add column if not exists closing_note text check (char_length(closing_note) <= 2000),
  add column if not exists deadline_change_reason text check (char_length(deadline_change_reason) <= 500);

-- ---------------------------------------------------------------------
-- Trigger audit baru (BEFORE UPDATE supaya bisa memvalidasi dan mengosongkan kolom alasan).
-- Insert ke history berjalan dalam transaksi yang sama: bila update gagal, history ikut batal.
-- Pelaku = auth.uid(); untuk proses server (webhook Telegram) dipakai app.actor_id yang di-set
-- oleh fungsi RPC khusus service role.
-- ---------------------------------------------------------------------
create or replace function public.audit_action_item_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changes text[] := '{}';
  old_pic text;
  new_pic text;
  actor uuid := coalesce(
    (select auth.uid()),
    nullif(current_setting('app.actor_id', true), '')::uuid
  );
  reason text := nullif(trim(new.deadline_change_reason), '');
  was_closed boolean := old.status in ('Done', 'Cancelled');
  is_closed boolean := new.status in ('Done', 'Cancelled');
  deadline_moved boolean := old.deadline is not null and new.deadline is distinct from old.deadline;
begin
  new.deadline_change_reason := null;

  if was_closed and not is_closed then
    new.closing_note := null;
  end if;

  if is_closed and not was_closed and nullif(trim(new.closing_note), '') is null then
    raise exception 'Catatan penutup wajib diisi saat status menjadi Done atau Cancelled'
      using errcode = '23514';
  end if;

  if deadline_moved and reason is null then
    raise exception 'Alasan perubahan deadline wajib diisi' using errcode = '23514';
  end if;

  if new.status is distinct from old.status then
    changes := changes || format('Status: %s → %s', old.status, new.status);
    if is_closed and not was_closed then
      changes := changes || format('Catatan penutup: %s', trim(new.closing_note));
    end if;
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
    if reason is not null then
      changes := changes || format('Alasan: %s', reason);
    end if;
  end if;

  if array_length(changes, 1) > 0 and actor is not null then
    insert into public.action_item_updates (action_item_id, content, kind, updated_by)
    values (new.id, left(array_to_string(changes, E'\n'), 4000), 'change', actor);
  end if;

  return new;
end;
$$;

drop trigger if exists log_action_item_change on public.action_items;
drop trigger if exists audit_action_item_change on public.action_items;
create trigger audit_action_item_change
  before update on public.action_items
  for each row execute function public.audit_action_item_change();

-- ---------------------------------------------------------------------
-- Immutability baris history
-- ---------------------------------------------------------------------
-- Sengaja security invoker: current_user di sini adalah role pemanggil ('authenticated' untuk
-- klien, pemilik fungsi untuk insert dari trigger audit yang security definer).
create or replace function public.guard_action_item_update_rows()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- Klien (role authenticated/anon) tidak pernah boleh menulis baris change.
    if new.kind = 'change' and current_user in ('authenticated', 'anon') then
      raise exception 'Baris audit hanya ditulis oleh sistem' using errcode = '42501';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    raise exception 'History tidak bisa diedit' using errcode = '42501';
  end if;

  -- DELETE: baris change hanya ikut terhapus bila action item induknya dihapus (cascade).
  if old.kind = 'change'
     and pg_trigger_depth() <= 1
     and exists (select 1 from public.action_items where id = old.action_item_id) then
    raise exception 'Baris audit tidak bisa dihapus' using errcode = '42501';
  end if;
  return old;
end;
$$;

drop trigger if exists guard_action_item_update_rows on public.action_item_updates;
create trigger guard_action_item_update_rows
  before insert or update or delete on public.action_item_updates
  for each row execute function public.guard_action_item_update_rows();

-- Hapus hanya catatan manual: oleh penulis aktif atau admin.
drop policy if exists "action_item_updates_delete" on public.action_item_updates;
create policy "action_item_updates_delete" on public.action_item_updates
  for delete to authenticated
  using (
    kind = 'note'
    and (
      (updated_by = (select auth.uid()) and (select public.is_active()))
      or (select public.is_admin())
    )
  );

-- Tidak ada policy UPDATE dan grant UPDATE dicabut eksplisit.
revoke update, truncate on public.action_item_updates from authenticated, anon;

-- ---------------------------------------------------------------------
-- RPC untuk webhook Telegram: tandai In Progress atas nama user tertentu.
-- Hanya service_role yang boleh memanggil. Memeriksa bahwa user aktif dan berhak mengubah item.
-- ---------------------------------------------------------------------
create or replace function public.mark_action_item_in_progress(p_item_id uuid, p_actor_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  item record;
  actor_role text;
begin
  select role into actor_role from public.profiles where id = p_actor_id and status = 'active';
  if actor_role is null then
    return 'forbidden';
  end if;

  select id, status, pic_id, created_by into item from public.action_items where id = p_item_id;
  if item.id is null then
    return 'not_found';
  end if;
  if actor_role <> 'admin' and item.pic_id is distinct from p_actor_id
     and item.created_by is distinct from p_actor_id then
    return 'forbidden';
  end if;
  if item.status = 'In Progress' then
    return 'unchanged';
  end if;
  if item.status in ('Done', 'Cancelled') then
    return 'closed';
  end if;

  perform set_config('app.actor_id', p_actor_id::text, true);
  update public.action_items set status = 'In Progress' where id = p_item_id;
  return 'ok';
end;
$$;

revoke execute on function public.mark_action_item_in_progress(uuid, uuid) from anon, authenticated, public;
grant execute on function public.mark_action_item_in_progress(uuid, uuid) to service_role;
