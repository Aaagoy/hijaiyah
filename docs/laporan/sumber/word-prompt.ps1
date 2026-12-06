# Dot-sourced by update-word.ps1. A hidden Word can open a prompt and then block every call.
# This watcher answers two known prompts, only in Word processes started through New-HiddenWord:
# "Word isn't your default program" (No, so no setting changes) and
# "The last time you opened ... it caused a serious error" (Yes, open the report anyway).
Add-Type @'
using System; using System.Text; using System.Threading; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class WordPrompt {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  public static int Dismissed;
  static HashSet<uint> pids = new HashSet<uint>();
  public static void Watch(int pid) { lock (pids) pids.Add((uint)pid); }
  static string Text(IntPtr h) { var s = new StringBuilder(1024); GetWindowText(h, s, 1024); return s.ToString(); }
  static void Scan() {
    EnumWindows((h, l) => {
      uint pid; GetWindowThreadProcessId(h, out pid);
      bool mine; lock (pids) mine = pids.Contains(pid);
      if (!mine || !IsWindowVisible(h)) return true;
      var cls = new StringBuilder(64); GetClassName(h, cls, 64);
      if (cls.ToString() != "#32770") return true;
      string answer = null; var buttons = new Dictionary<string, IntPtr>();
      EnumChildWindows(h, (c, l2) => {
        string t = Text(c);
        if (t.Contains("isn't your default program")) answer = "&No";
        if (t.Contains("it caused a serious error")) answer = "&Yes";
        buttons[t] = c;
        return true;
      }, IntPtr.Zero);
      if (answer != null && buttons.ContainsKey(answer)) { PostMessage(buttons[answer], 0x00F5, IntPtr.Zero, IntPtr.Zero); Dismissed++; }
      return true;
    }, IntPtr.Zero);
  }
  public static void Start() {
    var t = new Thread(() => { while (true) { try { Scan(); } catch { } Thread.Sleep(300); } });
    t.IsBackground = true; t.Start();
  }
}
'@
[WordPrompt]::Start()

# Starts Word with the watcher on its process. Returns the Word.Application object.
function New-HiddenWord {
  $before = @(Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
  $word = New-Object -ComObject Word.Application
  Get-Process WINWORD | Where-Object { $before -notcontains $_.Id } | ForEach-Object { [WordPrompt]::Watch($_.Id) }
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $word
}
