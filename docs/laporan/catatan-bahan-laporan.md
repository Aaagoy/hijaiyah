# Catatan bahan laporan TA: BacaIQRA

Disusun 2026-12-06 dari kode, spec di `docs/superpowers/specs/`, naskah presentasi, riwayat commit, dan sesi pengerjaan
5–6 Desember 2026. Semua angka dicek pada tanggal itu. Kalau kode berubah, cek ulang angkanya sebelum dipakai di laporan.

## 1. Ringkasan proyek

BacaIQRA (repo `hijaiyah`) adalah web gratis untuk belajar membaca huruf hijaiyah, harakat, dan tanwin secara bertahap.
Pengguna mendengar contoh, membaca lewat mikrofon, lalu bacaannya langsung diperiksa **di perangkat pengguna sendiri**.
Suara tidak pernah dikirim atau disimpan. Proyek Tugas Akhir Pelatihan Fullstack Developer 2026 oleh Yoga Pratama Fajri.

- **Masalah:** belajar hijaiyah biasanya butuh guru yang mendengarkan. Kalau belajar sendiri lewat video atau aplikasi,
  tidak ada yang memberi tahu bacaan sudah benar atau belum.
- **Sasaran pengguna:** pemula, termasuk anak-anak, yang belajar tanpa guru di samping. Web harus gratis dan jalan di HP
  biasa.
- **Konsep:** bertahap seperti aplikasi belajar bergaya Duolingo, dengan level, bintang, dan XP.

## 2. Teknologi

| Bagian | Teknologi |
| --- | --- |
| Frontend + backend | Next.js 16 (App Router, server actions, `proxy.ts`), React 19, TypeScript |
| Tampilan | Tailwind CSS 4, font Amiri untuk teks Arab |
| Data, login, file | Supabase: Postgres (RLS), Auth (email + password, Google), Storage (audio contoh, foto profil) |
| Pengenal suara | `@tilawa/core` (model Zipformer CTC, int8, ±66 MB) + `onnxruntime-web` di Web Worker |
| Pengujian | Vitest, PGlite (Postgres di Node untuk menguji migrasi SQL) |
| Deploy | Vercel men-deploy otomatis dari branch `main` (project `belajarhijaiyah`); naskah presentasi menyebut demo di VPS |

Lisensi model Tilawa NPL-1.2 (non-komersial), sesuai karena web ini gratis.

## 3. Fitur

| Fitur | Ringkasnya | Kode utama |
| --- | --- | --- |
| Materi bertahap | 11 level (9 aktif, Tajwid dan Potongan kata "Segera hadir"), 50 sub-level, 252 soal | `src/lib/content/curriculum.ts` |
| Audio contoh | 196 rekaman (7 jenis × 28 huruf) dipakai untuk 252 soal; soal dengan bacaan sama berbagi rekaman | `scripts/seed.ts` |
| Mode Belajar | Kartu: lihat, dengar, coba baca, tanpa nilai | `src/components/practice/` |
| Mode Ujian | Soal diacak, bintang per soal, XP; tiap soal benar langsung disimpan | `src/lib/practice/session-state.ts` |
| Lewati soal dan rangkuman | Tombol "Lewati dulu" setelah 3 kali gagal; rangkuman di akhir putaran (Coba lagi, Latihan dulu, Kembali) | `session-state.ts`, `practice-session.tsx` |
| Lanjut ujian | Keluar di tengah ujian lalu kembali: lanjut dari soal yang belum benar | `src/lib/practice/resume.ts` |
| Buka bertahap | Sub-level berikutnya terbuka setelah semua soal sub-level ini benar | `src/lib/progress/unlock.ts` |
| Akun | Daftar dengan username, email, password, atau lewat Google; masuk dengan email **atau** username | `src/app/(auth)/` |
| Profil | Nama tampilan bebas (boleh emoji), username unik, avatar huruf hijaiyah atau foto, batas ganti 7 hari, buat/ganti password | `src/app/profil/` |
| Akun tester | `profiles.is_tester` membuka semua level, untuk demo | migrasi 0006 |
| **Coba tanpa akun** (5 Des) | Pengunjung mencoba 2 bagian pertama (`huruf-1`, `huruf-2`) tanpa daftar; hasil pindah ke akun setelah daftar/masuk | `src/app/coba/`, `src/lib/guest/` |
| Navbar di latihan (5 Des) | Halaman belajar/ujian untuk user login memakai navbar; XP diperbarui setelah ujian | `src/app/belajar/[sublevel]/page.tsx` |
| **Email penyedia umum** (6 Des) | Daftar lewat email hanya dari 21 domain umum (Gmail, Yahoo, Outlook, iCloud, …) | `src/lib/auth/email-domains.ts`, migrasi 0011 |
| **Ganti email** (6 Des) | Akun lama berdomain palsu mendapat peringatan di halaman Belajar dan bisa ganti email di Profil | `src/lib/auth/account.ts`, `src/app/profil/email-form.tsx`, migrasi 0012 |

## 4. Arsitektur dan alur data

### Pengecekan bacaan (seluruhnya di browser)
1. Mikrofon direkam maksimal 3,5 detik, lalu diubah ke mono 16 kHz (`use-recorder.ts`).
2. Di Web Worker (`recognizer.worker.ts`), model dimuat dari Cache Storage. Model hanya diunduh sekali per browser.
3. `engine.ts`: deteksi bagian bersuara dari energi audio, potong dan normalisasi, hitung fitur fbank, lalu model
   Zipformer menghasilkan probabilitas fonem per frame.
4. `scoring.ts`: tiap soal punya bacaan target dan daftar bacaan salah yang mungkin (harakat lain, versi dengan/tanpa
   tanwin, huruf yang bentuknya mirip). Semua kandidat ditambah "diam" diperingkat dengan log-likelihood paksa dikurangi
   log-likelihood bebas untuk seluruh rekaman, dengan penalti untuk suara tambahan.
5. Bacaan dinilai benar kalau target menang **dan** skor per token-nya ≥ `ACCEPT_SCORE` (−3). Kalau pemenangnya pun di
   bawah ambang, hasilnya "belum tepat" tanpa menebak bacaan salah tertentu.
6. Skor, status, dan transkrip tebakan bebas (bukan suara) dicatat ke tabel `attempts` untuk analisis.

Catatan: bagian "Cara pengecekan bacaan" di README masih menulis versi lama (skor dibagi jumlah token untuk peringkat).
Yang benar adalah poin 4–5 di atas.

### Database
- **Tabel:** `levels`, `sublevels`, `items` (konten), `profiles`, `item_progress`, `sublevel_progress`, `attempts`.
- **12 migrasi SQL** (`supabase/migrations/0001`–`0012`), dijalankan manual berurutan di SQL Editor Supabase.
- **Keamanan:**
  - Semua tabel memakai Row Level Security; pengguna hanya membaca datanya sendiri.
  - Hak akses tabel diberikan eksplisit dan seminimal mungkin (project Supabase baru tidak memberi hak apa pun).
  - Progres, XP, dan profil hanya bisa diubah lewat fungsi database `security definer`: `record_item`,
    `complete_sublevel`, `update_username`, `update_display_name`, `set_avatar`, `set_photo`.
  - `record_item` menyimpan bintang terbaik, memberi XP hanya dari peningkatan, dan mengunci baris profil supaya dua
    tab tidak mendapat XP dua kali.
  - Trigger pada `auth.users`: membuat profil saat daftar, mengamankan penggabungan akun Google (0007), menolak domain
    email palsu saat daftar (0011) dan saat ganti email (0012).
  - Kunci service role hanya di server, dipakai untuk mencari email dari username saat masuk.

### Aturan permainan
- Bintang per soal: benar di percobaan ke-1 → 3; ke-2 s.d. ke-4 → 2; ke-5 dst. → 1.
- Bintang sub-level = rata-rata bintang soal, dibulatkan ke bawah. Ulang boleh, yang disimpan yang terbaik.
- XP = 10 per bintang, hanya dari peningkatan (anti-farming).
- Level pengguna: level n butuh 25·(n−1)·(n+2) XP (level 2 = 100, level 3 = 250).
- Aturan ini ditulis di TypeScript (`progression.ts`) dan di SQL (`record_item`, `complete_sublevel`), dan harus selalu
  sama.

## 5. Keputusan desain dan alasannya

| Keputusan | Alasan | Alternatif yang ditolak |
| --- | --- | --- |
| Cek bacaan di browser | Suara anak tidak keluar perangkat; tanpa server GPU, jadi tetap gratis; jalan walau internet lambat setelah model tersimpan | Inferensi di server: berbayar, suara keluar perangkat |
| Bandingkan dengan daftar kandidat | Lebih andal untuk suara pendek; bisa menyebut kesalahan ("kamu membaca bi, harusnya ba") | Tebak teks bebas lalu dibandingkan: rawan kosong/ngawur untuk satu suku kata |
| Model disajikan dari aplikasi sendiri, diunduh saat build | Model ±66 MB melebihi batas file 50 MB Supabase Storage | Simpan di Supabase Storage |
| Tanpa email konfirmasi | Anak bisa langsung belajar; tidak terkena batas kirim email bawaan Supabase | Konfirmasi email |
| Penggabungan Google menghapus password lama | Tanpa konfirmasi, orang bisa daftar dengan email orang lain; Google membuktikan pemilik email | Membiarkan password lama |
| Dua nama: nama tampilan bebas + username unik | Banyak anak bernama sama; nama boleh emoji; masuk tetap dengan username | Satu nama bebas (tidak bisa untuk masuk); username ber-emoji (sulit diketik) |
| Email dari username dicari di server dengan service role | Email anak tidak pernah sampai ke browser | Fungsi yang bisa dipanggil pengunjung; cek password di SQL (melewati batas percobaan login) |
| Lewati soal + rangkuman setelah satu putaran | User tidak terjebak di satu huruf; tetap wajib semua benar sebelum bagian berikutnya terbuka | Antrean berputar; boleh lanjut walau belum semua benar |
| Coba tanpa akun: 2 bagian dibuka di database (migrasi 0010) | Masukan saat presentasi: kebanyakan orang malas membuat akun hanya untuk mencoba | Materi tamu dari kode (dua sumber materi); akun anonim Supabase (butuh "manual linking" yang harus mati) |
| Hasil tamu di `sessionStorage` | Keputusan user: hasil tamu ikut terhapus saat browser ditutup | `localStorage` (ditolak user) |
| Model suara baru diunduh saat membuka latihan | Halaman awal dan `/coba` tetap ringan | Unduh di halaman awal |
| Hanya domain email umum (daftar 21 domain) | Mencegah akun asal-asalan dengan domain palsu; dicek di form dan di database supaya tidak bisa dilewati lewat API | Cek DNS domain (tidak bisa di database, butuh internet saat daftar); konfirmasi email; daftar domain terlarang |
| Ganti email butuh password saat ini | Orang yang memakai perangkat yang lupa di-logout tidak bisa mengambil alih akun | Ganti email tanpa password |
| Lupa password **ditunda** | Cara "email benar langsung ganti password" berarti siapa pun yang tahu email orang lain bisa mengambil alih akun | Lihat bagian 9 |

## 6. Pengujian

- **Tes otomatis:** 426 tes di 37 file, semuanya lulus (6 Des 2026). Saat presentasi 3 Des: 338 tes di 29 file.
  - Logika murni (kurikulum, skor, aturan bintang/XP, buka bertahap, alur ujian, validasi form, data tamu) diuji di
    Vitest.
  - Server action diuji dengan Supabase di-mock di batasnya.
  - **Migrasi SQL diuji di PGlite:** semua file migrasi dijalankan ke Postgres di memori dengan skema `auth`/`storage`
    tiruan. RLS, hak akses, fungsi, dan trigger ikut teruji, termasuk dengan role terbatas yang dipakai Supabase Auth.
  - Tes model asli (`engine.test.ts`) jalan kalau model sudah diunduh.
- **Pengecekan lain:** `tsc --noEmit` (typecheck), ESLint, dan `next build` lulus.
- **Uji manual oleh user di website live:**
  - Mode coba tanpa akun tampil setelah migrasi 0010.
  - Daftar dengan email domain palsu ditolak setelah 0011.
  - Ganti email dari Profil berhasil setelah 0012.
  - Fitur yang butuh mikrofon diuji manual di HP dan laptop.
- **Metode:** fitur baru ditulis dengan TDD (tes ditulis dan dilihat gagal dulu, baru kodenya).

## 7. Deploy dan operasional
- Push ke `main` → Vercel men-deploy otomatis. Saat build, `prebuild` menyalin file WASM onnxruntime dan mengunduh model.
- `npm run dev` juga mengunduh model kalau belum ada (ditambahkan 6 Des, setelah laptop yang baru clone gagal dengan
  "Gagal mengunduh model (HTTP 404)").
- Migrasi dijalankan manual di SQL Editor Supabase. Urutan rilis fitur yang butuh migrasi: deploy kode dulu, lalu
  migrasi. Kode dibuat tetap jalan sebelum migrasinya dijalankan.
- Konten diisi dengan `npm run seed` (upsert level, sub-level, soal, dan unggah audio).
- Mikrofon di browser butuh HTTPS (atau localhost).

## 8. Masalah yang ditemui dan solusinya
- **Model 66 MB melebihi batas Supabase Storage:** model diunduh saat build dan disajikan dari server aplikasi dengan
  cache permanen; di browser disimpan di Cache Storage.
- **Suara bising dinilai sebagai tanwin ("ban"):** peringkat diubah ke skor seluruh rekaman dengan penalti suara
  tambahan, supaya diam dan bacaan panjang bersaing adil; deteksi suara dari energi audio dan normalisasi mikrofon pelan.
- **Tabel tidak terlihat oleh aplikasi:** project Supabase baru tidak memberi hak akses apa pun; semua hak ditulis
  eksplisit di migrasi.
- **Build gagal untuk halaman yang membaca sesi:** dengan `cacheComponents`, setiap halaman seperti itu butuh
  `loading.tsx`.
- **Callback Google mengarah ke host yang salah:** callback memakai host yang dibuka pengguna.

## 9. Keterbatasan dan rencana pengembangan
- **Akurasi pengecekan belum diukur dengan rekaman banyak orang.** Ambang `ACCEPT_SCORE` (−3) masih nilai awal. Data
  dari tabel `attempts` (skor, status, transkrip) sudah siap untuk menyetelnya dan menghitung akurasi.
- **Lupa password belum ada.** Tiga pilihan yang aman sudah dibahas:
  1. lewat login Google (untuk email Gmail);
  2. kode pemulihan yang disimpan pengguna;
  3. tautan reset lewat email dengan layanan gratis (Brevo/Resend).
- **Email tidak diverifikasi** (konfirmasi mati). Daftar domain umum mencegah domain palsu, tapi alamat yang tidak ada
  di domain umum (mis. `asal123@gmail.com`) tetap bisa dipakai.
- **Materi Tajwid dan Potongan kata** masih "Segera hadir".
- **Fitur motivasi** (streak, leaderboard) belum ada.

## 10. Riwayat pengerjaan (dari git)
- **25 Nov:** desain MVP, kerangka Next.js, kurikulum, skor bacaan, mesin pengenal suara, Worker, skema Supabase,
  daftar/masuk, beranda belajar, alur latihan dan ujian, halaman awal dan profil.
- **26 Nov:** model diunduh saat build, hak akses tabel eksplisit, simpan progres per soal dan lanjut ujian, perbaikan
  deteksi suara.
- **27 Nov:** edit profil (username, avatar huruf/foto), username boleh spasi, akun tester.
- **1–2 Des:** login Google; logo dan ikon; nama tampilan, masuk dengan username, batas 7 hari, password di profil.
- **3–4 Des:** lewati soal dan rangkuman ujian, rekaman audio lengkap, perbaikan callback Google, naskah presentasi.
- **5 Des:** coba tanpa akun, navbar di latihan, hapus info ukuran model, `CLAUDE.md`.
- **6 Des:** model ikut diunduh saat `npm run dev`, email hanya dari penyedia umum, peringatan dan ganti email.

## 11. Sumber di repo
- Desain per fitur (alasan, pilihan yang ditolak): `docs/superpowers/specs/`
- Rencana implementasi: `docs/superpowers/plans/`
- Naskah presentasi dan contoh tanya jawab: `docs/presentasi/naskah-presentasi.md`
- Gambaran teknis lengkap: `CLAUDE.md`; cara menjalankan dan deploy: `README.md`
- Migrasi dan tesnya: `supabase/migrations/`, `src/lib/db/migration.test.ts`

## Usulan pemetaan ke bab laporan
Sesuaikan dengan templat kampus.
- **Pendahuluan:** bagian 1 (masalah, sasaran, tujuan).
- **Landasan teori:** pengenalan suara CTC dan model Zipformer, forced alignment / log-likelihood, Row Level Security,
  arsitektur Next.js + Supabase, gamifikasi.
- **Analisis dan perancangan:** bagian 3, 4, dan 5.
- **Implementasi dan pengujian:** bagian 4, 6, 7, dan 8.
- **Penutup:** bagian 9 (kesimpulan, keterbatasan, saran).
