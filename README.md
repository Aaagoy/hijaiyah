# Hijaiyah

Website gratis untuk belajar membaca huruf hijaiyah, harakat, dan tanwin secara bertahap.
User mendengar contoh, membaca lewat mikrofon, dan bacaannya diperiksa **langsung di browser**
(suara tidak pernah dikirim atau disimpan). Proyek Tugas Akhir.

- Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · ESLint · Vitest
- Supabase: Auth (Google atau email + password), Postgres (konten, progres, XP, riwayat percobaan), Storage (audio contoh)
- Pengenal suara: [`@tilawa/core`](https://github.com/yazinsai/tilawa) + `onnxruntime-web` di Web Worker

Desain: [`docs/superpowers/specs/2026-11-25-hijaiyah-mvp-design.md`](docs/superpowers/specs/2026-11-25-hijaiyah-mvp-design.md)

## Menjalankan

1. **Install:** `npm install`
2. **Model suara** (±66 MB, tidak di-commit): `npm run model:download`
3. **Supabase**
   - Buat project di supabase.com.
   - Buka *SQL Editor*, jalankan isi `supabase/migrations/0001_init.sql`, `0002_grants.sql`, `0003_record_item.sql`, `0004_profile_edit.sql`, `0005_username_spaces.sql`, `0006_tester_flag.sql`, lalu `0007_google_login.sql` (berurutan).
   - Akun testing (semua level terbuka): `update public.profiles set is_tester = true where username = 'tester';`
   - *Authentication → URL Configuration*: isi *Site URL* (mis. `http://localhost:3000`) dan tambahkan
     `http://localhost:3000/auth/confirm` dan `http://localhost:3000/auth/callback` (serta URL produksi) ke *Redirect URLs*.
   - Aktifkan login Google (lihat [Login Google](#login-google)).
   - Salin `.env.example` menjadi `.env.local`, lalu isi URL, anon key, dan service role key.
4. **Isi konten:** `npm run seed` (cek dulu dengan `npm run seed -- --dry-run`)
5. **Jalankan:** `npm run dev`, lalu buka http://localhost:3000

## Login Google

User bisa mendaftar lewat Google atau email + password, tanpa email konfirmasi (*Confirm email* mati).
Username awal akun Google diambil dari bagian email sebelum `@` dan bisa diganti di halaman profil.

1. **Jalankan `0007_google_login.sql` sebelum mengaktifkan Google.** Kalau gagal, jangan aktifkan Google.
2. Di [Google Auth Platform](https://console.cloud.google.com/auth/overview):
   - Isi nama aplikasi dan email dukungan, lalu pilih Audience *External*.
   - Pakai hanya scope `openid`, `email`, dan `profile`. Untuk rilis, ubah status aplikasi ke *In production*.
   - Di *Clients*, buat OAuth client *Web application*. Isi *Authorized JavaScript origins* dengan
     `http://localhost:3000`, dan *Authorized redirect URIs* dengan *Callback URL* dari halaman provider Google di
     Supabase (`https://<project-ref>.supabase.co/auth/v1/callback`).
3. Di *Supabase → Authentication → Providers → Google*, aktifkan provider lalu isi Client ID dan Client Secret.
   Client Secret cukup disimpan di Supabase: jangan masukkan ke `.env.local`, Vercel, atau repo.

**Kalau email yang sama sudah terdaftar:** Supabase menggabungkan kedua akun. Email pendaftar tidak diverifikasi, jadi
password itu bisa saja dibuat orang lain. Karena itu, saat Google pertama kali digabungkan, trigger `on_google_linked`
menghapus password, sesi, dan token email lama. Progres tetap ada, dan setelah itu user masuk lewat Google.

**Wajib diuji sebelum rilis** dengan Gmail milik sendiri yang belum terdaftar: daftar lewat email, lalu masuk lewat
Google di browser lain. Progres harus tetap ada dan password lama harus ditolak.

## Deploy ke Vercel

Mikrofon di browser hanya jalan lewat HTTPS, jadi untuk mencoba di HP web-nya perlu di-deploy.

1. Di vercel.com, *Add New → Project*, impor repo GitHub ini (framework terdeteksi otomatis: Next.js).
2. Isi *Environment Variables*: `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   (service role key **tidak** perlu di Vercel).
3. Deploy. Saat build, `prebuild` menyalin runtime WASM dan mengunduh model ke `public/models/`.
4. Di *Supabase → Authentication → URL Configuration*, isi Site URL dengan URL Vercel (mis. `https://hijaiyah.vercel.app`),
   lalu tambahkan `https://hijaiyah.vercel.app/auth/confirm` dan `https://hijaiyah.vercel.app/auth/callback` ke Redirect URLs.
5. Tambahkan URL Vercel ke *Authorized JavaScript origins* di OAuth client Google. Redirect URI Google tetap memakai
   Callback URL Supabase.

Jika hosting menolak file model yang besar, unggah model ke host lain yang mengizinkan CORS dan isi
`NEXT_PUBLIC_MODEL_URL`.

## Audio contoh

Rekam satu file per item ke `content/audio/<kunci-item>.<ext>` (mp3/m4a/wav/webm/ogg), lalu jalankan
`npm run seed` lagi. Daftar lengkap (252 item) ada di [`content/audio/README.md`](content/audio/README.md);
buat ulang dengan `npm run audio:checklist`. Item tanpa audio tetap bisa dilatih.

## Cara pengecekan bacaan

Rekaman mikrofon → mono 16 kHz → fitur fbank → model Zipformer (`@tilawa/core`) → log-probabilitas fonem per frame.
Tiap item punya fonem target dan daftar kandidat bacaan salah (harakat lain, versi tanwin/tanpa tanwin, huruf yang
bentuknya mirip). Skor tiap kandidat = (log-likelihood paksa − log-likelihood bebas) / jumlah token
(`src/lib/recognition/scoring.ts`). Bacaan benar jika target menang dan skornya ≥ `ACCEPT_SCORE` (awal: −3).
Transkrip tebakan bebas ikut disimpan di tabel `attempts` untuk analisis.

**Belum disetel dengan suara asli.** Rekam beberapa pembaca, lihat kolom `score` di `attempts`, lalu sesuaikan
`ACCEPT_SCORE`.

## Skrip

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js (otomatis menyalin file WASM onnxruntime ke `public/ort/`) |
| `npm test` | Unit test (termasuk tes model asli bila `public/models/` ada, dan tes SQL via PGlite) |
| `npm run lint` | ESLint |
| `npm run model:download` | Unduh model Zipformer |
| `npm run seed` | Upsert level/sub-level/item + upload audio ke Supabase |
| `npm run audio:checklist` | Tulis ulang daftar rekaman |

## Lisensi model

Kode: bebas digunakan. Model dan corpus Tilawa berlisensi **NPL-1.2 (non-komersial, share-alike)**,
jadi aman untuk web gratis ini; jangan dipakai untuk produk berbayar tanpa izin pemiliknya.
