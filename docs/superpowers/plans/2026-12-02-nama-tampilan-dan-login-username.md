# Nama Tampilan, Masuk dengan Username, dan Batas Ganti 7 Hari — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Setiap akun punya dua nama:
- **nama tampilan:** bebas, boleh sama dengan akun lain, dan boleh berisi emoji;
- **username:** unik, membedakan huruf besar dan kecil, dan dipakai untuk masuk.

Halaman Masuk menerima email atau username. Nama tampilan, username, dan upload foto baru masing-masing hanya bisa
diganti sekali per 7 hari. Avatar huruf dan foto yang sudah tersimpan bisa dipilih kapan saja.

**Architecture:**
- **Database:** migrasi `0009` menambah ke `profiles` kolom nama tampilan, foto tersimpan, dan tiga waktu perubahan.
  Migrasi ini juga membuat username membedakan huruf besar dan kecil, menambah fungsi security definer
  (`update_display_name`, `set_photo`, `login_email`), dan memasang batas 7 hari.
- **Login dengan username:** berjalan di server action. Email dicari lewat `login_email` memakai service role (dari
  modul `server-only`), lalu dipakai untuk `signInWithPassword`.
- **Halaman Profil:** menghitung di server kapan setiap isian bisa diganti lagi, lalu meneruskannya ke editor.

**Tech Stack:** Next.js 16.4 (server actions, `useActionState`), Supabase (RPC, Storage, Auth), Vitest + PGlite.

**Spec:** `docs/superpowers/specs/2026-12-02-nama-tampilan-dan-login-username-design.md`

## Global Constraints

- **Panduan Next.js:** sebelum menulis kode Next.js, baca `node_modules/next/dist/docs/01-app/02-guides/forms.md` dan
  `node_modules/next/dist/docs/01-app/02-guides/server-actions.md` (sesuai AGENTS.md).
- **Username:**
  - polanya `^[A-Za-z0-9_]+( [A-Za-z0-9_]+)*$`, dengan panjang 3–20 karakter;
  - **membedakan huruf besar dan kecil**, baik untuk keunikan maupun saat masuk;
  - normalisasinya: buang spasi di awal dan akhir, lalu ganti `\s+` dengan satu spasi. Huruf **tidak** diubah ke huruf
    kecil.
- **Nama tampilan:**
  - panjangnya 1–20 grapheme (diperiksa aplikasi) dan maksimal 64 code point (diperiksa aplikasi dan database);
  - tidak harus unik;
  - **karakter terlarang**, sama persis di JS dan SQL: `U+0000–001F, U+007F–009F, U+00AD, U+034F, U+061C, U+115F,
    U+1160, U+17B4–17B5, U+180B–180F, U+200B–200C, U+200E–200F, U+2028–202E, U+2060–206F, U+2800, U+3164, U+FEFF,
    U+FFA0, U+FFF9–FFFB`;
  - ZWJ U+200D dan U+FE0E/FE0F tetap boleh;
  - **kelas spasi untuk normalisasi** di SQL: `[\s\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]`. Di JS
    cukup `\s`, yang mencakup karakter yang sama.
- **Batas ganti 7 hari:**
  - dihitung 7 × 24 jam menurut waktu database;
  - nilai awal, percobaan yang gagal, dan penyimpanan nilai yang sama tidak dihitung;
  - akun dengan `is_tester` bebas dari batas ini;
  - waktu "bisa diganti lagi" ditampilkan dalam WIB (Asia/Jakarta), dengan format persis
    `Rabu, 9 Desember 2026 pukul 14.30 WIB`.
- **Kode error batas:** `username_cooldown`, `display_name_cooldown`, dan `photo_cooldown`. Ketiganya dikirim dengan
  `using detail = to_json(<waktu boleh lagi>) #>> '{}'` (ISO 8601). PGlite dan PostgREST meneruskannya sebagai
  `detail` / `details`.
- **Keamanan login:**
  - Email pemilik username tidak pernah dikembalikan ke browser, baik lewat state action, pesan, maupun form.
  - `SUPABASE_SERVICE_ROLE_KEY` hanya dibaca di `src/lib/supabase/admin.ts` (dengan `import "server-only"`), tanpa
    awalan `NEXT_PUBLIC_`. Nilai kunci itu jangan pernah dicetak.
- **Hak akses `profiles`:**
  - User tetap tidak mendapat hak `update` langsung ke `profiles`.
  - Setiap fungsi baru diberi `revoke execute ... from public, anon`, lalu `grant ... to authenticated`.
  - Pengecualian: `login_email` hanya untuk `service_role`, dan fungsi trigger dicabut dari ketiga role.
- **Bahasa:** pesan untuk user ditulis dalam bahasa Indonesia.
- **Commit:**
  - **Jangan commit atau push** kecuali user memintanya.
  - Kalau diminta, jangan tambahkan atribusi Claude, dan jalankan `trail check` lebih dulu.
- **Migrasi** dijalankan oleh user sendiri di SQL Editor. Jangan membuat akun atau memasukkan password ke browser.

## Review Focus

1. **Keyboard HP mengubah username yang diketik**, misalnya dengan kapital otomatis atau koreksi otomatis. Username
   harus sampai ke server persis seperti yang diketik. Karena itu kolom username di Masuk, Daftar, dan Profil memakai
   `autoCapitalize="none"`, `autoCorrect="off"`, dan `spellCheck={false}`. Dipasang di Task 4 dan 7, lalu dicek lewat
   DOM di Task 8.
2. **Emoji gabungan dan teks tempelan di nama tampilan**, misalnya 👨‍👩‍👧, 🇮🇩, 👍🏽, 1️⃣, atau tab dan baris baru dari
   clipboard. Setiap emoji dihitung satu karakter, spasinya dirapatkan, dan nama diterima oleh aplikasi maupun database
   (tes di Task 1 dan 3).
3. **Migrasi 0009 belum dijalankan, padahal kode baru sudah jalan.** Halaman tetap bisa dibuka tanpa terlempar
   berulang ke /masuk, dan masuk dengan username menampilkan pesan "belum bisa dipakai" (tes di Task 4 dan 5).
4. **Upload ke storage berhasil, tetapi `set_photo` menolak**, misalnya karena batas sudah berjalan dari tab lain. File
   baru dihapus dan foto lama tetap dipakai (tes `replacePhoto` di Task 7).
5. **Masuk dengan variasi huruf yang tidak terdaftar**, misalnya "ahmad" padahal yang ada "Ahmad". Pesannya sama dengan
   salah masuk biasa, ditambah pengingat soal huruf besar dan kecil, dan email tidak bocor (tes di Task 4).

---

### Task 1: Migrasi 0009, bagian nama — nama tampilan, username yang membedakan huruf besar-kecil, `login_email`

**Files:**
- Create: `supabase/migrations/0009_names_and_cooldowns.sql`
- Modify: `src/lib/db/migration.test.ts`
- Modify: `README.md` (tambahkan `0009_names_and_cooldowns.sql` ke daftar migrasi, setelah 0008)

**Interfaces — Produces:**
- **Kolom** `profiles.display_name text not null`, dengan constraint `profiles_display_name_check`:
  - maksimal 64 code point;
  - tidak ada spasi di awal atau akhir;
  - tidak memuat karakter terlarang;
  - setelah U+0020, U+200D, U+FE00–FE0F, dan U+E0020–E007F dibuang, isinya tidak boleh kosong.
- **Nama tampilan awal:**
  - Trigger `before insert` di `profiles` memakai `public.default_display_name()`, yang mengisi
    `new.display_name := new.username` kalau masih null atau kosong.
  - Baris lama diisi lewat `update public.profiles set display_name = username`.
- **`public.normalize_display_name(p text) returns text`** (immutable): kelas spasi dari Global Constraints diganti satu
  spasi, lalu hasilnya di-trim.
- **`public.normalize_username(p text)`:** isinya sama seperti di 0005, tetapi tanpa `lower()`. `username_available`
  tidak perlu diubah, karena memanggil fungsi ini.
- **Constraint `profiles_username_check`:**
  `username ~ '^[A-Za-z0-9_]+( [A-Za-z0-9_]+)*$' and char_length(username) between 3 and 20`. `update_username`
  memakai pola yang sama.
- **`public.update_display_name(p_display_name text) returns text`** (security definer):
  - menormalisasi nilai, menyimpannya, lalu mengembalikan nama yang tersimpan;
  - `check_violation` diubah menjadi `raise exception 'display_name_invalid'`;
  - batas 7 hari baru ditambahkan di Task 2.
- **`public.login_email(p_username text) returns text`** (security definer, stable): mengembalikan `auth.users.email`
  untuk profil dengan `username = public.normalize_username(p_username)`, atau null. EXECUTE hanya diberikan ke
  `service_role`.

- [ ] **Step 1: Ubah tes lama yang mengandalkan huruf kecil**
  - `0001`: profil `USER` tersimpan sebagai `"Ahmad_23"`. `username_available('Ahmad_23')` bernilai false, tetapi
    `username_available('AHMAD_23')` bernilai true.
  - `0004`: `update_username('Ahmad_Baru')` menghasilkan `'Ahmad_Baru'`. Menyimpan ulang `'Ahmad_Baru'` tetap sukses.
  - `0005`: `'Ahmad  Yusuf '` menjadi `'Ahmad Yusuf'`, dan mendaftar dengan `'Siti  Aisyah'` menghasilkan
    `'Siti Aisyah'`.
  - `0007`: `"Nama Pilihan"` tetap `"Nama Pilihan"`. Tes "username sudah dipakai" mendaftar `"nama dipakai"` dua kali
    dengan huruf persis sama, dan hasilnya error `/unique/`.
- [ ] **Step 2: Tes baru `describe("0009 names")`**
  - **Keunikan:** `"Ahmad"` dan `"ahmad"` bisa menjadi dua akun yang berbeda (kedua insert `auth.users` sukses).
  - **Nama tampilan awal = username,** baik untuk daftar email (metadata berisi `username`) maupun akun Google
    (metadata tanpa `username`).
  - **Akun lama:** dibuktikan dengan instance PGlite terpisah lewat helper `migrateAround0009(seed)`:
    1. jalankan stub dan migrasi sebelum `0009`;
    2. isi data lewat `seed`;
    3. jalankan `0009`.

    Hasilnya: `display_name` sama dengan username lama.
  - **Diterima:** `update_display_name('  Ahmad \t 😎 ')` menghasilkan `'Ahmad 😎'`, dan `'👨‍👩‍👧 🇮🇩 👍🏽 1️⃣'` diterima.
  - **Ditolak dengan `display_name_invalid`:** `''`, `'   '`, `'\u200D\uFE0F'`, `'a\u202Eb'`, `'a\u200Bb'`,
    `'\u3164'`, dan `'x'.repeat(65)`.
  - **`login_email`:**
    - `login_email('Ahmad_23')` mengembalikan email user tersebut (isi kolom `email` saat insert);
    - `login_email(' Ahmad_23 ')` juga mengembalikan email itu;
    - `login_email('ahmad_23')` mengembalikan null.
  - **Hak akses:** `has_function_privilege(<role>, 'public.login_email(text)', 'execute')` bernilai false untuk `anon`
    dan `authenticated`, dan true untuk `service_role`.
- [ ] **Step 3:** Jalankan `npx vitest run src/lib/db`. Hasil yang diharapkan: FAIL, karena kolom dan fungsi baru belum
  ada.
- [ ] **Step 4:** Tulis bagian nama di `0009_names_and_cooldowns.sql`.
  - Pakai header komentar seperti di 0008: jelaskan tujuannya, lalu tulis
    `Run once in the Supabase SQL editor, after 0008_has_password.sql.`
  - Tulis regex karakter dengan escape `\uXXXX` / `\UXXXXXXXX`, yang sudah terbukti jalan di PGlite.
  - Urutannya: tambah kolom, isi baris lama, baru pasang `not null` dan constraint. Constraint username lama harus
    di-drop sebelum constraint baru dipasang.
- [ ] **Step 5:** Jalankan `npx vitest run src/lib/db`. Hasil yang diharapkan: PASS. Lalu tambahkan 0009 ke README.
  Jangan commit.

### Task 2: Migrasi 0009, bagian batas 7 hari dan foto tersimpan

**Files:**
- Modify: `supabase/migrations/0009_names_and_cooldowns.sql`
- Modify: `src/lib/db/migration.test.ts`

**Interfaces — Consumes:** kolom dan fungsi dari Task 1.

**Interfaces — Produces:**
- **Kolom baru:**
  - `username_changed_at`, `display_name_changed_at`, dan `photo_uploaded_at` (`timestamptz`, null);
  - `photo text`, berisi path di bucket `avatars`, atau null;
  - isi awal: `photo = substr(avatar, 6)` untuk baris dengan `avatar like 'foto:%'`.
- **`update_username` dan `update_display_name`:**
  - mengunci baris dengan `select ... for update`;
  - kalau nilainya sama dengan yang tersimpan, langsung dikembalikan tanpa mengubah apa pun;
  - kalau `not is_tester and <kolom>_changed_at > now() - interval '7 days'`, raise `username_cooldown` /
    `display_name_cooldown` dengan detail `<kolom>_changed_at + interval '7 days'`;
  - kalau berhasil, kolom waktunya diisi `now()`.
- **`set_avatar(p_avatar)`:**
  - menerima `huruf:<salah satu dari 28 kunci>`, atau `'foto:' || photo` (foto tersimpan);
  - nilai lain ditolak dengan `avatar_invalid`;
  - tidak ada batas waktu.
- **`public.set_photo(p_path text) returns text`** (security definer):
  - path harus cocok dengan `'^' || auth.uid() || '/[A-Za-z0-9_-]+\.(webp|jpg)$'`; kalau tidak, ditolak dengan
    `avatar_invalid`;
  - mengunci baris profil;
  - kalau `p_path` sama dengan `photo`, path itu hanya dipasang sebagai avatar, lalu fungsi mengembalikan null;
  - kalau masih dalam batas, raise `photo_cooldown` dengan detail `photo_uploaded_at + interval '7 days'`;
  - kalau berhasil, isi `photo = p_path`, `photo_uploaded_at = now()`, dan `avatar = 'foto:' || p_path`, lalu kembalikan
    path foto lama (atau null).

- [ ] **Step 1: Ubah tes lama**
  - Tambahkan helper `resetCooldowns(id)`, yang mengisi null pada `username_changed_at`, `display_name_changed_at`, dan
    `photo_uploaded_at`. Panggil helper ini sebelum setiap penggantian username di tes 0004 dan 0005.
  - Tes foto 0004:
    - `set_photo('<USER>/1.webp')` dijalankan lebih dulu, lalu `set_avatar('foto:<USER>/1.webp')` sukses;
    - `set_avatar('foto:<USER>/2.webp')`, yang bukan foto tersimpan, ditolak dengan `avatar_invalid`.
- [ ] **Step 2: Tes baru `describe("0009 cooldowns and saved photo")`**. Setiap tes memakai user baru, supaya waktu
  perubahannya tidak saling memengaruhi.
  - **Username:**
    - perubahan pertama boleh, dan mengisi `username_changed_at`;
    - perubahan kedua ditolak dengan `username_cooldown`, dan `detail` dari error-nya sama dengan waktu perubahan
      ditambah 7 hari;
    - setelah `username_changed_at` dimundurkan ke `now() - interval '7 days 1 minute'`, perubahan boleh lagi;
    - menyimpan nama yang sama selama batas berjalan tetap sukses, dan waktunya tidak berubah;
    - mengganti `Ahmad` menjadi `ahmad` dihitung sebagai perubahan;
    - dengan `is_tester = true`, user bebas dari batas, tetapi waktunya tetap dicatat.
  - **Nama tampilan:** polanya sama dengan username, dengan kode error `display_name_cooldown`.
  - **Foto:**
    - `set_photo` pertama mengembalikan null;
    - `set_photo` kedua dalam 7 hari ditolak dengan `photo_cooldown`;
    - setelah `photo_uploaded_at` dimundurkan, `set_photo` mengembalikan path foto lama;
    - `set_avatar('huruf:ba')` lalu `set_avatar('foto:<path tersimpan>')` boleh kapan saja, termasuk selama batas
      berjalan, dan `photo_uploaded_at` tidak berubah;
    - `set_avatar('foto:...')` ditolak dengan `avatar_invalid` kalau belum ada foto tersimpan;
    - `set_photo('<id user lain>/x.webp')` ditolak dengan `avatar_invalid`.
  - **Akun lama** (lewat `migrateAround0009`): baris dengan `avatar = 'foto:<id>/1.webp'` sebelum 0009 mendapat
    `photo = '<id>/1.webp'`, dan `photo_uploaded_at` tetap null.
  - **Hak akses:** `set_photo` dan `update_display_name` tidak bisa dijalankan oleh `anon`, tetapi bisa oleh
    `authenticated`.
- [ ] **Step 3:** Jalankan `npx vitest run src/lib/db`. Hasil yang diharapkan: FAIL.
- [ ] **Step 4:** Tambahkan bagian batas dan foto ke `0009_names_and_cooldowns.sql`.
- [ ] **Step 5:** Jalankan `npx vitest run src/lib/db`, lalu `npm test`. Hasil yang diharapkan: PASS. Jangan commit.

### Task 3: Aturan nama di aplikasi

**Files:**
- Modify: `src/lib/auth/validation.ts`, `src/lib/auth/validation.test.ts`
- Create: `src/lib/profile/display-name.ts`, `src/lib/profile/display-name.test.ts`

**Interfaces — Produces:**
- **Di `validation.ts`:**
  - `USERNAME_RULE = "Username hanya boleh huruf, angka, garis bawah (_), dan spasi di antara kata."`
  - `USERNAME_HINT = "Huruf, angka, garis bawah (_), dan spasi; 3–20 karakter. Huruf besar dan kecil dibedakan saat masuk."`
  - `normalizeUsername(raw: string): string`: trim, `\s+` diganti `" "`, tanpa lowercase.
  - `validateUsername(username: string): string | undefined`: memakai pola baru.
- **Di `display-name.ts`:**
  - `DISPLAY_NAME_HINT = "Boleh huruf kapital, simbol, dan emoji. Maksimal 20 karakter."`
  - `normalizeDisplayName(raw: string): string`: `raw.replace(/\s+/g, " ").trim()`.
  - `validateDisplayName(name: string): string | undefined` memeriksa secara berurutan, lalu mengembalikan pesan pertama
    yang cocok:
    1. kosong: `"Nama tampilan tidak boleh kosong."`
    2. memuat karakter terlarang: `"Nama tampilan memuat karakter yang tidak bisa dipakai."`
    3. tidak ada karakter `[\p{L}\p{N}\p{S}\p{P}]`: `"Nama tampilan harus memuat huruf, angka, simbol, atau emoji."`
    4. lebih dari 20 grapheme (dihitung dengan `Intl.Segmenter("id", { granularity: "grapheme" })`):
       `"Nama tampilan maksimal 20 karakter."`
    5. lebih dari 64 code point: `"Nama tampilan terlalu panjang."`

- [ ] **Step 1: Ubah dan tambah tes**
  - **`validation.test.ts`:**
    - `validateUsername("Ahmad Yusuf")` mengembalikan undefined. Ini menggantikan tes "rejects uppercase".
    - `normalizeUsername("  Ahmad   Yusuf ")` menghasilkan `"Ahmad Yusuf"`.
    - `"ahmad 23!"` mengembalikan `USERNAME_RULE`.
    - Regex `/huruf kecil/` di tes signup diganti `/huruf/`.
  - **`display-name.test.ts`:**
    - `normalizeDisplayName(" Ahmad\t\n😎 ")` menghasilkan `"Ahmad 😎"`.
    - Diterima: `"Ahmad 😎"`, `"👨‍👩‍👧 🇮🇩 👍🏽 1️⃣"` (7 grapheme), `"😎".repeat(20)`, dan `"!!!"`.
    - Ditolak:
      - `"😎".repeat(21)` dengan pesan maksimal 20 karakter;
      - `"👨‍👩‍👧".repeat(13)` dengan pesan terlalu panjang (13 grapheme, 65 code point);
      - `"a\u202Eb"`, `"Ahmad\u200Byusuf"`, dan `"\u3164"` dengan pesan karakter terlarang;
      - `"\u200D\uFE0F"` dengan pesan "harus memuat…".
- [ ] **Step 2:** Jalankan `npx vitest run src/lib/auth src/lib/profile`. Hasil yang diharapkan: FAIL.
- [ ] **Step 3:** Implementasikan. Pakai regex karakter terlarang yang persis sama dengan Global Constraints, dengan flag
  `u`.
- [ ] **Step 4:** Jalankan perintah yang sama. Hasil yang diharapkan: PASS. Jangan commit.

### Task 4: Masuk dengan email atau username

**Files:**
- Create: `src/lib/supabase/admin.ts`, `src/lib/supabase/admin.test.ts`, `src/app/(auth)/actions.test.ts`
- Modify: `src/app/(auth)/actions.ts`, `src/lib/auth/signup-result.ts`, `src/app/(auth)/masuk/page.tsx`,
  `src/app/(auth)/daftar/page.tsx`, `README.md` (bagian "Deploy ke Vercel")

**Interfaces — Consumes:**
- `normalizeUsername` dan `validateUsername` dari Task 3;
- RPC `login_email` dari Task 1.

**Interfaces — Produces:**
- **Di `admin.ts`:**
  - `type EmailLookup = { kind: "found"; email: string } | { kind: "none" } | { kind: "unavailable" }`
  - `emailForUsername(username: string): Promise<EmailLookup>`:
    - kalau `SUPABASE_SERVICE_ROLE_KEY` kosong, kembalikan `unavailable` tanpa memanggil Supabase;
    - kalau RPC error, kembalikan `unavailable` dan tulis `console.error` (tanpa nilai kunci);
    - kalau `data` null, kembalikan `none`;
    - client dibuat dengan `persistSession: false` dan `autoRefreshToken: false`.
- **Di `signup-result.ts`** (diekspor):
  - `WRONG_LOGIN`: teks yang sudah ada, sekarang diekspor.
  - `WRONG_USERNAME_LOGIN = "Username atau password salah. Huruf besar dan kecil harus sama persis. Kalau pernah masuk lewat Google, pakai tombol Google. Setelah itu, kamu bisa membuat password di Profil."`
  - `USERNAME_LOGIN_UNAVAILABLE = "Masuk dengan username belum bisa dipakai. Masuk dengan email dulu."`
- **`AuthState.values`** menjadi `{ username?: string; email?: string; login?: string }`. Form Masuk mengirim field
  `login` dan `password`.
- **Perilaku `signIn`:**
  1. Ambil `login` (sudah di-trim). Kalau `login` atau password kosong, kembalikan
     `"Isi email/username dan password."`
  2. Kalau `login` berisi `@`, masuk dengan email seperti sekarang.
  3. Kalau tidak, normalisasi dulu. Kalau formatnya tidak sah, kembalikan `WRONG_USERNAME_LOGIN` tanpa mencari email.
     Kalau sah, panggil `emailForUsername`:
     - `none`: kembalikan `WRONG_USERNAME_LOGIN`;
     - `unavailable`: kembalikan `USERNAME_LOGIN_UNAVAILABLE`;
     - `found`: lanjut `signInWithPassword` dengan email yang ditemukan.
  4. Kalau Supabase membalas "invalid login credentials" pada jalur username, kembalikan `WRONG_USERNAME_LOGIN`. Error
     lain diterjemahkan dengan `translateAuthError`.
  5. `values` selalu `{ login: <apa yang diketik> }`.

- [ ] **Step 1: Tes `admin.test.ts`**
  - Mock `server-only` dengan `vi.mock("server-only", () => ({}))`, dan mock `createClient` dari `@supabase/supabase-js`
    supaya mengembalikan `{ rpc }`.
  - Kasus yang diuji:
    - `found`: `rpc` dipanggil dengan `("login_email", { p_username: "Ahmad Yusuf" })`;
    - `none`;
    - RPC error menghasilkan `unavailable`;
    - env kosong menghasilkan `unavailable`, dan `createClient` tidak dipanggil. Atur env dengan `vi.stubEnv`.
- [ ] **Step 2: Tes `src/app/(auth)/actions.test.ts` untuk `signIn`**
  - **Mock yang dipakai:**
    - `@/lib/supabase/server`: `createClient` mengembalikan `{ auth: { signInWithPassword } }`;
    - `@/lib/supabase/admin`;
    - `next/navigation`: `redirect` melempar `new Error("REDIRECT:" + url)`;
    - `next/headers`.
  - **Email:** `"  ahmad@contoh.com "` dipakai untuk `signInWithPassword({ email: "ahmad@contoh.com", password })`, tanpa
    memanggil `emailForUsername`.
  - **Username berhasil:** `"  Ahmad   Yusuf "` dicari dengan `emailForUsername("Ahmad Yusuf")`. Email yang ditemukan
    (`"rahasia@contoh.com"`) dipakai untuk masuk, lalu terjadi redirect ke `/belajar`.
  - **Username dengan password salah:** hasilnya `WRONG_USERNAME_LOGIN`, dan `JSON.stringify(state)` tidak memuat
    `"rahasia@contoh.com"`.
  - **Username tidak terdaftar** (`none`): hasilnya `WRONG_USERNAME_LOGIN`, dan `signInWithPassword` tidak dipanggil.
  - **Format username tidak sah** (`"ahmad!"`): hasilnya `WRONG_USERNAME_LOGIN`, dan pencarian tidak dipanggil.
  - **Pencarian tidak tersedia** (`unavailable`): hasilnya `USERNAME_LOGIN_UNAVAILABLE`.
  - **Isian kosong:** hasilnya pesan "Isi email/username dan password."
- [ ] **Step 3:** Jalankan `npx vitest run src/lib/supabase src/app/(auth)`. Hasil yang diharapkan: FAIL.
- [ ] **Step 4:** Implementasikan `admin.ts`, `signIn`, dan konstanta pesan.
  - **`masuk/page.tsx`:**
    - label "Email atau username";
    - input dengan `id="login"`, `name="login"`, `type="text"`, `autoComplete="username"`, `autoCapitalize="none"`,
      `autoCorrect="off"`, `spellCheck={false}`, dan `defaultValue={state.values?.login}`.
  - **`daftar/page.tsx`:**
    - placeholder `contoh: Ahmad Yusuf`;
    - tampilkan `USERNAME_HINT` di bawah kolom username;
    - tambahkan `autoCorrect="off"` dan `spellCheck={false}`.
  - **README "Deploy ke Vercel":** ganti "(service role key **tidak** perlu di Vercel)" dengan langkah menambahkan
    `SUPABASE_SERVICE_ROLE_KEY` di Environment Variables. Jelaskan bahwa kunci ini hanya dipakai server untuk mencari
    email saat masuk dengan username, dan jangan diberi awalan `NEXT_PUBLIC_`.
- [ ] **Step 5:** Jalankan perintah yang sama, lalu `npm test`. Hasil yang diharapkan: PASS. Jangan commit.

### Task 5: Data profil, dan nama tampilan di header, sapaan, serta judul Profil

**Files:**
- Modify: `src/lib/progress/queries.ts`, `src/components/app-header.tsx`, `src/app/belajar/page.tsx`,
  `src/app/profil/page.tsx` (di task ini hanya `h1`)
- Create: `src/lib/progress/queries.test.ts`

**Interfaces — Produces:**
- **Tipe `Profile`:**
  `{ id: string; username: string; xp: number; avatar: string | null; display_name: string; photo: string | null; is_tester: boolean; username_changed_at: string | null; display_name_changed_at: string | null; photo_uploaded_at: string | null }`.
  Nama field sengaja sama dengan nama kolom, supaya hasil select bisa langsung dikembalikan.
- **`requireProfile()`:**
  - men-select semua kolom di atas;
  - kalau error-nya memuat `"does not exist"` (artinya 0009 belum dijalankan), tulis `console.error`, lalu select
    `id, username, xp, avatar` dan isi sisanya: `display_name = username`, `photo = photoPath(avatar)`,
    `is_tester = false`, dan semua waktu null;
  - kegagalan lain tetap diarahkan ke `redirect("/masuk")`.

- [ ] **Step 1: Tes `queries.test.ts`**
  - **Mock yang dipakai:**
    - `server-only`;
    - `next/navigation`: `redirect` melempar error;
    - `@/lib/supabase/server`: `auth.getClaims` mengembalikan `sub: "u1"`, dan
      `from("profiles").select(cols).eq().single()` menjawab sesuai `cols`.
  - **Kasus yang diuji:**
    - select lengkap berhasil, dan baris dikembalikan apa adanya;
    - select lengkap gagal dengan `"column profiles.display_name does not exist"`, tetapi select dasar berhasil. Hasilnya
      `display_name` sama dengan username, tanpa redirect;
    - keduanya gagal, dan terjadi redirect ke `/masuk`.
- [ ] **Step 2:** Jalankan `npx vitest run src/lib/progress`. Hasil yang diharapkan: FAIL.
- [ ] **Step 3:** Implementasikan.
  - Header (`<span className="max-w-24 truncate sm:max-w-40">`), sapaan di /belajar, dan `h1` /profil memakai
    `profile.display_name`.
  - Huruf avatar default tetap dihitung dari `profile.username`.
- [ ] **Step 4:** Jalankan `npx vitest run src/lib/progress`, lalu `npx tsc --noEmit`. Hasil yang diharapkan: PASS.
  Jangan commit.

### Task 6: Server action Profil dan helper waktu

**Files:**
- Create: `src/lib/profile/cooldown.ts`, `src/lib/profile/cooldown.test.ts`
- Modify: `src/app/profil/actions.ts`, `src/app/profil/actions.test.ts`

**Interfaces — Consumes:**
- `normalizeDisplayName` dan `validateDisplayName` dari Task 3;
- RPC `update_display_name`, `update_username`, dan `set_photo` dari Task 1–2.

**Interfaces — Produces:**
- **Di `cooldown.ts`:**
  - `nextChangeAt(changedAt: string | null, isTester: boolean, now: Date = new Date()): Date | null`: mengembalikan
    null kalau perubahan boleh dilakukan sekarang. Kalau tidak, kembalikan `changedAt + 7 hari`.
  - `formatWib(date: Date): string`: gabungan `Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long", year: "numeric" })`,
    teks `" pukul "`, jam dengan `{ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }`, lalu `" WIB"`.
  - `untilFromDetail(detail: string | null | undefined): Date | null`: mengubah detail ISO dari database menjadi
    `Date`. Kalau tidak terbaca, kembalikan null.
- **Di `actions.ts`:**
  - `interface DisplayNameState { value: string; ok?: boolean; message?: string }`
  - `updateDisplayName(_prev: DisplayNameState, form: FormData): Promise<DisplayNameState>`:
    - membaca field `display_name`, menormalisasi dan memvalidasinya sebelum memanggil RPC;
    - kalau berhasil, kembalikan `"Nama tampilan tersimpan."` dan panggil `revalidatePath("/", "layout")`;
    - kalau database mengembalikan `display_name_invalid`, kembalikan `"Nama tampilan tidak bisa dipakai. Coba nama lain."`;
    - error lain: `"Gagal menyimpan nama tampilan. Coba lagi."`
  - **Pesan saat masih dalam batas.** `<waktu>` adalah `formatWib(untilFromDetail(error.details))`. Kalau detail tidak
    terbaca, pakai pesan cadangan:
    - `updateUsername`: `Username baru bisa diganti lagi pada <waktu>.` (cadangan:
      `Username belum bisa diganti. Coba lagi nanti.`)
    - `updateDisplayName`: `Nama tampilan baru bisa diganti lagi pada <waktu>.` (cadangan:
      `Nama tampilan belum bisa diganti. Coba lagi nanti.`)
    - `savePhoto`: `Foto baru bisa diupload lagi pada <waktu>.` (cadangan: `Foto baru belum bisa diupload. Coba lagi nanti.`)
  - `type SavePhotoResult = { ok: true; previous: string | null } | { ok: false; message: string }`
  - `savePhoto(path: string): Promise<SavePhotoResult>`:
    - memanggil RPC `set_photo`;
    - error selain batas: `"Gagal menyimpan foto profil. Coba lagi."`;
    - kalau berhasil, panggil `revalidatePath("/", "layout")`.
  - `chooseAvatar` dan `keepDefaultAvatar` tetap seperti sekarang.

- [ ] **Step 1: Tes `cooldown.test.ts`**
  - `nextChangeAt(null, false)` mengembalikan null.
  - Untuk waktu 6 hari yang lalu, `nextChangeAt` mengembalikan waktu itu ditambah 7 hari.
  - Untuk waktu 7 hari 1 menit yang lalu, hasilnya null.
  - Untuk tester, hasilnya selalu null.
  - `formatWib(new Date("2026-12-09T07:30:00Z"))` menghasilkan `"Rabu, 9 Desember 2026 pukul 14.30 WIB"`.
  - `untilFromDetail("2026-12-09T07:30:00+00:00")` menghasilkan `Date` dengan waktu yang sama.
  - `untilFromDetail("x")` menghasilkan null.
- [ ] **Step 2: Tes `actions.test.ts`**
  - Tambahkan `from(...).select(...).maybeSingle()` ke mock `createClient`, karena dipakai oleh `keepDefaultAvatar`.
  - **Nama tampilan:**
    - nama yang tidak valid ditolak tanpa memanggil `rpc`;
    - `" Ahmad   😎 "` disimpan dengan `rpc("update_display_name", { p_display_name: "Ahmad 😎" })`;
    - error `display_name_cooldown` dengan `details: "2026-12-09T07:30:00+00:00"` menghasilkan pesan dengan
      `Rabu, 9 Desember 2026 pukul 14.30 WIB`.
  - **Username:**
    - huruf kapital tetap dipertahankan: `rpc("update_username", { p_username: "Ahmad Yusuf" })`;
    - error `username_cooldown` menghasilkan pesan yang menyebut waktu.
  - **`savePhoto`:**
    - berhasil dan mengembalikan `previous`;
    - error `photo_cooldown` menghasilkan pesan yang menyebut waktu.
- [ ] **Step 3:** Jalankan `npx vitest run src/lib/profile src/app/profil`. Hasil yang diharapkan: FAIL.
- [ ] **Step 4:** Implementasikan.
- [ ] **Step 5:** Jalankan perintah yang sama, lalu `npm test`. Hasil yang diharapkan: PASS. Jangan commit.

### Task 7: Editor Profil — nama tampilan, username, foto seperti di MLBB, dan batas 7 hari

**Files:**
- Create: `src/app/profil/photo-flow.ts`, `src/app/profil/photo-flow.test.ts`
- Modify: `src/app/profil/profile-editor.tsx`, `src/app/profil/page.tsx`

**Interfaces — Consumes:**
- `updateDisplayName`, `updateUsername`, `chooseAvatar`, `savePhoto`, dan `SavePhotoResult` dari Task 6;
- `nextChangeAt` dan `formatWib`;
- `DISPLAY_NAME_HINT` dan `USERNAME_HINT`.

**Interfaces — Produces:**
- **`replacePhoto(deps: { upload(path: string): Promise<boolean>; save(path: string): Promise<SavePhotoResult>; remove(path: string): Promise<void> }, path: string): Promise<SavePhotoResult>`**:
  - kalau upload gagal, kembalikan `{ ok: false, message: "Gagal mengunggah foto. Coba lagi." }` tanpa memanggil `save`;
  - kalau `save` gagal, jalankan `remove(path)`, lalu kembalikan hasil `save`;
  - kalau `save` berhasil, jalankan `remove(previous)` hanya kalau `previous` ada dan berbeda dari `path`.
- **Props `ProfileEditor`:**
  `{ userId: string; username: string; displayName: string; avatar: string | null; photo: string | null; usernameLockedUntil: string | null; displayNameLockedUntil: string | null; photoLockedUntil: string | null }`.
  Ketiga `*LockedUntil` adalah teks `formatWib` yang dihitung di `page.tsx` setelah `requireProfile()` selesai. Nilainya
  null kalau isian boleh diganti.

- [ ] **Step 1: Tes `photo-flow.test.ts`** dengan fake `deps`:
  - upload gagal: `save` tidak dipanggil;
  - `save` menolak: path baru dihapus, dan path lama tidak disentuh;
  - `save` berhasil dengan `previous = "u/lama.webp"`: hanya file lama yang dihapus;
  - `previous` sama dengan `path`: tidak ada yang dihapus.
- [ ] **Step 2:** Jalankan `npx vitest run src/app/profil`. Hasil yang diharapkan: FAIL.
- [ ] **Step 3:** Implementasikan `replacePhoto`, lalu ubah editor dan halaman. Gaya kelas mengikuti yang sudah ada
  (`btn`, `field`).
  - **Form "Nama tampilan":**
    - input dengan `name="display_name"`, `autoComplete="nickname"`, dan `maxLength={128}`. Jangan pakai 20, karena
      emoji dihitung 2 atau lebih;
    - di bawahnya tampil `DISPLAY_NAME_HINT`, atau pesan hasil simpan;
    - kalau terkunci, input dan tombol dinonaktifkan, dengan teks `Bisa diganti lagi: <teks>`.
  - **Form "Username untuk masuk":**
    - input dengan `autoCapitalize="none"`, `autoCorrect="off"`, dan `spellCheck={false}`;
    - di bawahnya tampil `USERNAME_HINT`;
    - kalau terkunci, perlakuannya sama seperti form nama tampilan.
  - **Panel foto:**
    - foto tersimpan (kalau ada) tampil sebagai tombol pertama, dengan `aria-label="Pakai foto upload"` dan
      `aria-pressed`. Setelah itu tampil 28 huruf;
    - memilih huruf atau foto tersimpan memanggil `chooseAvatar`, dan **tidak menghapus file apa pun**;
    - selama `photoLockedUntil` terisi, "Upload foto" dinonaktifkan dengan teks `Upload foto baru bisa lagi: <teks>`;
    - upload memakai `replacePhoto`, dengan `upload` dan `remove` dari storage browser dan `save = savePhoto`. Kalau
      berhasil, state lokal `photo` dan `avatar` diperbarui.
  - **`page.tsx`:** teruskan `displayName`, `photo`, dan ketiga teks kunci ke editor.
  - **Validasi nama tampilan:** editor tidak memanggil `validateDisplayName`, karena `Intl.Segmenter` belum ada di
    Firefox lama. Validasi berjalan di server action.
- [ ] **Step 4:** Jalankan `npx vitest run src/app/profil`, `npm test`, dan `npx tsc --noEmit`. Hasil yang diharapkan:
  PASS. Jangan commit.

### Task 8: Verifikasi akhir dan catatan

**Files:**
- Tidak ada file baru, kecuali catatan dari `trail note`.

- [ ] **Step 1:** Jalankan `npm test`, `npx tsc --noEmit` (jalankan `npx next typegen` dulu kalau tipe route kurang),
  `npm run lint`, dan `npm run build`. Semuanya harus bersih.
- [ ] **Step 2: Cek di browser lewat build baru**, karena dev server user sering basi: `npx next start -p 3100`. Cek
  /masuk dan /daftar di lebar 375px dan desktop.
  - Label dan petunjuk sudah benar, dan halaman tidak bisa digeser ke samping.
  - Lewat DOM, kolom `login` dan `username` sudah memiliki `autocapitalize="none"`, `autocorrect="off"`, dan
    `spellcheck="false"`.
  - Kirim username karangan (bukan akun nyata) dengan password karangan. Hasil yang diharapkan:
    - kalau 0009 belum dijalankan atau service role key tidak ada, muncul pesan "belum bisa dipakai";
    - kalau sudah, muncul `WRONG_USERNAME_LOGIN`.
  - Jangan masuk dengan akun asli. Setelah selesai, hentikan server dan pastikan port 3100 kosong.
- [ ] **Step 3: Simpan keputusan dengan `trail note`** sebagai learning repo, dan jangan di-commit tanpa izin user.
  Catat tiga keputusan:
  - username membedakan huruf besar dan kecil atas pilihan user, beserta akibatnya (kapital otomatis di HP, dan risiko
    masuk ke akun lain kalau passwordnya sama);
  - service role key sekarang diperlukan di server untuk login dengan username;
  - foto upload terakhir disimpan seperti di MLBB, dan batas 7 hari hanya berlaku untuk upload baru.
- [ ] **Step 4: Siapkan daftar uji manual untuk user**, karena /profil memerlukan login:
  1. jalankan `0009_names_and_cooldowns.sql` di SQL Editor;
  2. ganti nama tampilan menjadi nama dengan emoji, lalu coba ganti lagi. Yang kedua harus menampilkan tanggal WIB;
  3. ganti username menjadi nama berhuruf kapital, lalu keluar;
  4. masuk dengan username yang diketik persis (harus berhasil), lalu dengan huruf yang berbeda (harus muncul pesan
     salah);
  5. upload foto, pindah ke huruf, lalu kembali ke foto. Kedua perpindahan harus langsung berhasil, dan upload kedua
     harus terkunci;
  6. pastikan akun tester tidak terkena batas;
  7. sebelum deploy, isi `SUPABASE_SERVICE_ROLE_KEY` di Vercel.
