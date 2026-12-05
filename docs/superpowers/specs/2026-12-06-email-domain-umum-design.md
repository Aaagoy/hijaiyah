# Daftar hanya dengan email dari penyedia umum: desain singkat

Status: disetujui user (2026-12-06); user minta langsung dikerjakan, di-commit dan di-push.

## Tujuan
Mencegah akun asal-asalan dengan domain palsu (mis. `tesakun@jhfgjhas.hjad`). Saat ini form daftar hanya mengecek
format email, konfirmasi email mati, dan email tidak pernah dipakai untuk mengirim apa pun.

- **Yang diterima saat daftar lewat email:** hanya domain dari daftar penyedia umum.
- **Login Google tidak dibatasi:** Google sudah memverifikasi emailnya. Email sekolah atau kantor yang memakai Google
  tetap bisa daftar lewat tombol Google.
- **Akun yang sudah ada tidak terpengaruh.** Aturan hanya berlaku saat akun dibuat.

**Bukan tujuan:** membuktikan kotak suratnya benar-benar ada (`asal123@gmail.com` tetap lolos), atau konfirmasi email.
**Gagal kalau:** domain palsu masih bisa mendaftar, termasuk lewat API Supabase langsung, atau login Google ikut tertolak.

## Pendekatan (dipilih user: A)
- **A. Daftar domain umum, dicek di website dan di database.** Dipilih.
- **B. Cek DNS (server email domain) di server website.** Menerima semua domain asli, tapi tidak bisa dipasang di
  database sehingga bisa dilewati, butuh koneksi internet saat daftar, dan domain email sekali pakai tetap lolos.
- Dicoret: konfirmasi email (lebih dari yang dibutuhkan, perlu layanan pengirim email) dan daftar domain terlarang
  (domain palsu tak terbatas).

## Rincian
- **Daftar domain (keputusan saya):**
  - Google: `gmail.com`, `googlemail.com`
  - Yahoo: `yahoo.com`, `yahoo.co.id`, `ymail.com`, `rocketmail.com`
  - Microsoft: `outlook.com`, `outlook.co.id`, `hotmail.com`, `live.com`, `msn.com`
  - Apple: `icloud.com`, `me.com`, `mac.com`
  - Lainnya: `aol.com`, `proton.me`, `protonmail.com`, `zoho.com`, `gmx.com`, `mail.com`, `yandex.com`
- **Cocok persis**, tanpa membedakan huruf besar dan kecil: `Gmail.COM` diterima, `mail.gmail.com`,
  `gmail.com.co` dan `fakegmail.com` ditolak.
- **Website:** `validateSignup` menolak domain lain dengan pesan "Pakai email dari penyedia umum seperti Gmail,
  Yahoo, Outlook, atau iCloud. Kalau email sekolah atau kantormu memakai Google, daftar lewat tombol Google." Di bawah
  kolom email ada petunjuk singkat penyedia yang diterima.
- **Database (migrasi 0011):** trigger `before insert` pada `auth.users`, sama polanya dengan 0007. Akun dengan email
  dan provider `email` (atau provider kosong) yang domainnya tidak ada di daftar ditolak. Provider lain (Google) dan
  akun tanpa email dilewati.
- **Daftar di TS dan SQL harus sama.** Tes migrasi memastikan setiap domain di daftar TS diterima SQL.
- **Urutan rilis:** deploy website dulu, lalu jalankan 0011. Website versi lama dengan 0011 tetap jalan dan domain
  palsu tetap ditolak, tapi dengan pesan yang keliru ("Username sudah dipakai").
