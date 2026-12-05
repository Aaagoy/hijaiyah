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
2. **Model suara** (±66 MB, tidak di-commit): diunduh otomatis saat `npm run dev` atau `npm run build` pertama kali.
   Bisa juga diunduh manual dengan `npm run model:download`.
3. **Supabase**
   - Buat project di supabase.com.
   - Buka *SQL Editor*, jalankan isi `supabase/migrations/0001_init.sql`, `0002_grants.sql`, `0003_record_item.sql`, `0004_profile_edit.sql`, `0005_username_spaces.sql`, `0006_tester_flag.sql`, `0007_google_login.sql`, `0008_has_password.sql`, `0009_names_and_cooldowns.sql`, `0010_guest_trial.sql`, `0011_common_email_domains.sql`, lalu `0012_email_change_domains.sql` (berurutan).
   - Akun testing (semua level terbuka): `update public.profiles set is_tester = true where username = 'tester';`
   - *Authentication → URL Configuration*: isi *Site URL* (mis. `http://localhost:3000`) dan tambahkan
     `http://localhost:3000/auth/confirm` dan `http://localhost:3000/auth/callback` (serta URL produksi) ke *Redirect URLs*.
   - Aktifkan login Google (lihat [Login Google](#login-google)).
   - Salin `.env.example` menjadi `.env.local`, lalu isi URL, anon key, dan service role key.
4. **Isi konten:** `npm run seed` (cek dulu dengan `npm run seed -- --dry-run`). Jalankan setelah semua migrasi,
   karena seed juga mengisi kolom `trial` dari 0010.
5. **Jalankan:** `npm run dev`, lalu buka http://localhost:3000

## Login Google

User bisa mendaftar lewat Google atau email + password, tanpa email konfirmasi (*Confirm email* mati).
Daftar lewat email hanya menerima penyedia umum (Gmail, Yahoo, Outlook, iCloud, dan beberapa lainnya; daftar lengkap
di `src/lib/auth/email-domains.ts` dan migrasi 0011), supaya tidak ada akun dengan domain palsu. Daftar lewat Google
tidak dibatasi, dan akun lama tidak terpengaruh.

**Ganti email:** akun email yang tidak tersambung Google bisa mengganti emailnya di Profil dengan memasukkan password saat
ini. Emailnya langsung berganti tanpa kirim email, karena *Confirm email* mati. Email baru juga harus dari penyedia
umum, dan aturan ini dipasang di database lewat 0012. Akun lama yang emailnya bukan dari penyedia umum melihat
peringatan di halaman Belajar sampai emailnya diganti.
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
menghapus password, sesi, dan token email lama. Progres tetap ada. Biarkan *Allow manual linking* di Supabase mati,
karena pengaturan itu bisa membuat pengaman ini dilewati.

**Membuat password:** akun tanpa password (baru digabung atau dibuat lewat Google) bisa membuatnya di halaman profil,
boleh sama dengan yang lama. Setelah itu, user bisa masuk lewat email atau Google. Akun yang sudah punya password bisa
menggantinya di tempat yang sama dengan memasukkan password lama, yang diperiksa lewat login Supabase sehingga ikut
batas percobaan login. Setelah password dibuat atau diganti, perangkat lain perlu masuk lagi.
Kedua form ini memerlukan `0008_has_password.sql`. Kalau *Secure password change* aktif di Supabase dan sesinya sudah lebih
dari 24 jam, user perlu masuk lagi lewat Google dulu.

**Wajib diuji sebelum rilis** dengan Gmail milik sendiri yang belum terdaftar: daftar lewat email, lalu masuk lewat
Google di browser lain. Progres harus tetap ada dan password lama harus ditolak. Lalu buat password di profil, keluar,
dan pastikan email + password serta Google sama-sama bisa dipakai.

## Deploy ke Vercel

Mikrofon di browser hanya jalan lewat HTTPS, jadi untuk mencoba di HP web-nya perlu di-deploy.

1. Di vercel.com, *Add New → Project*, impor repo GitHub ini (framework terdeteksi otomatis: Next.js).
2. Isi *Environment Variables*: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, dan
   `SUPABASE_SERVICE_ROLE_KEY` (nilainya sama dengan di `.env.local`). Service role key hanya dipakai server untuk
   mencari email saat seseorang masuk dengan username, jadi **jangan** beri awalan `NEXT_PUBLIC_`. Tanpa kunci ini,
   masuk dengan email dan Google tetap jalan, tetapi masuk dengan username belum bisa dipakai.
3. Deploy. Saat build, `prebuild` menyalin runtime WASM dan mengunduh model ke `public/models/`.
4. Di *Supabase → Authentication → URL Configuration*, isi Site URL dengan URL Vercel (mis. `https://hijaiyah.vercel.app`),
   lalu tambahkan `https://hijaiyah.vercel.app/auth/confirm` dan `https://hijaiyah.vercel.app/auth/callback` ke Redirect URLs.
5. Tambahkan URL Vercel ke *Authorized JavaScript origins* di OAuth client Google. Redirect URI Google tetap memakai
   Callback URL Supabase.

**Memperbarui deploy yang sudah live ke `0009_names_and_cooldowns.sql`:**
- **Urutan:** deploy versi baru dulu (dengan `SUPABASE_SERVICE_ROLE_KEY`), lalu segera jalankan 0009.
- **Versi baru sebelum 0009 tetap bisa dipakai.** Nama tampilan sama dengan username, upload foto memakai cara lama, dan
  masuk dengan username belum bisa dipakai. Username yang didaftarkan sebelum 0009 tersimpan dengan huruf kecil semua.
- **Versi lama tidak cocok dengan 0009.** Upload fotonya ditolak, dan memilih huruf bisa menghapus foto yang sudah
  tersimpan. Jadi jangan jalankan 0009 selama versi lama masih live.

**Memperbarui deploy yang sudah live ke `0010_guest_trial.sql`:** urutannya bebas.
- Versi baru sebelum 0010: halaman `/coba` menampilkan "Mode coba belum tersedia" dan mengajak daftar. Fitur lain tetap jalan.
- Versi lama dengan 0010: tidak terpengaruh, karena 0010 hanya menambah kolom `trial` dan izin baca untuk tamu.
- `npm run seed` versi baru butuh 0010. Jalankan 0010 dulu sebelum seed.

**Memperbarui deploy yang sudah live ke `0011_common_email_domains.sql`:** deploy versi baru dulu, lalu jalankan 0011.
- Versi baru sebelum 0011: form daftar sudah menolak domain yang tidak umum, tapi pendaftaran yang dikirim langsung ke
  Supabase belum ditolak.
- Versi lama dengan 0011: domain palsu tetap ditolak, tapi pesannya keliru ("Username sudah dipakai").

**Memperbarui deploy yang sudah live ke `0012_email_change_domains.sql`:** deploy versi baru dulu, lalu jalankan 0012.
- Versi baru sebelum 0012: form ganti email di Profil sudah menolak domain yang tidak umum, tapi penggantian yang
  dikirim langsung ke Supabase belum ditolak.
- Versi lama dengan 0012: tidak terpengaruh, karena versi lama tidak punya form ganti email.

Jika hosting menolak file model yang besar, unggah model ke host lain yang mengizinkan CORS dan isi
`NEXT_PUBLIC_MODEL_URL`.

## Coba tanpa akun

Pengunjung bisa mencoba 2 bagian pertama Huruf Hijaiyah (`huruf-1` dan `huruf-2`) di `/coba` tanpa daftar: belajar
dan ujian, dengan bagian kedua terbuka setelah ujian bagian pertama selesai. Hasilnya disimpan di `sessionStorage` tab
itu, jadi hilang saat tab atau browser ditutup. Setelah daftar atau masuk, halaman `/belajar` memindahkan hasil itu ke
akun lewat `record_item` (bintang terbaik dan XP dihitung seperti ujian biasa), lalu menghapusnya dari browser.
Percobaan tamu tidak dicatat di tabel `attempts`. Bagian mana yang terbuka diatur oleh kolom `sublevels.trial`, yang
diisi seed dari `src/lib/content/curriculum.ts`.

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
| `npm run dev` / `build` / `start` | Next.js (`dev` dan `build` otomatis menyalin file WASM onnxruntime ke `public/ort/` dan mengunduh model kalau belum ada) |
| `npm test` | Unit test (termasuk tes model asli bila `public/models/` ada, dan tes SQL via PGlite) |
| `npm run lint` | ESLint |
| `npm run model:download` | Unduh model Zipformer |
| `npm run seed` | Upsert level/sub-level/item + upload audio ke Supabase |
| `npm run audio:checklist` | Tulis ulang daftar rekaman |

## Lisensi model

Kode: bebas digunakan. Model dan corpus Tilawa berlisensi **NPL-1.2 (non-komersial, share-alike)**,
jadi aman untuk web gratis ini; jangan dipakai untuk produk berbayar tanpa izin pemiliknya.
