# Email dari penyedia umum: rencana implementasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Daftar lewat email hanya menerima domain dari daftar penyedia umum. Aturannya dicek di form dan di database.

**Architecture:** Daftar domain disimpan di satu modul TS (`src/lib/auth/email-domains.ts`) yang dipakai `validateSignup`.
Migrasi 0011 menyalin daftar itu ke fungsi SQL dan memasang trigger `before insert` pada `auth.users`. Trigger hanya
berlaku untuk provider `email` (atau provider kosong), jadi Google tidak terpengaruh. Tes migrasi memastikan setiap domain
di daftar TS juga diterima SQL.

**Tech Stack:** Next.js 16 server actions, Supabase Postgres (trigger plpgsql), Vitest + PGlite.

**Spec:** `docs/superpowers/specs/2026-12-06-email-domain-umum-design.md`

## Global Constraints

- Domain: `gmail.com`, `googlemail.com`, `yahoo.com`, `yahoo.co.id`, `ymail.com`, `rocketmail.com`, `outlook.com`,
  `outlook.co.id`, `hotmail.com`, `live.com`, `msn.com`, `icloud.com`, `me.com`, `mac.com`, `aol.com`, `proton.me`,
  `protonmail.com`, `zoho.com`, `gmx.com`, `mail.com`, `yandex.com`.
- Cocok persis dengan domain setelah `@` terakhir, tanpa membedakan huruf besar dan kecil.
- Pesan penolakan: "Pakai email dari penyedia umum seperti Gmail, Yahoo, Outlook, atau iCloud. Kalau email sekolah atau
  kantormu memakai Google, daftar lewat tombol Google."
- Login (email atau username) tidak berubah: akun lama dengan domain apa pun tetap bisa masuk.

## Review Focus

- Domain dengan huruf besar (`Ahmad@Gmail.COM`) harus diterima di form dan di database.
- Domain mirip (`fakegmail.com`, `gmail.com.co`, `mail.gmail.com`) harus ditolak di keduanya.
- Pendaftaran Google dengan domain sekolah (`guru@sekolah.sch.id`) harus tetap jalan.
- Trigger harus jalan dengan role terbatas `supabase_auth_admin` yang dipakai Supabase Auth.
- Akun yang dibuat sebelum 0011 dengan domain lain tetap ada dan tetap bisa diperbarui (mis. digabung dengan Google).

---

### Task 1: Aturan domain di form daftar

**Files:**
- Create: `src/lib/auth/email-domains.ts`, `src/lib/auth/email-domains.test.ts`
- Modify: `src/lib/auth/validation.ts` (`validateSignup`), `src/lib/auth/validation.test.ts`
- Modify: `src/app/(auth)/daftar/page.tsx` (petunjuk di bawah kolom email)

**Interfaces:**
- Produces: `COMMON_EMAIL_DOMAINS: readonly string[]`, `isCommonEmailDomain(email: string): boolean`,
  `EMAIL_DOMAIN_RULE: string` (pesan penolakan), `EMAIL_HINT: string` (petunjuk di form).

- [ ] **Step 1: Tes gagal** di `email-domains.test.ts`: `isCommonEmailDomain("ahmad@gmail.com")` dan
  `"Ahmad@Gmail.COM"` → `true`; `"tesakun@jhfgjhas.hjad"`, `"a@fakegmail.com"`, `"a@gmail.com.co"`,
  `"a@mail.gmail.com"`, `"a@gmail.com@evil.id"` → `false`. Di `validation.test.ts`: email valid jadi `@gmail.com`, dan
  `validateSignup({...valid, email: "tesakun@jhfgjhas.hjad"}).email` → `EMAIL_DOMAIN_RULE`; email tanpa domain tetap
  "Format email tidak valid."
- [ ] **Step 2:** `npx vitest run src/lib/auth` → gagal (modul belum ada).
- [ ] **Step 3:** Tulis modul; `validateSignup` cek format dulu, lalu domain. Tambah `EMAIL_HINT` di bawah kolom email
  (`aria-describedby`), sama seperti petunjuk username.
- [ ] **Step 4:** `npx vitest run src/lib/auth` → lolos.

### Task 2: Migrasi 0011 di database

**Files:**
- Create: `supabase/migrations/0011_common_email_domains.sql`
- Modify: `src/lib/db/migration.test.ts`, `README.md`, `CLAUDE.md`

**Interfaces:**
- Consumes: `COMMON_EMAIL_DOMAINS` dari Task 1.
- Produces: `public.is_common_email_domain(p_email text) returns boolean`, trigger function
  `public.enforce_common_email_domain()`, trigger `on_auth_user_email_domain` (`before insert on auth.users`).

- [ ] **Step 1: Tes gagal** di `describe("0011 common email domains")`: setiap domain di `COMMON_EMAIL_DOMAINS` diterima
  (sebagai `supabase_auth_admin`); huruf besar diterima; domain palsu dan mirip ditolak; Google dengan domain sekolah
  diterima; provider kosong diperlakukan seperti email; akun dari sebelum 0011 tetap ada dan bisa digabung Google
  (`migrateAround0009` diganti `migrateAround(version, seed)`). Tes lama yang mendaftar lewat email dengan `@contoh.com`
  pindah ke `@gmail.com`; tes Google tetap memakai domain lain.
- [ ] **Step 2:** `npx vitest run src/lib/db/migration.test.ts` → tes baru gagal.
- [ ] **Step 3:** Tulis 0011 dengan pola 0007 (`security definer`, `set search_path = ''`, `revoke execute` dari `public, anon,
  authenticated`). Ambil domain dengan `substring(p_email from '@([^@]+)$')`, bukan `split_part(..., -1)` (butuh Postgres 16).
  Lewati baris dengan email kosong atau provider selain `email`.
- [ ] **Step 4:** `npx vitest run src/lib/db/migration.test.ts` → lolos.
- [ ] **Step 5:** README: 0011 di daftar migrasi + bagian "Memperbarui deploy yang sudah live ke 0011" (deploy dulu, lalu
  0011). CLAUDE.md: daftar domain masuk daftar aturan yang harus sama di TS dan SQL.
- [ ] **Step 6:** `npx tsc --noEmit`, `npm run lint`, `npm test` → semua lolos. Commit dan push.
