# Opens the generated report in Microsoft Word, updates every field (figure and table numbers,
# cross-references, table of contents, lists of figures and tables), saves it and exports a PDF.
# Usage: powershell -ExecutionPolicy Bypass -File update-word.ps1 [-Name Laporan-Revisi-TA-BacaIQRA.docx] [-DaftarPolos]
# -DaftarPolos: the lists of figures and tables lose the bold "Gambar 3.1" / "Tabel 2.1" labels they copy from
# the captions, so they look like the table of contents. Updating those lists again in Word brings the bold back.
# Close the report in Word first: Word runs hidden here and cannot answer a "file in use" prompt.
param([string]$Name = "Laporan-TA-BacaIQRA.docx", [switch]$DaftarPolos)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$dir = Split-Path -Parent $here
$docx = Join-Path $dir $Name
$pdf = [System.IO.Path]::ChangeExtension($docx, ".pdf")
# Word's lock file replaces the first two characters of the name with "~$".
if (Test-Path -LiteralPath (Join-Path $dir ("~`$" + $Name.Substring(2)))) {
  throw "$Name sedang terbuka di Word. Tutup dulu, lalu jalankan lagi."
}

. (Join-Path $here "word-prompt.ps1")
$word = New-HiddenWord
try {
  $doc = $word.Documents.Open($docx)
  if ($null -eq $doc -or -not $doc.Name) { throw "Word tidak dapat membuka $docx" }
  # Twice: the lists grow when filled, which moves the pages after them.
  for ($i = 1; $i -le 2; $i++) {
    $doc.Fields.Update() | Out-Null
    foreach ($t in $doc.TablesOfContents) { $t.Update() | Out-Null }
    foreach ($t in $doc.TablesOfFigures) { $t.Update() | Out-Null }
    $doc.Repaginate()
    "Pembaruan field ke-$i selesai"
  }
  if ($DaftarPolos) {
    foreach ($t in $doc.TablesOfFigures) { $t.Range.Font.Bold = 0 }
    "Label tebal di daftar gambar dan daftar tabel dihapus"
  }
  # Save to an explicit path (16 = default .docx format): Save() opens a hidden Save As dialog
  # when Word opened the file as a repaired copy.
  [object]$target = [string]$docx
  [object]$format = 16
  $doc.SaveAs2([ref]$target, [ref]$format)
  $doc.ExportAsFixedFormat($pdf, 17)
  "Selesai: $($doc.ComputeStatistics(2)) halaman"
  "DOCX: $docx"
  "PDF:  $pdf"
  $doc.Close([ref]0)
} finally {
  # 0 = do not save: never leave a hidden prompt behind.
  $word.Quit([ref]0)
  [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
