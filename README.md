# Notulen

Aplikasi internal untuk mencatat notulensi meeting dan melacak action item sampai selesai.
Dibangun dengan Next.js 15 (App Router), TypeScript, Tailwind, shadcn/ui dan Supabase (Auth, Postgres, RLS).

## Fitur

- **Login dan register** dengan email dan password. Semua halaman selain login dan register dilindungi middleware.
- **Role admin dan member.** Pengguna pertama yang mendaftar otomatis menjadi admin, pendaftar berikutnya menjadi member.
- **Dashboard** menampilkan jumlah meeting, overdue, in progress, done dan on hold. Ada strip deadline dua minggu ke depan dan tabel item yang overdue atau jatuh tempo dalam 7 hari, dengan filter status cepat.
- **Meeting**: CRUD notulensi (judul, tanggal, peserta, agenda, pembahasan, keputusan). Halaman detail menampilkan action item terkait dan bisa langsung menambah action item baru.
- **Action item**: CRUD dengan PIC, deadline, status, prioritas, proker dan meeting terkait. Tabel bisa difilter berdasarkan status, PIC, proker, kata kunci dan deadline. Setiap item punya history: catatan progres manual ditambah log otomatis setiap kali status, PIC atau deadline berubah.
- **Proker**: master program kerja (XOC, SDM, IMSO, CPB sudah di-seed). Hanya admin yang bisa mengubah.
- **Pengguna** (khusus admin): daftar pengguna dan pengubahan role.
- **Profil**: ubah nama dan ganti password.

## Hak akses

Aturan ini ditegakkan oleh Row Level Security di database, bukan hanya di UI.

| Data | Lihat | Tambah | Ubah | Hapus |
|---|---|---|---|---|
| Profil | semua user login | otomatis saat register | diri sendiri (role hanya oleh admin) | - |
| Proker | semua user login | admin | admin | admin |
| Meeting | semua user login | semua user login | pembuat atau admin | pembuat atau admin |
| Action item | semua user login | semua user login | pembuat, PIC atau admin | pembuat atau admin |
| Update/history | semua user login | yang boleh mengubah item | - | penulis catatan atau admin |

Log perubahan otomatis (`kind = 'change'`) hanya bisa ditulis oleh trigger database, jadi tidak bisa dipalsukan dari klien.

## Struktur folder

```
supabase/schema.sql        Skema tabel, fungsi, trigger, RLS dan seed proker
src/middleware.ts          Refresh sesi Supabase dan proteksi route
src/actions/               Server Actions (semua mutasi data)
src/lib/data/              Query baca data untuk Server Components
src/lib/supabase/          Client Supabase untuk browser, server, middleware dan admin
src/lib/validation.ts      Skema Zod untuk semua form
src/components/            Komponen bersama (tabel, form, dialog, penanda status)
src/components/ui/         Komponen shadcn/ui
src/app/(auth)/            Halaman login dan register
src/app/(app)/             Halaman yang butuh login (dashboard, meetings, action-items, prokers, users, profile)
```

## Setup Supabase

1. Buat project baru di [supabase.com](https://supabase.com).
2. Buka **SQL Editor**, buat query baru, tempel seluruh isi `supabase/schema.sql`, lalu **Run**. Skrip ini aman dijalankan ulang.
3. Buka **Authentication > URL Configuration**:
   - **Site URL**: `http://localhost:3000` untuk lokal, ganti dengan domain Vercel saat production.
   - **Redirect URLs**: tambahkan `http://localhost:3000/auth/confirm` dan `https://<domain-kamu>/auth/confirm`.
4. Konfirmasi email aktif secara default (**Authentication > Sign In / Providers > Email > Confirm email**). Untuk aplikasi internal kecil kamu boleh mematikannya supaya pengguna langsung bisa login setelah register.
5. Ambil kunci di **Project Settings > API**: Project URL, publishable/anon key dan secret/service role key.
6. Daftar lewat halaman `/register`. Akun pertama otomatis menjadi admin.

## Environment variables

Salin `.env.example` menjadi `.env.local` lalu isi nilainya. Jangan pernah commit `.env.local`.

| Variabel | Wajib | Keterangan |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ya | Project URL Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ya | Publishable/anon key. Aman di browser karena dibatasi RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | tidak | Secret key, hanya dipakai di server untuk menampilkan login terakhir di halaman Pengguna. Melewati RLS, jadi jangan diberi prefix `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SITE_URL` | tidak | URL publik aplikasi untuk link di email konfirmasi. Default: host dari request |
| `NEXT_PUBLIC_APP_TIMEZONE` | tidak | Zona waktu untuk menghitung overdue dan H-n. Default `Asia/Jakarta` |

## Menjalankan di lokal

Butuh Node.js 20 atau lebih baru.

```bash
npm install
cp .env.example .env.local   # lalu isi nilainya
npm run dev
```

Buka http://localhost:3000. Perintah lain:

```bash
npm run build   # build production
npm run lint    # ESLint
npx tsc --noEmit
```

## Deploy ke Vercel

1. Push repo ke GitHub, GitLab atau Bitbucket.
2. Di Vercel pilih **Add New > Project**, import repo. Framework terdeteksi otomatis sebagai Next.js.
3. Di **Environment Variables** isi variabel dari tabel di atas. `NEXT_PUBLIC_SITE_URL` sebaiknya diisi domain production, misalnya `https://notulen.vercel.app`.
4. Deploy.
5. Kembali ke Supabase **Authentication > URL Configuration**, ganti Site URL ke domain Vercel dan tambahkan `https://<domain>/auth/confirm` ke Redirect URLs.

## Catatan teknis

- Semua mutasi lewat Server Actions dan divalidasi Zod di server. Aksi khusus admin juga memeriksa role di server sebelum menyentuh database.
- Bila RLS menolak sebuah update atau delete, Supabase tidak mengembalikan error melainkan nol baris. Aksi mendeteksi ini dan menampilkan pesan "tidak punya akses".
- `created_by` diisi dari `auth.uid()` dan dikunci trigger, sehingga tidak bisa diubah setelah dibuat.
- Perubahan role dijaga trigger `guard_profile_update`: hanya admin yang bisa mengubah role, dan user biasa tidak bisa menaikkan role-nya sendiri.
