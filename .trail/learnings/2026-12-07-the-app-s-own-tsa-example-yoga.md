---
title: "The app's own Tsa example recording is always judged wrong by the recognizer"
author: Yoga
date: 2026-12-07
branch: main
cost: { minutes: 50, tokens: 709623 }
id: l-24bd3c24
scope: repo
status: active
src: agent
touches:
  - src/app/page.tsx
  - docs/laporan/sumber/build-laporan.mjs
  - docs/laporan/sumber/update-word.ps1
  - docs/laporan/sumber/isi-revisi/00-depan.txt
  - docs/laporan/sumber/isi-revisi/01-bab1.txt
  - docs/laporan/sumber/isi-revisi/02-bab2.txt
  - docs/laporan/sumber/isi-revisi/03-bab3.txt
  - docs/laporan/sumber/isi-revisi/04-bab4.txt
  - docs/laporan/sumber/isi-revisi/05-bab5.txt
  - docs/laporan/sumber/isi-revisi/07-lampiran.txt
---

## Decided
Treat this as a recognition/threshold problem, not a clipping problem. It is reported in the revised report (Pembahasan and Saran) as evidence that ACCEPT_SCORE still needs tuning.
When the user asks to revise the final-year report again, the result goes in a new file with a new name, built from its own copy of the text sources. Earlier versions are never overwritten, because the user keeps them and edits the original by hand. "Buat judul baru" meant a new file name, not a new report title: the title on the cover stays the same.

In the code:
- docs/laporan/sumber/isi/ → Laporan-TA-BacaIQRA.docx (`npm run build`). The user also edits this file by hand.
- isi-revisi/ → Laporan-Revisi-TA-BacaIQRA (`npm run build:revisi`, 42 pages).
- isi-revisi-lagi/ → Laporan-Revisi-Lagi-TA-BacaIQRA (`npm run build:revisi-lagi`, 32 pages; the body ends on page 29).
- Builder options: `--isi`, `--out`, `--sampul-ringkas`, `--daftar-polos` (with `update-word.ps1 -DaftarPolos`).

## Tried and ruled out
- Re-cutting the Tsa example with a longer lead-in (starts at 2.95 s and 3.03 s instead of the original short segment) did not help: every version is still "Belum tepat" with no heard reading named (the winner falls under the acceptance floor).
- Playing the recording through a fake microphone over a faint noise bed gives correct results for Alif, Ba, Ta and Jim, so the test setup is not the cause.
- Overwriting the existing revision: rejected, because the user wants every version kept.
- Changing the report title: rejected, because the user meant the file name.

## Watch out
- With only the example recordings, the guest exam for the first section (ا ب ت ث ج) can never be finished, so the "Bagian selesai!" screen cannot be shown from that section.
- Check Tsa (and other letters with similar sounds) first when tuning ACCEPT_SCORE from the attempts table, and listen to the Tsa recording itself.

In the code: content/audio/huruf-tsa.m4a, src/lib/recognition/scoring.ts (ACCEPT_SCORE = -3), sublevel huruf-1.
- Lampiran 2–4 (dokumentasi, lembar bimbingan, riwayat hidup) are placeholders, one page each. They were kept in the 32-page version because a final-year report usually requires them.
- Updating the lists of figures and tables in Word brings back the bold labels; rebuild instead.
