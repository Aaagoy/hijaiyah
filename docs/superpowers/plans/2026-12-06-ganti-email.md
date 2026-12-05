# Peringatan email tidak umum dan ganti email: rencana implementasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Akun email dengan domain di luar daftar mendapat peringatan di `/belajar` dan bisa mengganti email di Profil.

**Architecture:** Fungsi murni di `src/lib/auth/account.ts` memutuskan siapa yang dapat peringatan dan siapa yang boleh
mengganti email, berdasarkan email dan `app_metadata.providers` dari JWT. Server action `changeEmail` memeriksa form dan
password saat ini, lalu memanggil `supabase.auth.updateUser({ email })`. Konfirmasi email mati, jadi Supabase langsung
mengganti emailnya. Migrasi 0012 menolak penggantian ke domain di luar daftar di database.

**Tech Stack:** Next.js 16 server actions, Supabase Auth + Postgres trigger, Vitest + PGlite.

**Spec:** `docs/superpowers/specs/2026-12-06-ganti-email-design.md`

## Global Constraints

- Daftar domain tetap satu sumber: `isCommonEmailDomain` / `EMAIL_DOMAIN_RULE` dari `src/lib/auth/email-domains.ts`.
- Akun yang `providers`-nya berisi `google` tidak dapat peringatan dan tidak bisa ganti email.
- Pesan: peringatan "Email akunmu ({email}) bukan dari penyedia email umum. Ganti ke email aktif dari Gmail, Yahoo,
  Outlook, atau iCloud."; email sama "Email baru sama dengan email sekarang."; password kosong "Isi password saat ini.";
  password salah "Password salah."; email dipakai "Email ini sudah dipakai akun lain."; berhasil "Email diganti ke
  {email}. Pakai email ini atau username-mu untuk masuk."
- Commit tanpa baris atribusi Claude.

## Review Focus

- Email dengan huruf besar yang sama dengan email sekarang (`Lama@Contoh.com` vs `lama@contoh.com`) dianggap sama.
- Supabase ternyata meminta konfirmasi (email belum berubah setelah `updateUser`): jangan tampilkan "berhasil".
- Akun dari sebelum 0011 tetap bisa diperbarui (mis. password) tanpa mengganti emailnya, walau domainnya palsu.
- Akun Google yang email Google-nya berubah tidak boleh tertolak trigger 0012.
- JWT lama masih berisi email lama setelah ganti: sesi harus diperbarui supaya peringatan langsung hilang.

---

### Task 1: Aturan akun dan form ganti email

**Files:**
- Create: `src/lib/auth/account.ts`, `src/lib/auth/account.test.ts`
- Modify: `src/lib/auth/validation.ts` (+ test), `src/lib/supabase/server.ts` (`currentUserAccount`)
- Modify: `src/app/profil/actions.ts` (+ test), Create: `src/app/profil/email-form.tsx`, Modify: `src/app/profil/page.tsx`
- Create: `src/components/email-notice.tsx`, Modify: `src/app/belajar/page.tsx`

**Interfaces:**
- Produces: `interface Account { email: string; providers: string[] }`, `canChangeEmail(account: Account): boolean`,
  `needsEmailChange(account: Account): boolean`; `validateEmailChange(input: { email: string; current: string;
  currentEmail: string }): EmailChangeErrors` (`Record<"email" | "current", string | undefined>`);
  `currentUserAccount(): Promise<Account | null>`; `changeEmail(prev: EmailState, form: FormData): Promise<EmailState>`
  dengan `EmailState { ok?: boolean; errors?: Partial<EmailChangeErrors>; message?: string; email?: string }`.

- [ ] **Step 1: Tes gagal.** `account.test.ts`: `needsEmailChange` true untuk `{email: "a@jhfgjhas.hjad", providers:
  ["email"]}`, false untuk Gmail, untuk `providers` berisi `google`, dan untuk email kosong; `canChangeEmail` false bila ada
  `google`. `validation.test.ts`: email sama (beda huruf besar) → "Email baru sama dengan email sekarang."; domain palsu →
  `EMAIL_DOMAIN_RULE`; password kosong → "Isi password saat ini.". `profil/actions.test.ts` `describe("changeEmail")`:
  berhasil (cek password dengan email lama, `updateUser({ email })`, `refreshSession`, `revalidatePath`); password salah;
  email tidak valid sebelum menghubungi Supabase; akun Google ditolak; sesi habis; email dipakai akun lain; Supabase tidak
  langsung mengganti email → bukan "berhasil".
- [ ] **Step 2:** `npx vitest run src/lib/auth src/app/profil` → gagal.
- [ ] **Step 3:** Tulis kodenya. `changeEmail` menganggap berhasil hanya kalau `data.user.email` sama dengan email baru
  (tanpa membedakan huruf besar); kalau tidak, log ke server dan tampilkan "Email belum bisa diganti saat ini. Coba lagi
  nanti.". Form di Profil (`id="ganti-email"`) muncul untuk `canChangeEmail` dan `hasPassword === true`, sebelum form
  password. Peringatan di `/belajar` di bawah sapaan, dengan tombol ke `/profil#ganti-email`.
- [ ] **Step 4:** `npx vitest run src/lib/auth src/app/profil` → lolos.

### Task 2: Migrasi 0012 dan dokumentasi

**Files:**
- Create: `supabase/migrations/0012_email_change_domains.sql`
- Modify: `src/lib/db/migration.test.ts`, `README.md`, `CLAUDE.md`

**Interfaces:**
- Consumes: `public.is_common_email_domain(text)` dari 0011.
- Produces: trigger `on_auth_user_email_change` (`before update of email on auth.users`).

- [ ] **Step 1: Tes gagal** `describe("0012 changing the email")` (update sebagai `supabase_auth_admin`): akun email boleh
  ganti ke Gmail; ganti ke domain palsu ditolak (`/email domain/`); akun Google boleh ganti ke domain apa pun; akun dari
  sebelum 0011 dengan domain palsu tetap bisa diperbarui dengan `email` yang sama di `SET` (`migrateAround("0011", …)`).
- [ ] **Step 2:** `npx vitest run src/lib/db/migration.test.ts` → tes baru gagal.
- [ ] **Step 3:** Tulis 0012 dengan pola 0011 (`security definer`, `set search_path = ''`, `revoke execute`). Hanya
  berlaku kalau `new.email is distinct from old.email`, email tidak kosong, dan `providers` tidak berisi `google`.
- [ ] **Step 4:** Tes lolos. README: 0012 di daftar migrasi + catatan deploy (deploy dulu, lalu 0012) + ganti email di
  bagian login. CLAUDE.md: aturan ganti email.
- [ ] **Step 5:** `npx tsc --noEmit`, `npm run lint`, `npm test` lolos. Commit dan push.
