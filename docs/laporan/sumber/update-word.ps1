# Opens the generated report in Microsoft Word, updates every field (figure and table numbers,
# cross-references, table of contents, lists of figures and tables), saves it and exports a PDF.
# Usage: powershell -ExecutionPolicy Bypass -File update-word.ps1
# Close the report in Word first: Word runs hidden here and cannot answer a "file in use" prompt.
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$dir = Split-Path -Parent $here
$docx = Join-Path $dir "Laporan-TA-BacaIQRA.docx"
$pdf = [System.IO.Path]::ChangeExtension($docx, ".pdf")
if (Test-Path -LiteralPath (Join-Path $dir "~`$poran-TA-BacaIQRA.docx")) {
  throw "Laporan-TA-BacaIQRA.docx sedang terbuka di Word. Tutup dulu, lalu jalankan lagi."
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
