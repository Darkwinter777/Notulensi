-- =====================================================================
-- CONTOH (bukan migration): jadwalkan digest Telegram harian dengan pg_cron + pg_net.
-- Rahasia disimpan di Supabase Vault, tidak pernah ditulis di SQL ini.
-- Jalankan di SQL Editor setelah aplikasi ter-deploy dan CRON_SECRET terpasang di Vercel.
-- =====================================================================

-- 1. Aktifkan ekstensi (Dashboard > Database > Extensions, atau:)
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 2. Simpan URL aplikasi dan CRON_SECRET ke Vault. Ganti placeholder lalu jalankan SEKALI.
--    Nilai CRON_SECRET harus sama dengan environment variable di Vercel.
-- select vault.create_secret('https://domain-aplikasi-kamu', 'notulen_app_url');
-- select vault.create_secret('<isi-CRON_SECRET>', 'notulen_cron_secret');

-- 3. Jadwal 01:00 UTC = 08:00 WIB setiap hari.
select cron.unschedule('telegram-digest')
where exists (select 1 from cron.job where jobname = 'telegram-digest');

select cron.schedule(
  'telegram-digest',
  '0 1 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'notulen_app_url')
           || '/api/cron/telegram-digest',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'notulen_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- Cek riwayat eksekusi:
-- select * from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'telegram-digest') order by start_time desc limit 5;
-- Cek respons HTTP:
-- select id, status_code, content from net._http_response order by created desc limit 5;
