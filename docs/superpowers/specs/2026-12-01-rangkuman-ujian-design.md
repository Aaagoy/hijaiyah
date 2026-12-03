# Rangkuman ujian — desain singkat

Status: disetujui user (2026-12-03).

## Tujuan
Sekarang, satu soal diulang terus sampai benar. Kalau satu huruf sulit dikenali, user tidak bisa mencoba soal
lain di ujian itu. Nantinya, user bisa melewati soal itu dulu, menyelesaikan putaran, lalu melihat huruf yang
belum benar dan memilih langkah berikutnya.

**Tetap berlaku (keputusan user):** semua soal wajib benar sebelum bagian berikutnya terbuka.
**Bukan tujuan:** mengubah database, aturan buka bagian, kartu di `/belajar`, atau penilaian suara.
**Gagal kalau:** soal yang dilewati dihitung selesai, user tetap terjebak di satu soal, atau hasil yang sudah
tersimpan hilang.

**Batasan:** desain ini tidak membuat huruf lebih mudah dikenali. Huruf yang tidak pernah dinilai benar tetap
menahan bagian berikutnya. Untuk itu, penilaian suaranya perlu disetel dengan rekaman asli.

## Pendekatan (dipilih: 1)
1. **Rangkuman setelah satu putaran.** Dipilih user: ada titik berhenti yang jelas, dan user bisa latihan dulu.
2. **Antrean berputar** (soal yang dilewati pindah ke akhir). Lebih sederhana, tapi bisa terus berulang.
3. **Boleh lanjut walau ada yang belum benar.** Ditolak user.

## Alur

### Lewati dulu
- Tombol muncul setelah **3 percobaan gagal** pada soal yang sama. Di bawahnya ada teks "Huruf ini belum
  dihitung selesai."
- **Usulan:** "Suara tidak terdengar" ikut dihitung untuk memunculkan tombol, tapi tetap **tidak mengurangi
  bintang**. Tanpa ini, user bisa tetap terjebak di huruf yang suaranya pelan. Mikrofon atau pengenal suara
  yang error tidak dihitung.
- Tombol ada di layar rekam dan di layar hasil yang belum benar. Saat merekam atau memeriksa suara, tombol
  tidak bisa ditekan.
- Melewati soal tidak menyimpan apa pun. Hitungan percobaan berlanjut selama ujian itu, jadi melewati soal
  tidak mengembalikan bintang. Di putaran berikutnya, tombol langsung muncul untuk soal tersebut.

### Akhir putaran
- Semua benar → layar "Bagian selesai!" seperti sekarang.
- Masih ada yang belum benar → rangkuman:

```
      Belum selesai: 2 huruf lagi

            ث      ع

  Yang sudah benar tersimpan. Bagian
  berikutnya terbuka setelah semua benar.

  [ Coba lagi ]           utama
  [ Latihan dulu ]
  [ Kembali ke daftar ]
```

- **Coba lagi:** putaran baru yang hanya berisi huruf tersisa.
- **Latihan dulu:** mode Belajar yang hanya berisi huruf tersisa. "Mulai ujian" dari sana memulai ujian baru,
  jadi hitungan percobaan kembali dari awal, sama seperti keluar lewat ✕ sekarang.
- **Kembali ke daftar:** buka `/belajar`. Saat kembali, user melanjutkan dari huruf tersisa.
- "Yang sudah benar tersimpan" hanya muncul setelah semua penyimpanan berhasil. Sebelum itu tampil
  "Menyimpan hasil…". Kalau gagal, tampil pesan error dan tombol **Simpan lagi**.
- Kalau bagian itu sudah pernah selesai, judulnya "2 huruf belum benar" dan teksnya "Bagian ini tetap selesai,
  dan bintang lamamu tidak berkurang." Ujian baru setelah latihan tetap mengulang semua huruf.
- Saat rangkuman muncul, fokus pindah ke judulnya untuk pengguna keyboard dan pembaca layar.

### Dua perbaikan yang ikut dibutuhkan
- **Progres di menu selalu terbaru.** `doneIds` hanya dimuat saat halaman dibuka, jadi setelah ✕ angkanya bisa
  lama dan soal yang sudah benar bisa muncul lagi. `PracticeSession` akan mencatat soal yang berhasil disimpan,
  lalu memakainya untuk tombol menu dan ujian berikutnya. Setelah semua benar, tombolnya jadi "Ulangi ujian".
- **"Simpan lagi" hanya mengirim yang gagal.** Sekarang semua hasil dikirim ulang. XP di akun tetap benar, tapi
  hasil yang sudah tersimpan kembali dengan 0 XP, jadi angka di layar akhir terlalu kecil.

## Perubahan kode
- **`src/lib/practice/session-state.ts`**
  - `misses` mencatat percobaan salah dan suara tidak terdengar per soal. `attempts` tetap dipakai untuk bintang.
  - `SKIP_AFTER_MISSES = 3`.
  - Aksi `skip` hanya berlaku kalau batasnya tercapai dan soalnya belum benar.
  - Aksi `retry` hanya berlaku di rangkuman dan memulai putaran dengan soal tersisa.
  - Fase baru `summary`. `finished` hanya aktif kalau semua soal sudah benar.
- **`src/lib/practice/resume.ts`**: fungsi untuk mencari penyimpanan yang gagal.
- **`src/components/practice/practice-session.tsx`**: tombol, rangkuman, latihan huruf tersisa, dan dua
  perbaikan di atas. Jumlah soal yang sudah selesai dicatat saat ujian dimulai, supaya progress bar tidak
  berubah saat putaran baru dimulai.

## Pengujian
- **Tes otomatis, ditulis lebih dulu:**
  - Tombol belum berlaku sebelum 3 kegagalan. Suara tidak terdengar ikut dihitung, tapi tidak memengaruhi bintang.
  - Soal yang sudah benar tidak bisa dilewati, dan soal yang dilewati tidak mendapat bintang.
  - Soal terakhir benar tapi ada yang dilewati → rangkuman, bukan selesai. Melewati satu-satunya soal tersisa
    juga membuka rangkuman.
  - Putaran baru hanya berisi soal tersisa, dan hitungan percobaan berlanjut. Setelah semua benar, ujian selesai
    dengan bintang dari semua putaran.
  - Hanya penyimpanan yang gagal dikirim ulang, dan total XP tetap benar.
- **Tampilan:** cek tombol dan rangkuman di ukuran HP dan desktop, termasuk fokus keyboard, saat menyimpan, dan
  saat gagal menyimpan.
- **Oleh user, dengan akun dan mikrofon asli:** salah 3 kali → lewati → rangkuman → coba ketiga tombol. Lalu
  keluar lewat ✕ dan pastikan angka di menu benar.

## Diserahkan ke pembuat
Jarak, ukuran huruf, dan warna di rangkuman, dengan gaya aplikasi yang sudah ada.
