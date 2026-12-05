# Peringatan email tidak umum dan ganti email: desain singkat

Status: disetujui user (2026-12-06); user minta langsung dikerjakan, di-commit dan di-push.

## Tujuan
Akun yang dibuat sebelum 0011 bisa memakai domain asal-asalan (mis. `tesakun@jhfgjhas.hjad`). Setelah masuk, pemiliknya
diberi peringatan dan bisa mengganti email ke penyedia umum.

- **Yang dapat peringatan:** akun yang emailnya di luar daftar penyedia umum (`src/lib/auth/email-domains.ts`) dan tidak
  tersambung dengan Google. Akun Google, termasuk email sekolah lewat Google, tidak dapat peringatan.
- **Lupa password ditunda** (keputusan user). Cara "email benar langsung ganti password" tidak dipakai, karena siapa pun
  yang tahu email orang lain bisa mengambil alih akunnya.

**Bukan tujuan:** lupa password, mengirim email, mengubah aturan daftar.
**Gagal kalau:** akun dengan domain asal-asalan tidak bisa pindah ke email umum, akun Google ikut kena peringatan, orang
yang memakai perangkat yang lupa di-logout bisa mengganti email tanpa password, atau email bisa diganti ke domain palsu
lewat API Supabase langsung.

## Pendekatan
Satu cara yang masuk akal: peringatan di halaman setelah masuk dan form di Profil yang memakai `updateUser({ email })`.
Konfirmasi email mati, jadi Supabase langsung mengganti email tanpa mengirim apa pun. Halaman terpisah khusus ganti email
tidak perlu, karena Profil sudah menjadi tempat mengubah data akun (nama, username, password).

## Rincian (keputusan saya)
- **Peringatan:** kotak kuning di atas `/belajar` (halaman pertama setelah masuk). Isinya: "Email akunmu (…) bukan dari
  penyedia email umum. Ganti ke email aktif dari Gmail, Yahoo, Outlook, atau iCloud." dan tombol "Ganti email" ke Profil.
  Tidak ada tombol tutup: peringatan hilang setelah email diganti.
- **Form ganti email di Profil:** untuk semua akun email yang tidak tersambung Google, bukan hanya yang domainnya salah,
  karena bisa juga dipakai memperbaiki salah ketik. Isinya email baru dan password saat ini. Password diperiksa seperti
  form ganti password.
- **Email baru harus** dari daftar penyedia umum, berbeda dari email sekarang, dan belum dipakai akun lain ("Email ini
  sudah dipakai akun lain.").
- **Setelah berhasil:** sesi diperbarui supaya peringatan langsung hilang. Masuk dengan username tetap jalan, karena
  username dicari ke email yang baru.
- **Database (migrasi 0012):** mengganti email ke domain di luar daftar juga ditolak di database (trigger `before update of
  email` pada `auth.users`), kecuali akun Google. Email lama yang tidak berubah tetap dibiarkan.
- **Urutan rilis:** deploy website dulu, lalu jalankan 0012.
