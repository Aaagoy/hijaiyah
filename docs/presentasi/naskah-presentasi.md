# Naskah Presentasi TA — BacaIQRA

Yoga Pratama Fajri · Pelatihan Fullstack Developer 2026 · 3 Desember 2026

- Deck Perkenalan: https://claude.ai/artifact/F1juK1oKqbZ85xtyWA3VZx
- Deck Penjelasan Proyek: https://claude.ai/artifact/JdSqzWRt6dypHazBKX1cRj
- Versi Claude Doc: https://claude.ai/artifact/G56aVtG5pxWRTwKZqvroYQ

## Ringkasan

BacaIQRA adalah web gratis untuk belajar membaca huruf hijaiyah, harakat, dan tanwin. Bacaan diperiksa lewat
mikrofon langsung di browser. Ini proyek Tugas Akhir Pelatihan Fullstack Developer 2026 oleh Yoga Pratama Fajri.

Waktu tampil 5–10 menit, sebagian besar demo langsung. Ada dua deck: **Perkenalan** dibuka sebelum demo,
**Penjelasan Proyek** dibuka setelah demo atau saat ditanya.

| Bagian | Durasi | Yang dibuka |
| --- | --- | --- |
| Perkenalan | ±1 menit | Deck Perkenalan |
| Demo langsung | ±4–5 menit | Web di VPS |
| Penjelasan teknis | ±2–3 menit | Deck Penjelasan Proyek (slide 4–9) |
| Penutup | ±30 detik | Slide terakhir |
| Tanya jawab | sisa waktu | Bagian contoh pertanyaan di bawah |

Kalau waktu hanya 5 menit, lewati slide 7–8 (gamifikasi, keamanan) dan ceritakan saat ditanya.

## Naskah perkenalan (deck Perkenalan)

Tujuan bagian ini: dalam satu menit, penonton tahu siapa kamu, masalah apa yang diangkat, dan apa yang akan
didemokan.

1. **Slide 1 — Judul.** "Assalamu'alaikum. Saya Yoga Pratama Fajri, peserta Pelatihan Fullstack Developer 2026.
   Tugas akhir saya berjudul BacaIQRA."
2. **Slide 2 — Masalah.** "Belajar huruf hijaiyah biasanya butuh guru yang mendengarkan bacaan kita. Kalau belajar
   sendiri lewat video atau aplikasi, tidak ada yang memberi tahu bacaan kita sudah benar atau belum."
3. **Slide 3 — Solusi.** "BacaIQRA adalah web gratis untuk belajar huruf, harakat, dan tanwin bertahap. Caranya tiga
   langkah: dengar contoh, baca lewat mikrofon, dan bacaan langsung diperiksa. Pemeriksaannya berjalan di HP atau
   laptop pengguna sendiri, jadi suara tidak dikirim ke mana pun."
4. **Slide 4 — Demo.** "Langsung saja saya tunjukkan. Webnya bisa dibuka di alamat ini." Lalu pindah ke browser.

## Skenario demo

Demo memakai dua akun yang sudah login di dua tab: akun biasa (progres dari awal) dan akun tester
(`is_tester = true`, semua bagian terbuka). Model suara harus sudah terunduh sebelum tampil.

1. **Landing page** (±20 detik). Tunjukkan judul, tiga langkah Dengar – Baca – Cek langsung, daftar 11 level materi,
   dan catatan bahwa suara diperiksa di perangkat sendiri.
2. **Daftar / masuk** (±30 detik). Buka /daftar: username, email, password, atau tombol Google. Katakan tidak ada email
   konfirmasi supaya anak bisa langsung belajar. Masuk dengan akun biasa (bisa dengan username).
3. **Halaman belajar** (±30 detik). Tunjukkan level dan kartu bagian: bagian yang terbuka, gembok, bintang, dan kartu
   kuning sebagai bagian berikutnya.
4. **Belajar dulu** (±1 menit). Buka bagian pertama (ا ب ت ث ج). Putar contoh audio, lalu baca "Ba" dengan benar dan
   tunjukkan feedback "Benar!". Baca "Ta" untuk huruf ب dan tunjukkan feedback "Kamu membaca Ta, seharusnya Ba"
   beserta penjelasannya.
5. **Ujian** (±1,5 menit). Mulai ujian: soal diacak dan progress bar berjalan. Jawab satu soal benar di percobaan
   pertama: muncul 3 bintang. Salah 3 kali di satu soal: tombol **Lewati dulu** muncul. Lewati, selesaikan sisanya,
   lalu tunjukkan **rangkuman** huruf yang belum benar dengan pilihan Coba lagi, Latihan dulu, dan Kembali ke daftar.
6. **Akun tester** (±30 detik). Pindah tab: semua level terbuka. Buka satu soal tanwin (misal Fathatain) untuk
   menunjukkan materi lanjutan.
7. **Profil** (±30 detik). Tunjukkan nama tampilan (boleh emoji), username, avatar huruf atau foto, XP dan level,
   serta batas ubah sekali per 7 hari.

**Rencana cadangan**

- **Mikrofon tidak terdeteksi atau ruangan bising:** pakai earphone dengan mic, atau putar video rekaman demo yang
  sudah disiapkan.
- **Internet lambat:** model 66 MB sudah tersimpan di cache browser, jadi pengecekan suara tetap jalan. Jangan pakai
  mode Incognito, karena cache-nya hilang.
- **Bacaan benar dinilai salah:** katakan jujur bahwa ambang skor belum disetel dengan rekaman asli, lalu tunjukkan
  tombol Lewati dulu sebagai jalan keluarnya.
- **VPS mati:** jalankan `npm run start` di laptop dan buka http://localhost:3000. Di localhost mikrofon tetap jalan
  tanpa HTTPS.

## Naskah penjelasan proyek (deck Penjelasan Proyek)

Satu atau dua kalimat per slide sudah cukup. Detailnya ada di slide; ucapkan intinya saja.

1. **Judul.** "Setelah demo tadi, saya jelaskan singkat bagaimana BacaIQRA dibuat."
2. **Latar belakang.** "Targetnya pemula, termasuk anak-anak, yang belajar tanpa guru di samping. Webnya gratis dan
   harus jalan di HP biasa."
3. **Fitur utama.** "Ada 9 level aktif dari huruf sampai campuran tanwin, total 252 soal. Tiap bagian punya mode
   Belajar tanpa nilai dan mode Ujian dengan bintang dan XP."
4. **Alur pengguna.** "Bagian berikutnya baru terbuka kalau semua huruf di bagian ini sudah dibaca benar. Kalau macet
   di satu huruf, bisa dilewati dulu, tapi belum dihitung selesai."
5. **Arsitektur.** "Frontend dan backend memakai Next.js 16. Data, login, dan file audio di Supabase. Pengenal suara
   berjalan di browser lewat Web Worker dengan onnxruntime-web."
6. **Cara cek bacaan.** "Rekaman diubah ke 16 kHz, bagian bersuaranya dipotong, lalu masuk model Zipformer dari
   proyek Tilawa. Saya tidak menebak teks bebas. Saya membandingkan rekaman dengan bacaan benar dan daftar bacaan
   salah yang mungkin, lalu memilih yang paling cocok."
7. **Gamifikasi.** "Benar di percobaan pertama dapat 3 bintang, percobaan 2–4 dapat 2, sisanya 1. XP hanya bertambah
   kalau bintang membaik, jadi tidak bisa farming dengan mengulang soal yang sama."
8. **Keamanan dan pengujian.** "Setiap tabel dilindungi Row Level Security: pengguna hanya bisa membaca datanya
   sendiri. Progres dan XP hanya bisa diubah lewat fungsi database, bukan dari browser. Ada 338 tes otomatis di 29
   file, semuanya lulus, termasuk uji SQL migrasi."
9. **Tantangan.** "Tantangan terbesar: model 66 MB, membedakan diam dengan tanwin, dan ambang skor yang belum disetel
   dengan suara asli. Itu langkah berikutnya."
10. **Penutup.** "Terima kasih. Silakan bertanya."

## Checklist sebelum tampil

- [ ] Web di VPS terbuka lewat **HTTPS** (mikrofon di browser hanya jalan di HTTPS atau localhost)
- [ ] Izin mikrofon di browser sudah diberikan untuk domain web
- [ ] Model suara sudah terunduh: buka satu bagian sampai tombol mikrofon aktif
- [ ] Akun biasa dan akun tester sudah login di dua tab; akun tester punya `is_tester = true`
- [ ] Audio contoh berbunyi (cek satu huruf), volume laptop cukup
- [ ] Earphone dengan mic disiapkan untuk ruangan bising
- [ ] Video rekaman demo cadangan tersimpan di laptop
- [ ] Kedua deck dibuka di tab terpisah, atau sudah diunduh sebagai PPTX/PDF
- [ ] Notifikasi laptop dimatikan, zoom browser cukup besar untuk proyektor

## Contoh pertanyaan dan jawaban

Pertanyaan nomor 2 hampir pasti muncul. Jawab jujur, lalu tunjukkan bahwa datanya sudah dikumpulkan untuk
penyetelan.

1. **Kenapa pengecekan suara di browser, bukan di server?**
   Ada tiga alasan. Suara pengguna, termasuk anak-anak, tidak pernah keluar dari perangkat. Tidak perlu server GPU
   yang mahal, jadi web bisa tetap gratis. Setelah model tersimpan di cache, pengecekan tetap jalan walau internet
   lambat.
2. **Seberapa akurat pengecekannya?**
   Belum saya ukur dengan rekaman banyak orang, dan itu keterbatasan yang saya akui. Ambang terima masih nilai awal
   (−3). Setiap percobaan sudah mencatat skor, status, dan transkrip ke tabel `attempts`. Dengan data itu ambangnya
   bisa disetel, dan akurasinya bisa dihitung.
3. **Bagaimana sistem tahu harakatnya salah, misalnya "bi" padahal harusnya "ba"?**
   Setiap soal punya bacaan benar dan daftar bacaan salah yang mungkin: harakat lain, versi dengan atau tanpa tanwin,
   dan huruf yang bentuknya mirip. Model menghitung seberapa cocok rekaman dengan masing-masing, lalu yang paling
   cocok dianggap yang diucapkan. Kalau pemenangnya pun skornya rendah, sistem hanya bilang "belum tepat" tanpa
   menebak.
4. **Kenapa memilih Next.js dan Supabase?**
   Next.js memberi frontend dan backend dalam satu proyek: halaman, server action, dan proxy untuk sesi login.
   Supabase sudah menyediakan Postgres, login (email dan Google), dan penyimpanan file, jadi saya bisa fokus ke fitur.
   Keamanannya ditangani di database lewat Row Level Security.
5. **Bagian fullstack mana saja yang kamu kerjakan?**
   Semua: tampilan React dan Tailwind yang responsif, server action dan route untuk login, skema database dengan 9 file
   migrasi SQL, fungsi dan aturan keamanan database, script pengisi konten, integrasi model suara di Web Worker,
   pengujian, dan deploy ke VPS.
6. **Bagaimana data pengguna diamankan?**
   Semua tabel memakai Row Level Security, jadi pengguna hanya bisa membaca progresnya sendiri. Hak akses tabel
   diberikan seminimal mungkin. Kunci service role hanya ada di server dan tidak pernah dikirim ke browser.
7. **Bisakah pengguna curang menambah XP dari browser?**
   Tidak. Browser tidak punya izin menulis ke tabel progres atau XP. Satu-satunya jalan adalah fungsi database
   `record_item`, yang menyimpan bintang terbaik dan memberi XP hanya dari peningkatan. Fungsi itu juga mengunci baris
   profil, jadi dua tab tidak bisa mendapat XP yang sama dua kali.
8. **Apa yang terjadi kalau pengguna keluar di tengah ujian?**
   Setiap soal yang benar langsung disimpan saat itu juga. Saat kembali, ujian dilanjutkan dari huruf yang belum
   benar.
9. **Bagaimana kalau orang mendaftar dengan email milik orang lain?**
   Karena tidak ada email konfirmasi, hal itu memang bisa terjadi. Saat pemilik asli masuk dengan Google, Supabase
   menggabungkan akunnya, dan trigger database menghapus password, sesi, serta token lama. Jadi orang yang mendaftar
   duluan kehilangan akses, sedangkan progres tetap ada.
10. **Kenapa tidak ada email konfirmasi?**
    Supaya anak-anak bisa langsung belajar tanpa membuka email, dan supaya tidak terkena batas kirim email bawaan
    Supabase. Risiko keamanannya ditutup lewat penggabungan akun Google tadi.
11. **Bagaimana kamu menguji aplikasinya?**
    Ada 338 tes otomatis di 29 file memakai Vitest, dan semuanya lulus. Migrasi SQL diuji di PGlite, yaitu Postgres
    yang berjalan di Node, sehingga aturan database ikut teruji. Fitur yang butuh mikrofon saya uji manual di HP dan
    laptop.
12. **Apakah jalan di HP kelas bawah?**
    Model dikompres ke int8 dan berjalan di Web Worker, jadi tampilan tidak macet saat memeriksa. Model 66 MB hanya
    diunduh sekali, lalu disimpan di cache browser. Rekaman dibatasi 3,5 detik, cukup untuk satu suku kata.
13. **Model suaranya dari mana, dan boleh dipakai?**
    Dari proyek open source Tilawa (`@tilawa/core`), berlisensi NPL-1.2 untuk penggunaan non-komersial. Karena
    BacaIQRA gratis, pemakaiannya sesuai lisensi. Model ini tidak boleh dipakai untuk produk berbayar tanpa izin
    pemiliknya.
14. **Apa kendala terbesar selama pengerjaan?**
    Pertama, model 66 MB melebihi batas file 50 MB Supabase Storage, jadi model diunduh saat build dan disajikan dari
    server aplikasi sendiri. Kedua, awalnya suara bising dinilai sebagai tanwin ("ban"), sehingga cara menghitung skor
    diubah agar diam dan bacaan panjang bersaing adil.
15. **Apa rencana pengembangan berikutnya?**
    Menyetel ambang skor dengan rekaman asli dan mengukur akurasinya. Setelah itu menambah materi Tajwid dan potongan
    kata Al-Qur'an, fitur lupa password, dan fitur motivasi seperti streak.

## Saran dan yang masih kurang

Yang paling penting: siapkan angka akurasi, walau kecil. Tanpa angka itu, pertanyaan "seberapa akurat?" hanya bisa
dijawab "belum diukur".

- [ ] **Uji akurasi kecil.** Minta 3–5 orang membaca satu bagian, sengaja benar dan sengaja salah. Hitung dari tabel
  `attempts` berapa yang dinilai tepat, lalu tampilkan sebagai satu tabel di slide 9.
- [ ] **Isi URL VPS** di slide terakhir kedua deck; sekarang masih tertulis `[URL web]`.
- [ ] **Rekam video demo cadangan** (1–2 menit) kalau mikrofon atau internet bermasalah.
- [ ] **Tambahkan screenshot** halaman belajar, ujian, dan rangkuman ke deck Penjelasan kalau ingin deck bisa dibaca
  tanpa demo.
- [ ] **Perbarui README** bagian "Cara pengecekan bacaan": tertulis skor dibagi jumlah token, padahal sekarang
  peringkat memakai skor seluruh rekaman. Bagian deploy juga masih menyebut Vercel, padahal web jalan di VPS.
- [ ] **Commit `public/bacaiqra.png`**, yang masih belum masuk git.
- [ ] **Rapikan indentasi** `src/app/auth/callback/route.ts` dan hapus baris lama yang dikomentari, kalau penguji
  melihat kode.

Yang sudah kuat dan layak disebut: 196 rekaman audio contoh sudah lengkap (7 jenis × 28 huruf), 338 tes otomatis
lulus, dan semua keputusan desain tercatat di `docs/superpowers/specs/`.
