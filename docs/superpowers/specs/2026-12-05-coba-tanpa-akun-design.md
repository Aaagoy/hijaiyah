# Coba tanpa akun: desain singkat

Status: disetujui user (2026-12-05); user minta langsung dikerjakan.

## Tujuan
Saat presentasi TA ada masukan: kebanyakan orang malas membuat akun hanya untuk mencoba. Siapa saja harus bisa mencoba
BacaIQRA dulu dari halaman awal, tanpa login.

- **Yang dibuka:** 2 bagian pertama Huruf Hijaiyah (`huruf-1`, `huruf-2`), masing-masing Belajar dan Ujian.
  Materi lain harus daftar atau masuk.
- **Penyimpanan (keputusan user):** hasil tamu ikut terhapus saat browser ditutup, jadi disimpan di `sessionStorage`.
- **Pindah ke akun:** saat daftar, hasil tamu otomatis masuk ke akun baru. Saat masuk ke akun lama hasilnya juga
  dipindah (usulan saya): datanya cuma hidup selama browser terbuka, jadi yang masuk hampir pasti orang yang sama.
- **Navbar (permintaan user):** halaman belajar dan ujian untuk user login tetap menampilkan navbar.
- **Model suara (permintaan user):** model ±66 MB tidak diunduh di halaman awal, hanya saat membuka latihan. Teks
  "±66 MB" di layar pemuatan dihapus; user hanya melihat progres sampai 100%.

**Bukan tujuan:** mengubah aturan bintang/XP, aturan buka bagian, atau penilaian suara.
**Gagal kalau:** tamu bisa membuka materi selain 2 bagian itu, hasil tamu hilang saat daftar atau masuk, atau hasil
tamu dari tab lain/browser yang sudah ditutup ikut masuk ke akun.

## Pendekatan (dipilih user: 1)
1. **Buka 2 bagian percobaan di database untuk tamu.** Migrasi 0010 menambah `sublevels.trial` dan izin baca `anon`
   hanya untuk bagian itu dan soalnya. Hasil dipindah lewat `record_item` yang sudah ada. Dipilih.
2. **Materi tamu dari kode, tanpa migrasi.** Ada dua sumber materi yang bisa berbeda, alamat audio harus ditebak.
3. **Akun anonim Supabase.** Daftar lewat Google butuh *Allow manual linking* (wajib mati), dan akun sementara
   tertinggal di database. Dicoret.

## Rincian
- Halaman `/coba` (daftar bagian percobaan + ajakan daftar) dan `/coba/[sublevel]` (komponen latihan yang sama,
  mode `guest`). Navbar tamu: logo, "Masuk", "Daftar". Halaman awal: tombol utama "Coba sekarang, tanpa daftar".
- **Keputusan saya:** bagian kedua terbuka setelah ujian bagian pertama selesai, sama seperti akun (aturan "semua soal
  wajib benar sebelum bagian berikutnya terbuka"). Dengan begitu, setelah dipindah ke akun tidak pernah ada bagian
  selesai di belakang bagian terkunci.
- Percobaan tamu tidak dicatat di `attempts` (tabel itu butuh akun).
- Pemindahan berjalan di `/belajar` setelah daftar/masuk: hanya soal percobaan yang diterima server, tiap soal lewat
  `record_item`, lalu data di browser dihapus. Kalau gagal, data tetap di tab dan dicoba lagi saat `/belajar` dibuka.
- User login yang membuka `/coba/...` diarahkan ke halaman yang sama di `/belajar/...`.
- Sebelum 0010 dijalankan, `/coba` menampilkan "Mode coba belum tersedia" dan ajakan daftar.
