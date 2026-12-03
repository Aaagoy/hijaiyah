# Rangkuman Ujian — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Di ujian, anak bisa melewati soal setelah 3 kali gagal. Di akhir putaran, anak melihat rangkuman huruf yang
belum benar dan bisa memilih Coba lagi, Latihan dulu, atau Kembali ke daftar. Aturan "semua soal wajib benar" tetap
berlaku.

**Architecture:**
- Semua aturan ujian ada di reducer murni `examReducer` (`src/lib/practice/session-state.ts`). Reducer ini mendapat
  hitungan gagal, aksi `skip` dan `retry`, serta fase `summary`.
- `PracticeSession` hanya menampilkan state reducer dan mengurus penyimpanan. Penyimpanan ulang hanya mengirim hasil
  yang gagal, lewat helper di `resume.ts`.
- Daftar soal yang sudah selesai diangkat ke `PracticeSession`, supaya menu dan ujian berikutnya selalu memakai data
  terbaru.

**Tech Stack:** Next.js 16.4 (client component), React `useReducer`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-rangkuman-ujian-design.md`

## Global Constraints
- Tidak ada perubahan database, server action, aturan buka bagian, kartu `/belajar`, atau penilaian suara.
- `SKIP_AFTER_MISSES = 3`. Yang dihitung sebagai gagal: jawaban salah **dan** suara tidak terdengar. Error mikrofon
  atau error pengenal suara (`reading.check` mengembalikan `null`) tidak dihitung.
- Suara tidak terdengar tetap tidak menambah `attempts`, jadi bintang tidak berubah.
- Soal yang dilewati tidak disimpan dan tidak dihitung selesai.
- Hitungan gagal dan percobaan berlanjut di semua putaran dalam satu ujian. Ujian baru, misalnya setelah ✕ atau
  "Latihan dulu", mulai dari nol.
- Semua teks UI dalam bahasa Indonesia, dan gaya mengikuti `btn` yang sudah ada.
- Jangan commit atau push kecuali user memintanya. Jangan tambahkan atribusi Claude, dan jalankan `trail check`
  sebelum commit.

## Review Focus
1. **Soal terakhir benar tapi ada yang dilewati.** Hasilnya rangkuman, bukan "Bagian selesai!" (tes di Task 1).
2. **Lewati lagi di putaran ulang.** Tombol Lewati langsung tersedia, karena hitungan gagal berlanjut, dan rangkuman
   muncul lagi dengan sisa yang sama (tes di Task 1).
3. **Simpanan gagal lalu "Simpan lagi".** Hanya hasil yang gagal dikirim ulang, dan total XP tetap benar (tes di
   Task 2).
4. **Tombol Lewati ditekan saat merekam atau memeriksa suara.** Tombolnya nonaktif. Ini dicek dengan membaca kode di
   Task 3, dan diuji user di HP.
5. **Keluar lewat ✕ setelah ada jawaban benar.** Angka di menu dan ujian berikutnya memakai simpanan terbaru (dicek
   di Task 3, dan diuji user).

---

### Task 1: Reducer ujian — gagal, lewati, rangkuman, putaran ulang

**Files:**
- Modify: `src/lib/practice/session-state.ts`, `src/lib/practice/session-state.test.ts`

**Interfaces — Produces:**
- `SKIP_AFTER_MISSES = 3`
- `ExamState` mendapat `misses: Record<string, number>`, dan `phase` menjadi
  `"answering" | "feedback" | "summary"`. `finished` hanya `true` kalau semua soal ujian sudah benar.
- `ExamAction` mendapat `{ type: "skip" }` dan `{ type: "retry" }`.
- `canSkip(state: ExamState): boolean` bernilai true kalau semua syarat ini terpenuhi:
  - fase `answering`, atau fase `feedback` dengan jawaban yang belum benar;
  - soal saat ini belum benar;
  - `misses[soal] >= SKIP_AFTER_MISSES`.
- `remainingIds(state: ExamState): string[]` berisi soal di putaran ini yang belum punya bintang, dengan urutan yang
  sama.
- **Akhir putaran**, setelah `continue` dari jawaban benar atau setelah `skip` di soal terakhir:
  - kalau semua soal `order` sudah punya bintang, `finished: true`;
  - kalau belum, `phase: "summary"`.
- **`retry`:** hanya berlaku di `summary`. Isinya `order = remainingIds(state)`, `index = 0`, dan
  `phase = "answering"`. `misses`, `attempts`, dan `itemStars` tetap.

- [ ] **Step 1: Tes baru**, dengan helper `run`, `correct`, `wrong`, `silent`, dan `next` yang sudah ada:
  - `canSkip` false setelah 2 kali salah, dan true setelah 3 kali salah. Kombinasi 2 salah dan 1 tidak terdengar juga
    membuat `canSkip` true, tapi bintang soal itu tetap dihitung dari 2 percobaan. Contoh: `wrong, next, wrong, next,
    silent, next, correct` menghasilkan `itemStars.a = 2`.
  - `skip` sebelum batas tidak mengubah state (`toBe` state yang sama).
  - `skip` pada soal yang sudah benar (fase feedback setelah `correct`) tidak mengubah state.
  - `skip` dari fase feedback setelah salah memindahkan ke soal berikutnya, dengan `phase: "answering"`, `last: null`,
    dan tanpa bintang untuk soal yang dilewati.
  - Soal `["a","b"]`: `a` dilewati setelah 3 kali salah, lalu `b` benar dan `next`. Hasilnya `phase: "summary"`,
    `finished: false`, dan `remainingIds` adalah `["a"]`.
  - Melewati satu-satunya soal tersisa juga membuka `summary`.
  - Setelah `retry`, `order` menjadi `["a"]`, `index: 0`, dan `canSkip` langsung true. Lalu `correct` dan `next`
    menghasilkan `finished: true`, dengan `itemStars` berisi `a` dan `b`. Bintang `a` dihitung dari total percobaan
    di semua putaran: 4 percobaan memberi 2 bintang.
  - `retry` di luar `summary`, dan `verdict` atau `continue` di `summary`, tidak mengubah state.
  - Tes lama "finishes after the last item is read correctly" tetap lulus.
- [ ] **Step 2:** Jalankan `npx vitest run src/lib/practice`. Hasil yang diharapkan: FAIL.
- [ ] **Step 3:** Implementasikan. Logika akhir putaran ditulis di satu fungsi kecil, dan dipakai oleh `continue`
  maupun `skip`.
- [ ] **Step 4:** Jalankan perintah yang sama. Hasil yang diharapkan: PASS. Jangan commit.

### Task 2: Kirim ulang hanya simpanan yang gagal

**Files:**
- Modify: `src/lib/practice/resume.ts`, `src/lib/practice/resume.test.ts`

**Interfaces — Produces:**
- `failedItemIds(results: ReadonlyArray<readonly [string, ItemSave]>): string[]` berisi id yang hasilnya
  `{ ok: false }`, dengan urutan yang sama.

- [ ] **Step 1: Tes**
  - `failedItemIds([["a", ok30], ["b", { ok: false }], ["c", { ok: false }]])` menghasilkan `["b","c"]`.
  - Kalau semuanya berhasil, hasilnya `[]`.
  - Setelah `b` dan `c` dikirim ulang dan berhasil (+20 dan +10 XP), `summarizeSaves` atas hasil `a` yang lama
    ditambah `b` dan `c` yang baru menghasilkan `xpGained: 60`. Bandingkan dengan perilaku sekarang: kalau semuanya
    dikirim ulang, `a` kembali dengan 0 XP dan totalnya jadi terlalu kecil.
- [ ] **Step 2:** FAIL, lalu **Step 3:** implementasikan, lalu **Step 4:** PASS
  (`npx vitest run src/lib/practice`).

### Task 3: Tampilan ujian — tombol Lewati, rangkuman, latihan huruf tersisa, progres terbaru

**Files:**
- Modify: `src/components/practice/practice-session.tsx`

**Interfaces — Consumes:** `canSkip`, `remainingIds`, `SKIP_AFTER_MISSES`, aksi `skip` dan `retry` (Task 1), serta
`failedItemIds` (Task 2).

- [ ] **Step 1: Progres terbaru.**
  - `PracticeSession` menyimpan `done: Set<string>` dari prop `doneIds`.
  - `ExamMode` menerima `onSaved(itemId)`, yang dipanggil saat simpanan sebuah soal berhasil (`ok: true`).
  - Tombol menu memakai `done.size`. Kalau `sublevel.completed`, atau `done.size === items.length`, labelnya "Ulangi
    ujian".
  - `examItemIds` memakai `done`.
- [ ] **Step 2: Progress bar.**
  - Jumlah soal yang sudah selesai sebelum ujian dihitung sekali saat ujian dimulai (`useState` awal).
  - Progress bar = (jumlah awal + jumlah soal yang sudah benar di ujian ini) / jumlah soal. Jadi progress bar tidak
    berubah saat `retry`.
- [ ] **Step 3: Tombol "Lewati dulu".**
  - Muncul kalau `canSkip(state)`, di layar rekam dan di layar hasil yang belum benar.
  - Gaya `btn.secondary`. Di bawahnya ada teks kecil "Huruf ini belum dihitung selesai."
  - `disabled` selama `reading.phase !== "idle"`.
  - Saat ditekan, dispatch `{ type: "skip" }`.
- [ ] **Step 4: Simpan.**
  - Fungsi `collect` dipakai di layar selesai dan di rangkuman.
  - Kalau `retry`, `collect` hanya mengirim ulang `failedItemIds` dari hasil yang sudah selesai (`Promise.all` atas
    entri `saves`), lalu meringkas semuanya.
  - Keadaan simpan (menyimpan, berhasil, gagal) ditampilkan sama di kedua layar.
- [ ] **Step 5: Rangkuman** (`state.phase === "summary"`):
  - **Judul:**
    - `Belum selesai: N huruf lagi`;
    - kalau `sublevel.completed`, judulnya `N huruf belum benar`.
  - Judul mendapat `tabIndex={-1}` dan fokus saat rangkuman muncul (`useEffect` dengan ref).
  - **Huruf tersisa** tampil dalam `font-arabic` besar, dengan `dir="rtl"`.
  - **Teks di bawahnya:**
    - selama menyimpan: "Menyimpan hasil…";
    - kalau gagal: pesan error dan tombol **Simpan lagi**;
    - kalau berhasil: "Yang sudah benar tersimpan. Bagian berikutnya terbuka setelah semua benar.";
    - kalau `sublevel.completed`: "Bagian ini tetap selesai, dan bintang lamamu tidak berkurang."
  - **Tombol:**
    - **Coba lagi** (`btn.primary`) dispatch `retry`;
    - **Latihan dulu** (`btn.secondary`) membuka mode Belajar yang hanya berisi huruf tersisa;
    - **Kembali ke daftar** berupa link ke `/belajar`.
  - Penyimpanan dimulai saat rangkuman pertama kali muncul, dengan pola yang sama seperti `finished`.
- [ ] **Step 6: Latihan huruf tersisa.**
  - State mode di `PracticeSession` menjadi `{ mode, only?: string[] }`.
  - `LearnMode` menerima item yang sudah difilter.
  - "Mulai ujian" dari sana me-mount `ExamMode` baru (beri `key` baru), sehingga hitungan mulai dari nol.
- [ ] **Step 7: Verifikasi.**
  - Jalankan `npm test`, `npx tsc --noEmit`, `npm run lint`, dan `npm run build`. Semuanya harus bersih.
  - Halaman ujian memerlukan login dan mikrofon, jadi uji tampilannya diserahkan ke user (lihat Task 4).

### Task 4: Serah terima
- [ ] **Siapkan daftar uji untuk user**, dengan akun dan mikrofon asli, di HP dan desktop:
  1. salah 3 kali, lalu tombol Lewati muncul;
  2. lewati soal itu, lalu rangkuman muncul;
  3. coba ketiga tombol di rangkuman;
  4. keluar lewat ✕, lalu pastikan angka di menu benar;
  5. matikan internet sebentar saat rangkuman, lalu tekan Simpan lagi.
- [ ] Jangan commit kecuali diminta.
