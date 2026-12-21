# Rencana fase lanjutan

Branch kerja: `feat/approval-telegram-export`. Branch `main` auto-deploy ke produksi, jadi kode baru
baru boleh di-merge setelah semua migration di bawah dijalankan di Supabase SQL Editor.

## Hasil audit (ringkas)

- Skema ada di `supabase/schema.sql` (idempotent, dijalankan sekali). Belum ada folder migration.
  Mulai sekarang setiap perubahan skema = file baru di `supabase/migrations/<timestamp>_<nama>.sql`,
  `schema.sql` tidak disentuh.
- Semua policy SELECT memakai `using (true)`: siapa pun yang berhasil sign up langsung bisa membaca
  semua data. `/register` terbuka.
- Policy `action_item_updates_delete` mengizinkan penulis menghapus barisnya sendiri, termasuk baris
  `kind = 'change'` dari trigger. Audit trail bisa dihapus oleh pelaku perubahan.
- Peserta meeting hanya `text[]` bebas, tidak terhubung ke user.
- Server action selalu `requireUser()` lalu memakai client RLS (bukan service role). Pola ini dipertahankan.
- Fungsi `security definer` sudah memakai `set search_path = ''`. Pola ini dipertahankan.

## Migration (urut)

| File | Isi |
|---|---|
| `20261221000001_profile_approval.sql` | `profiles.status`, `is_active()`, `handle_new_user` baru, semua RLS wajib aktif |
| `20261221000002_audit_trail_append_only.sql` | baris `change` immutable, trigger audit baru dengan catatan penutup dan alasan deadline |
| `20261221000003_meeting_participants.sql` | tabel `meeting_participants`, kolom `external_participants` |
| `20261221000004_meeting_drafts.sql` | `meetings.status` draft/published, RLS draft |
| `20261221000005_telegram.sql` | kolom Telegram, `telegram_link_tokens`, `notification_logs` |
| `20261221000006_attachments_proker_requests.sql` | bucket `attachments`, tabel `attachments`, `proker_requests` |
| `docs/sql/pg_cron_telegram_digest.example.sql` | contoh jadwal digest lewat pg_cron + pg_net + Vault (bukan migration) |

## Fase

1. Keamanan: approval user (`/pending`, Approve/Reject di `/users`), audit trail append-only,
   relasi peserta + filter "Meeting yang saya ikuti" + PIC peserta di atas.
2. Mobile dan alur: bottom nav, kartu action item, filter di bottom sheet, strip snap-x, sticky action
   bar, PWA ringan, toggle Semua/Milik Saya, catatan penutup, alasan deadline, draft + autosave.
3. Export gambar: `satori` + `@resvg/resvg-js` di runtime Node, font lokal WOFF, paginasi 7 baris.
4. Telegram: pairing token sekali pakai, webhook dengan secret header, notifikasi realtime non-blocking,
   digest harian lewat `/api/cron/telegram-digest`.
5. Produktivitas: lampiran (bucket privat, signed URL), pengajuan proker, duplikat meeting, command
   palette Ctrl+K, beban PIC + on-time rate, export CSV bulanan dengan mitigasi CSV injection.

Setiap fase diakhiri typecheck, lint dan build.
