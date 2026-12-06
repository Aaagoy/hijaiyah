# Renders diagram pages to PNG with headless Edge (2x scale).
# Usage: powershell -File render.ps1 name:width:height [name:width:height ...]
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$outDir = Join-Path (Split-Path -Parent $here) "gambar"
$prof = Join-Path $env:TEMP "bacaiqra-diagram-edge"
New-Item -ItemType Directory -Force $outDir | Out-Null
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public static class Trim {
  // Crops near-white borders, keeping a margin, so diagrams have no empty bands.
  public static void Run(string path, int margin) {
    Bitmap src;
    using (var tmp = new Bitmap(path)) { src = new Bitmap(tmp); }
    var rect = new Rectangle(0, 0, src.Width, src.Height);
    var data = src.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    var buf = new byte[data.Stride * src.Height];
    Marshal.Copy(data.Scan0, buf, 0, buf.Length);
    src.UnlockBits(data);
    int minX = src.Width, minY = src.Height, maxX = -1, maxY = -1;
    for (int y = 0; y < src.Height; y++) {
      int row = y * data.Stride;
      for (int x = 0; x < src.Width; x++) {
        int i = row + x * 4;
        if (buf[i] < 245 || buf[i + 1] < 245 || buf[i + 2] < 245) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) { src.Dispose(); return; }
    minX = Math.Max(0, minX - margin); minY = Math.Max(0, minY - margin);
    maxX = Math.Min(src.Width - 1, maxX + margin); maxY = Math.Min(src.Height - 1, maxY + margin);
    var crop = new Rectangle(minX, minY, maxX - minX + 1, maxY - minY + 1);
    using (var outBmp = src.Clone(crop, PixelFormat.Format24bppRgb)) {
      src.Dispose();
      outBmp.Save(path, ImageFormat.Png);
    }
  }
}
'@
foreach ($spec in $args) {
  $name, $w, $h = $spec.Split(":")
  $out = Join-Path $outDir "$name.png"
  $url = "file:///" + ((Join-Path $here "$name.html") -replace "\\", "/" -replace " ", "%20")
  $p = Start-Process -FilePath $edge -ArgumentList @("--headless=new", "--disable-gpu", "--hide-scrollbars", "--user-data-dir=`"$prof`"", "--force-device-scale-factor=3", "--window-size=$w,$h", "--virtual-time-budget=3000", "--screenshot=`"$out`"", "`"$url`"") -Wait -PassThru -NoNewWindow -RedirectStandardError (Join-Path $env:TEMP "edge-err.txt")
  [Trim]::Run($out, 30)
  $img = [System.Drawing.Image]::FromFile($out); $size = "{0}x{1}" -f $img.Width, $img.Height; $img.Dispose()
  "{0}: exit {1}, {2}" -f $name, $p.ExitCode, $size
}
