# Checklist screenshot dan pengujian black box untuk laporan TA

Kerjakan keduanya sekaligus: saat menjalankan satu skenario black box, ambil juga screenshot yang diminta.
Simpan semua gambar di `docs/laporan/screenshot/` atau `C:\Users\user\Documents\PELATIHAN FSD\laporan-ta\screenshot\`,
dengan nama file seperti di daftar. Format PNG atau JPG. Generator laporan mengambil gambar dari kedua folder itu
(lihat `docs/laporan/sumber/README.md`).

- Ambil di **https://bacaiqra.my.id** (produksi), kecuali yang memang untuk Vercel.
- Untuk tampilan HP, pakai HP asli atau mode perangkat di DevTools (lebar 375 px).
- Sembunyikan data pribadi: email, password, dan isi `.env`. Jangan sampai terlihat di gambar.

## A. Screenshot aplikasi

| File | Halaman / keadaan | Dipakai di |
| --- | --- | --- |
| `01-landing.png` | Halaman awal (atas: judul, tombol "Coba sekarang") | 4.3 |
| `02-landing-materi.png` | Halaman awal bagian daftar 11 level materi | 4.3 |
| `03-daftar.png` | Halaman Daftar (`/daftar`) kosong | 4.3 |
| `04-daftar-email-ditolak.png` | Daftar dengan email domain tidak umum, pesan penolakan terlihat | 4.5 |
| `05-masuk.png` | Halaman Masuk (`/masuk`) | 4.3 |
| `06-coba.png` | `/coba`: dua bagian percobaan, bagian 2 terkunci | 4.3 |
| `07-belajar-beranda.png` | `/belajar` akun biasa: kartu bagian, gembok, kartu kuning | 4.3 |
| `08-menu-bagian.png` | Menu satu bagian: "Belajar dulu" dan "Mulai ujian" | 4.3 |
| `09-memuat-model.png` | Layar "Menyiapkan pengenal suara…" dengan progres (pertama kali, atau setelah hapus cache) | 4.3 |
| `10-belajar-kartu.png` | Mode Belajar: huruf besar, penjelasan, tombol dengar, tombol mikrofon | 4.3 |
| `11-merekam.png` | Tombol mikrofon merah saat merekam ("Membaca… tekan untuk selesai") | 4.3 |
| `12-hasil-benar.png` | Umpan balik "Benar!" | 4.3 |
| `13-hasil-salah.png` | Umpan balik "Belum tepat", sebaiknya yang menyebut "Kamu membaca …, seharusnya …" | 4.3 |
| `14-tidak-terdengar.png` | Umpan balik "Suara tidak terdengar" | 4.3 |
| `15-ujian.png` | Mode Ujian dengan progress bar | 4.3 |
| `16-ujian-bintang.png` | Jawaban benar di ujian dengan bintang | 4.3 |
| `17-lewati-dulu.png` | Tombol "Lewati dulu" setelah 3 kali gagal | 4.3 |
| `18-rangkuman.png` | Rangkuman akhir putaran ("Belum selesai: … huruf lagi") | 4.3 |
| `19-bagian-selesai.png` | "Bagian selesai!" dengan bintang dan +XP | 4.3 |
| `20-profil.png` | Profil: avatar, nama tampilan, statistik | 4.3 |
| `21-profil-edit.png` | Form nama tampilan / username / avatar | 4.3 |
| `22-profil-password.png` | Form buat atau ganti password | 4.3 |
| `23-tester.png` | Akun tester: semua level terbuka | 4.3 |
| `24-hp-belajar.png` | Tampilan HP halaman `/belajar` | 4.3 |
| `25-hp-latihan.png` | Tampilan HP layar latihan | 4.3 |
| `26-impor-tamu.png` | Pemberitahuan "Hasil latihanmu tadi sudah disimpan ke akun ini" setelah daftar dari mode coba | 4.3 |

## B. Screenshot deploy dan database (tanpa kunci rahasia)

| File | Isi | Dipakai di |
| --- | --- | --- |
| `30-vercel-deploy.png` | Dashboard Vercel: deploy project berhasil | 4.4 |
| `31-vps-pm2.png` | Terminal VPS: `pm2 status` atau `pm2 list` | 4.4 |
| `32-vps-nginx.png` | Isi konfigurasi site Nginx untuk bacaiqra.my.id | 4.4 |
| `33-vps-ssl.png` | Gembok HTTPS di browser, atau output Certbot | 4.4 |
| `34-supabase-tabel.png` | Supabase Table Editor: daftar tabel | 4.2 |
| `35-supabase-auth.png` | Supabase Auth: provider Email dan Google aktif (sembunyikan Client Secret) | 4.4 |
| `36-tes-otomatis.png` | Terminal: hasil `npm test` (37 file, 426 tes lulus) | 4.5 |

## C. Pengujian black box

Jalankan tiap skenario, lalu isi kolom **Hasil aktual** dengan apa yang benar-benar terjadi dan **Status** dengan
Berhasil/Gagal. Kalau hasilnya berbeda dari yang diharapkan, tulis apa adanya. Laporan hanya memuat hasil yang kamu isi.

| No | Skenario | Langkah | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | Membuka halaman awal | Buka bacaiqra.my.id | Halaman awal dan 11 level materi tampil | | |
| 2 | Coba tanpa akun | Klik "Coba sekarang, tanpa daftar" | `/coba` menampilkan 2 bagian; bagian 2 terkunci | | |
| 3 | Daftar dengan domain email tidak umum | Isi email `nama@contoh.xyz` | Pendaftaran ditolak dengan pesan penyedia email umum | | |
| 4 | Daftar dengan username terlalu pendek | Isi username 2 huruf | Pesan "Username minimal 3 karakter." | | |
| 5 | Daftar dengan data valid | Isi username, email Gmail, password ≥ 8 karakter | Langsung masuk ke `/belajar` | | |
| 6 | Masuk dengan username | Isi username dan password yang benar | Masuk ke `/belajar` | | |
| 7 | Masuk dengan huruf besar/kecil berbeda | Isi username dengan kapitalisasi lain | Ditolak dengan pesan username/password salah | | |
| 8 | Masuk dengan password salah | Isi password salah | Pesan email/username atau password salah | | |
| 9 | Masuk dengan Google | Klik "Lanjutkan dengan Google" | Masuk ke `/belajar` | | |
| 10 | Akses halaman belajar tanpa login | Keluar, lalu buka `/belajar` | Diarahkan ke `/masuk` | | |
| 11 | Membuka bagian terkunci | Klik kartu bergembok | Kartu tidak bisa dibuka | | |
| 12 | Memutar contoh bacaan | Klik "Dengar contoh" | Audio contoh berbunyi | | |
| 13 | Izin mikrofon ditolak | Tolak izin mikrofon lalu tekan tombol mikrofon | Pesan "Izin mikrofon ditolak…" | | |
| 14 | Bacaan benar | Baca sesuai contoh | Umpan balik "Benar!" | | |
| 15 | Harakat salah | Baca "bi" untuk بَ | Umpan balik "Belum tepat" | | |
| 16 | Tidak bersuara | Tekan mikrofon dan diam | Umpan balik "Suara tidak terdengar" | | |
| 17 | Benar di percobaan pertama ujian | Jawab benar sekali | 3 bintang | | |
| 18 | Gagal 3 kali di satu soal | Salah 3 kali | Tombol "Lewati dulu" muncul | | |
| 19 | Akhir putaran dengan soal tersisa | Lewati satu soal, selesaikan sisanya | Rangkuman huruf yang belum benar | | |
| 20 | Semua soal benar | Selesaikan semua soal | "Bagian selesai!", XP bertambah, bagian berikutnya terbuka | | |
| 21 | Melanjutkan ujian | Keluar di tengah ujian, buka lagi bagian itu | Tombol "Lanjutkan ujian (x/y)" | | |
| 22 | Ganti nama tampilan | Ganti nama di Profil | Nama baru tampil di header | | |
| 23 | Ganti nama tampilan lagi sebelum 7 hari | Ganti lagi | Ditolak dengan tanggal boleh ganti (WIB) | | |
| 24 | Ganti avatar | Pilih huruf, lalu unggah foto | Avatar berubah | | |
| 25 | Ganti password dengan password lama salah | Isi password lama yang salah | Pesan "Password lama salah." | | |
| 26 | Hasil tamu pindah ke akun | Selesaikan ujian di `/coba`, lalu daftar | Pemberitahuan hasil disimpan ke akun, progres muncul | | |
| 27 | Tampilan di HP | Buka di HP | Tampilan menyesuaikan layar, tidak terpotong | | |

Catat juga perangkat yang dipakai saat menguji (merek HP, browser dan versinya, laptop).
