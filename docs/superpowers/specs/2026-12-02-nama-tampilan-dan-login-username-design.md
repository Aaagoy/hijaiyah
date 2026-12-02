# Nama tampilan, masuk dengan username, dan batas ganti 7 hari — desain

## Kenapa
Banyak anak punya nama yang sama, misalnya beberapa anak bernama "Ahmad". User ingin mereka semua tetap bisa memakai
nama itu. Nama juga boleh diberi huruf kapital, simbol, atau emoji dari keyboard perangkat mereka, "biar semakin
menarik". Selain itu, user ingin:
- anak bisa masuk dengan username, di kolom yang sama dengan email;
- username dan foto upload tidak bisa diganti lebih dari sekali seminggu;
- seperti di MLBB, anak tetap bisa pindah kapan saja antara avatar huruf yang disediakan aplikasi dan foto yang
  pernah ia upload.

Kalau setiap akun hanya punya satu nama, keinginan ini saling bentrok. Nama yang boleh sama tidak bisa dipakai untuk
masuk, karena aplikasi tidak tahu akun mana yang dimaksud. Karena itu setiap akun punya dua nama.

## Tujuan
- **Nama tampilan:** bebas, dan boleh sama dengan nama anak lain. Boleh memakai huruf kapital, simbol, dan emoji.
  Nama inilah yang terlihat di aplikasi.
- **Username:** unik dan dipakai untuk masuk. **Huruf besar dan kecil dibedakan**: "Ahmad", "ahmad", dan "AHMAD"
  adalah tiga username yang berbeda, dan saat masuk username harus diketik persis.
- **Halaman Masuk** menerima email atau username di satu kolom.
- **Batas ganti 7 hari** berlaku untuk nama tampilan, username, dan upload foto baru. Ketiganya dihitung
  sendiri-sendiri. Memilih avatar huruf hijaiyah, atau kembali ke foto yang pernah diupload, bisa kapan saja.

**Bukan tujuan:**
- Menyaring kata atau emoji yang kasar. Saat ini nama hanya terlihat oleh pemiliknya sendiri.
- Leaderboard, atau menampilkan nama ke orang lain.
- Masuk dengan nama tampilan.
- Mengganti email atau mereset password.
- Memakai nama atau foto dari akun Google.
- Menutup upload langsung ke storage lewat API. Upload seperti itu sudah bisa dilakukan sejak 0004, dan desain ini
  tidak mengubahnya.
- Menyimpan lebih dari satu foto upload. Yang disimpan hanya foto terakhir.
- Tombol untuk menghapus foto upload tanpa menggantinya. Foto itu tidak ditampilkan ke orang lain, dan anak bisa
  langsung pindah ke huruf.

**Dianggap gagal kalau:**
- email pemilik sebuah username sampai ke browser, baik lewat respons, pesan error, maupun isi form;
- kunci service role ikut masuk ke kode browser, atau disimpan dengan awalan `NEXT_PUBLIC_`;
- anak tidak bisa mengganti nama untuk pertama kalinya karena terkena batas 7 hari;
- nama tampilan bisa kosong, tidak terlihat, atau merusak tata letak (misalnya teks yang arahnya terbalik, atau
  ratusan tanda diakritik yang bertumpuk);
- aplikasi rusak selama migrasi 0009 belum dijalankan, misalnya user terus terlempar ke /masuk.

## Pendekatan (dipilih: 1)
1. **Dua nama: nama tampilan yang bebas, ditambah username unik untuk masuk.** Ini pilihan user. Hanya cara ini yang
   memenuhi semua keinginan di atas. Polanya sama seperti di Roblox dan Discord.
2. **Satu nama bebas yang boleh sama, dan masuk tetap memakai email.** Ditolak, karena user ingin bisa masuk dengan
   username.
3. **Satu username unik yang boleh berisi emoji, dan dipakai untuk masuk.** Ditolak karena dua hal:
   - user ingin nama boleh sama persis;
   - emoji sulit diketik saat masuk. Misalnya ❤ dan ❤️ terlihat sama, padahal kodenya berbeda.

Cara mencari email dari username saat anak masuk:
- **Dipilih:** fungsi SQL yang hanya bisa dijalankan oleh service role, dan dipanggil dari server Next.js. Dengan cara
  ini, email tidak pernah keluar dari server.
- Ditolak: fungsi yang bisa dipanggil pengunjung, karena siapa pun bisa mengambil email seorang anak dari
  username-nya.
- Ditolak: memeriksa password langsung di SQL. Cara ini melewati batas percobaan login dari Supabase Auth, sehingga
  password bisa ditebak tanpa batas.

Cara menyimpan foto upload (permintaan user, seperti di MLBB):
- **Dipilih:** simpan satu foto upload terakhir di kolom tersendiri, terpisah dari avatar yang sedang dipakai.
- Ditolak: menghapus foto saat anak pindah ke huruf, seperti cara sekarang. Kalau begitu, anak harus upload ulang dan
  menunggu 7 hari untuk kembali ke fotonya.

## Keputusan

### Nama tampilan
- **Kolom baru** `profiles.display_name text not null`, yang awalnya berisi salinan username:
  - Akun lama mendapat salinan ini saat migrasi.
  - Akun baru, baik lewat email maupun Google, mendapatkannya otomatis saat profil dibuat. Usulan gw: pakai trigger
    `before insert` di `profiles`, supaya `handle_new_user()` dari 0007 tidak perlu ditulis ulang.
- **Aturan.** Aplikasi dan database memakai aturan yang sama, kecuali yang ditandai "aplikasi" atau "database":
  - Spasi di awal dan akhir dibuang, dan spasi yang berturut-turut dijadikan satu. `update_display_name` juga
    menormalisasi dengan cara yang sama.
  - Panjangnya 1–20 karakter yang terlihat (aplikasi). Satu emoji dihitung satu karakter, dan spasi ikut dihitung.
    Aplikasi menghitungnya dengan `Intl.Segmenter` di server.
  - Panjang totalnya maksimal 64 code point. Batas ini terutama menjaga database, dan juga mencegah tanda diakritik
    bertumpuk. Aplikasi ikut memeriksanya, supaya anak mendapat pesan yang jelas.
  - Nama harus berisi minimal satu huruf, angka, simbol/emoji, atau tanda baca (aplikasi).
  - Database menolak nama yang isinya hanya spasi, ZWJ, variation selector (U+FE00–FE0F), atau karakter tag
    (U+E0020–E007F). Aturan ini mencegah nama tak terlihat yang dikirim langsung lewat API (database).
  - **Karakter yang ditolak:**
    - karakter kontrol dan baris baru: U+0000–001F, U+007F–009F;
    - soft hyphen U+00AD, serta U+034F dan U+061C;
    - Hangul filler: U+115F, U+1160, U+3164, U+FFA0;
    - U+17B4–17B5 dan U+180B–180F;
    - zero-width space dan zero-width non-joiner: U+200B–200C;
    - tanda arah teks: U+200E–200F dan U+2028–202E;
    - U+2060–206F;
    - huruf braille kosong U+2800;
    - BOM U+FEFF;
    - U+FFF9–FFFB.
  - **Tetap boleh:** ZWJ U+200D dan variation selector U+FE0E/FE0F, karena emoji gabungan (👨‍👩‍👧, ❤️) memerlukannya.
  - Nama tampilan tidak perlu unik.
- **Cara mengganti:** fungsi baru `update_display_name(p_display_name)` (security definer). Kode errornya
  `display_name_invalid` dan `display_name_cooldown`.
- **Tempat tampil:** header, sapaan di /belajar, dan judul di /profil. Huruf avatar default tetap dihitung dari
  username, seperti sekarang.

### Username
- **Aturan:** huruf A–Z dan a–z, angka, `_`, dan satu spasi di antara kata. Panjangnya 3–20 karakter.
- **Huruf besar dan kecil dibedakan**, baik untuk keunikan maupun saat masuk. Normalisasi hanya membuang spasi di
  awal dan akhir, lalu merapatkan spasi yang berturut-turut. Huruf tidak lagi diubah menjadi huruf kecil, baik di
  `normalizeUsername` (aplikasi) maupun `normalize_username` (SQL).
- **Bagian yang diperbarui:** constraint `profiles_username_check`, `username_available`, dan `update_username`.
  Constraint unik bawaan 0001 tetap dipakai, karena perbandingannya sudah membedakan huruf besar dan kecil.
- **Akun lama:** semua username lama berhuruf kecil, dan tetap sah. Username otomatis untuk akun Google juga tetap
  berhuruf kecil.
- **Kolom input:** kolom username di halaman Daftar, Profil, dan Masuk memakai `autoCapitalize="none"`. Dengan begitu,
  keyboard HP tidak mengubah huruf pertama menjadi kapital tanpa disadari.
- **Petunjuk:** petunjuk username di halaman Daftar dan Profil menyebutkan bahwa huruf kapital boleh dipakai, dan
  huruf besar dan kecil dibedakan saat masuk.
- **Yang tetap sama:**
  - Username yang ditinggalkan langsung bisa dipakai orang lain.
  - Huruf avatar default dikunci dulu sebelum username diganti.

### Masuk dengan email atau username
- **Kolom input** di /masuk diberi label "Email atau username", dengan `type="text"`, `autoComplete="username"`,
  `autoCapitalize="none"`, dan tanpa koreksi otomatis.
- **Cara membedakan:**
  - Kalau isinya mengandung `@`, anak masuk dengan email seperti sekarang.
  - Kalau tidak, isinya dianggap username dan dinormalisasi dulu.
    - Kalau formatnya tidak sah, pesan salah masuk langsung ditampilkan tanpa mencari ke database.
    - Kalau sah, server mencari email-nya, lalu memanggil `signInWithPassword` dengan email itu.
- **Fungsi SQL** `login_email(p_username text) returns text` (security definer):
  - mengembalikan email akun yang username-nya sama persis setelah dinormalisasi, atau null kalau tidak ada;
  - EXECUTE hanya diberikan ke `service_role`, dan dicabut dari `public`, `anon`, dan `authenticated`.
- **Pemanggil:** hanya modul server baru, misalnya `src/lib/supabase/admin.ts` dengan `import "server-only"`.
  Modul ini membaca `SUPABASE_SERVICE_ROLE_KEY`, dan hanya menyediakan pencarian ini.
- **Email tetap tersembunyi:** email tidak pernah dimasukkan ke state yang dikembalikan action. Form tetap
  menampilkan apa yang diketik anak.
- **Pesan salah masuk:**
  - Username yang tidak ada dan password yang salah menghasilkan pesan yang sama.
  - Kalau yang diketik username, pesannya mengingatkan bahwa huruf besar dan kecil harus sama persis.
  - Petunjuk untuk memakai tombol Google tetap ada.
  - Waktu respons tidak perlu disamakan. Ada atau tidaknya sebuah username memang sudah bisa dicek lewat
    `username_available`.
- **Kalau pencarian belum siap:** misalnya `SUPABASE_SERVICE_ROLE_KEY` tidak ada, atau `login_email` belum dibuat.
  Masalahnya dicatat di log server, lalu tampil pesan "Masuk dengan username belum bisa dipakai. Masuk dengan email
  dulu." Masuk dengan email tetap berjalan.
- **Akun tanpa password**, misalnya yang dibuat lewat Google, tidak bisa masuk dengan username sampai pemiliknya
  membuat password di Profil. Pesan salah masuk yang sekarang sudah menyebutkan hal ini.

### Batas ganti 7 hari
- **Kolom baru:** `username_changed_at`, `display_name_changed_at`, dan `photo_uploaded_at` (`timestamptz`, awalnya
  null).
- **Aturan:** perubahan ditolak kalau perubahan sebelumnya terjadi kurang dari 7 × 24 jam yang lalu, menurut waktu
  database.
  - Nilai awal tidak dihitung, baik dari pendaftaran, dari Google, maupun salinan saat migrasi. Jadi perubahan pertama
    selalu bisa dilakukan.
  - Percobaan yang gagal tidak dihitung.
  - Menyimpan nilai yang sama tidak dihitung dan tidak mengubah apa pun. Untuk username, mengganti "Ahmad" menjadi
    "ahmad" dihitung sebagai perubahan.
  - Akun dengan `is_tester = true` bebas dari batas ini, tetapi waktu perubahannya tetap dicatat.
- **Foto:** yang dibatasi hanya upload foto baru. Lihat bagian "Foto profil" di bawah.
- **Penjaga di database:**
  - `update_username` menolak dengan `username_cooldown`;
  - `update_display_name` menolak dengan `display_name_cooldown`;
  - `set_photo` menolak dengan `photo_cooldown`.
  - Pemeriksaan dan penyimpanan dilakukan dalam satu langkah dengan mengunci baris profil (`for update`). Dengan
    begitu, dua tab yang menyimpan bersamaan tidak bisa sama-sama lolos.
- **Di /profil:**
  - Isian atau tombol yang sedang dibatasi dinonaktifkan, dengan keterangan seperti "Bisa diganti lagi: Rabu,
    9 Desember 2026 pukul 14.30 WIB" (zona Asia/Jakarta).
  - Kalau database tetap menolak karena batas ini (misalnya dari tab lain), pesan yang tampil ke anak juga menyebutkan
    waktu tersebut.
### Foto profil (seperti di MLBB)
- **Pilihan avatar:** 28 huruf hijaiyah yang disediakan aplikasi, ditambah satu foto yang pernah diupload anak.
- **Foto upload disimpan.** Kolom baru `profiles.photo` berisi path foto upload terakhir di bucket `avatars`. Foto ini
  tetap tersimpan walaupun anak pindah ke huruf. Anak bisa kembali memakainya kapan saja, tanpa upload ulang dan
  tanpa menunggu.
- **Upload foto baru dibatasi 7 hari** sejak upload terakhir (`photo_uploaded_at`). Foto baru menggantikan foto lama.
  File lama dihapus setelah yang baru tersimpan, jadi setiap anak tetap hanya punya satu file.
- **`set_avatar`:**
  - `huruf:<kunci>` boleh dipilih kapan saja;
  - `foto:<path>` hanya boleh kalau path-nya sama dengan foto tersimpan, dan juga boleh kapan saja;
  - nilai lain ditolak dengan `avatar_invalid`.
- **Fungsi baru `set_photo(p_path)`** (security definer), dipanggil setelah file baru selesai diupload:
  - memeriksa bahwa path berada di folder milik anak sendiri (formatnya sama seperti sekarang);
  - menolak dengan `photo_cooldown` kalau upload sebelumnya terjadi kurang dari 7 hari yang lalu;
  - menyimpan `photo` dan `photo_uploaded_at`, lalu memakai foto itu sebagai avatar;
  - mengembalikan path foto lama, supaya aplikasi bisa menghapus file-nya.

  Kalau `set_photo` menolak, file yang baru diupload dihapus lagi.
- **Akun lama yang sedang memakai foto:** foto itu menjadi foto tersimpan, dan batas uploadnya belum berjalan.
- **Panel ganti foto:**
  - Foto tersimpan tampil sebagai pilihan pertama, sebelum 28 huruf.
  - Selama batas berjalan, tombol "Upload foto" dinonaktifkan dengan keterangan kapan bisa upload lagi. Foto tersimpan
    dan huruf tetap bisa dipilih.

### Migrasi, kompatibilitas, dan README
- **Migrasi:** `supabase/migrations/0009_names_and_cooldowns.sql`, dijalankan user di SQL Editor setelah 0008.
- **Sebelum 0009 dijalankan,** aplikasi tetap bisa dipakai seperti sekarang:
  - nama tampilan sama dengan username;
  - info batas ganti tidak ditampilkan;
  - masuk dengan username menampilkan pesan "belum bisa dipakai";
  - user tidak boleh terlempar berulang kali ke /masuk.
- **README:**
  - Tambahkan 0009 ke daftar migrasi.
  - Ganti baris yang menyebut service role key tidak perlu di Vercel. Sekarang `SUPABASE_SERVICE_ROLE_KEY` perlu
    diisi di Environment Variables Vercel, tanpa awalan `NEXT_PUBLIC_`. Sertakan alasannya.

## Yang harus dibuktikan tes
- **SQL (PGlite):**
  - "Ahmad" dan "ahmad" bisa menjadi dua akun yang berbeda.
  - Mendaftar dengan "Ahmad Yusuf" menyimpan huruf kapitalnya.
  - `username_available` membedakan huruf besar dan kecil.
  - Nama tampilan:
    - emoji dan emoji gabungan diterima;
    - karakter terlarang ditolak;
    - nama kosong atau yang hanya berisi spasi ditolak;
    - nama yang lebih dari 64 code point ditolak.
  - Nama tampilan awal sama dengan username, baik untuk pendaftaran lewat email, akun Google, maupun akun lama.
  - Untuk ketiga batas ganti (nama tampilan, username, upload foto):
    - perubahan pertama boleh;
    - perubahan kedua dalam 7 hari ditolak;
    - setelah 7 hari, perubahan boleh lagi;
    - menyimpan nilai yang sama tidak dihitung;
    - akun tester bebas dari batas.
  - Foto:
    - huruf hijaiyah selalu boleh dipilih, termasuk selama batas upload berjalan;
    - pindah ke huruf lalu kembali ke foto tersimpan boleh kapan saja, dan tidak mengubah `photo_uploaded_at`;
    - `foto:` dengan path selain foto tersimpan ditolak, termasuk saat belum ada foto tersimpan;
    - `set_photo` mengembalikan path foto lama, dan menolak path di folder anak lain;
    - akun lama yang sedang memakai foto mendapat foto itu sebagai foto tersimpan.
  - `login_email`:
    - mengembalikan email untuk username yang sama persis;
    - mengembalikan null untuk variasi huruf besar/kecil yang tidak terdaftar;
    - tidak bisa dijalankan oleh `anon` maupun `authenticated`.
- **Aplikasi:**
  - `normalizeUsername` mempertahankan huruf kapital.
  - Validasi nama tampilan: hitungan emoji, karakter terlarang, dan batas 64 code point.
  - Form Masuk bisa membedakan email dan username.
  - Pesan salah masuk untuk username sudah benar.
- **Tes lama yang perlu diubah:**
  - tes yang mengharapkan username menjadi huruf kecil: 0001, 0004, 0005, dan `validation.test.ts`;
  - tes yang mengganti username beberapa kali berturut-turut, karena sekarang terkena batas 7 hari. Di tes tersebut,
    setel ulang `username_changed_at`, atau pakai user lain;
  - tes 0004 yang memasang `foto:` langsung lewat `set_avatar`, karena sekarang foto harus didaftarkan dulu lewat
    `set_photo`.

## Diserahkan ke pembuat
- Teks petunjuk dan pesan, selama memenuhi poin-poin di atas.
- Tata letak bagian Edit profil.
- Cara waktu "bisa diganti lagi" sampai ke pesan error.
- Bentuk regex.
- Apakah `is_tester` ikut dimuat bersama profil.

**Catatan untuk pembuat:**
- Jangan pasang `maxLength={20}` di isian nama tampilan, karena browser menghitung satu emoji sebagai 2 atau lebih.
- Cukup pakai `Intl.Segmenter` di server action, karena Firefox versi lama belum mendukungnya.
- Baca panduan Next.js di `node_modules/next/dist/docs/` sebelum menulis kode (lihat AGENTS.md).
