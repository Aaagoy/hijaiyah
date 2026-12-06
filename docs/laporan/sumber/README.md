# Sumber Laporan Tugas Akhir BacaIQRA

Folder ini membangun `docs/laporan/Laporan-TA-BacaIQRA.docx` dan `.pdf`.

- `isi/*.txt`: isi laporan per bab. Format penulisannya dijelaskan di bagian atas `build-laporan.mjs`.
- `diagram/*.html`: sumber diagram. `diagram/render.ps1` merendernya ke `gambar/*.png` dengan Microsoft Edge.
- `build-laporan.mjs`: membuat DOCX (gaya, nomor halaman, keterangan gambar dan tabel, field daftar isi).
- `update-word.ps1`: membuka DOCX di Microsoft Word, memperbarui semua field (daftar isi, daftar gambar,
  daftar tabel, nomor, rujukan silang), menyimpan, lalu mengekspor PDF. Membutuhkan Word di Windows.

## Membangun ulang

Tutup laporan di Word terlebih dahulu, lalu jalankan dari folder ini:

```powershell
npm install
npm run build
```

## Tangkapan layar

Simpan tangkapan layar dengan nama dari `docs/laporan/checklist-screenshot-blackbox.md`
(misalnya `01-landing.png`, PNG atau JPG) di salah satu folder berikut:

- `docs/laporan/screenshot/`
- `PELATIHAN FSD/laporan-ta/screenshot/` (di luar repositori)

Logo untuk sampul disimpan sebagai `logo.png` di folder yang sama. Gambar yang belum ada tampil sebagai kotak
`[SCREENSHOT BELUM TERSEDIA: nama.png]`. Setelah menambah gambar, jalankan `npm run build` lagi.
