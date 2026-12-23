# 녹화용 Chrome 창을 찾고 화면 밖으로 옮기는 Windows 도우미. 사용자의 마우스·키보드는 건드리지 않는다.
#   win.ps1 find <pid>            그 프로세스의 보이는 최상위 창 목록(hwnd, pid, class, x,y,w,h, 제목, visible)
#   win.ps1 findall <pid>         숨은 창까지 포함한 목록
#   win.ps1 info <hwnd>           창 하나의 정보
#   win.ps1 fg                    지금 포커스를 가진 창
#   win.ps1 move <hwnd> r<x>,<y>,<w>,<h>   활성화하지 않고 옮긴다(앞의 r은 음수 좌표가 옵션으로 읽히지 않게 붙인다)
#   win.ps1 vscreen               모든 모니터를 합친 가상 화면 범위 x,y,w,h
#   win.ps1 paintactive <hwnd>    포커스는 옮기지 않고 창 테두리·탭 줄만 활성 창 색으로 그리게 한다(WM_NCACTIVATE)
#   win.ps1 shownoactivate <hwnd> 숨겨 둔 창을 활성화하지 않고 보이게 한다(SW_SHOWNOACTIVATE)
#   win.ps1 toolwindow <hwnd>     작업 표시줄·Alt+Tab에 나오지 않게 한다(WS_EX_TOOLWINDOW). 문서대로 숨긴 상태에서 바꾼다
#   win.ps1 guard <pid>           녹화가 끝날 때까지 실행. 그 프로세스의 창이 포커스를 가져가면 바로 직전 창에 돌려주고 상태 변화를 기록한다
param([string]$cmd, [string]$a1, [string]$a2)
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class Tab16Win {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint f);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, IntPtr w, IntPtr l, uint flags, uint timeout, out IntPtr result);
  [DllImport("user32.dll")] public static extern IntPtr GetWindowLongPtr(IntPtr h, int i);
  [DllImport("user32.dll")] public static extern IntPtr SetWindowLongPtr(IntPtr h, int i, IntPtr v);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  public static string Info(IntPtr h) {
    var c = new StringBuilder(256); GetClassName(h, c, 256);
    var t = new StringBuilder(512); GetWindowText(h, t, 512);
    RECT r; GetWindowRect(h, out r); uint pid; GetWindowThreadProcessId(h, out pid);
    long ex = GetWindowLongPtr(h, -20).ToInt64();
    return h.ToInt64() + "\t" + pid + "\t" + c + "\t" + r.L + "," + r.T + "," + (r.R - r.L) + "," + (r.B - r.T) + "\t" + t + "\t" + (IsWindowVisible(h) ? "visible" : "hidden") + "\t" + ((ex & 0x80) != 0 ? "tool" : "app");
  }
  public static List<string> Find(uint want, bool all) {
    var list = new List<string>();
    EnumWindows((h, l) => {
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (pid == want && (all || IsWindowVisible(h))) list.Add(Info(h));
      return true;
    }, IntPtr.Zero);
    return list;
  }
}
"@
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
# SWP_NOZORDER 0x4 | SWP_NOACTIVATE 0x10 | SWP_NOOWNERZORDER 0x200
$flags = [uint32](0x4 -bor 0x10 -bor 0x200)
switch ($cmd) {
  'find' { [Tab16Win]::Find([uint32]$a1, $false) | ForEach-Object { $_ } }
  'findall' { [Tab16Win]::Find([uint32]$a1, $true) | ForEach-Object { $_ } }
  'info' { [Tab16Win]::Info([IntPtr][int64]$a1) }
  'fg' { [Tab16Win]::Info([Tab16Win]::GetForegroundWindow()) }
  'move' {
    $v = [int[]]($a2.TrimStart('r') -split ',')
    [void][Tab16Win]::SetWindowPos([IntPtr][int64]$a1, [IntPtr]::Zero, $v[0], $v[1], $v[2], $v[3], $flags)
    [Tab16Win]::Info([IntPtr][int64]$a1)
  }
  'paintactive' {
    $r = [IntPtr]::Zero
    [void][Tab16Win]::SendMessageTimeout([IntPtr][int64]$a1, 0x86, [IntPtr]1, [IntPtr]::Zero, 2, 2000, [ref]$r)
    [Tab16Win]::Info([IntPtr][int64]$a1)
  }
  'shownoactivate' { [void][Tab16Win]::ShowWindow([IntPtr][int64]$a1, 4); [Tab16Win]::Info([IntPtr][int64]$a1) }
  'toolwindow' {
    $h = [IntPtr][int64]$a1
    if ([Tab16Win]::IsWindowVisible($h)) { [void][Tab16Win]::ShowWindow($h, 0) }
    # GWL_EXSTYLE -20: WS_EX_TOOLWINDOW 0x80을 켜고 WS_EX_APPWINDOW 0x40000을 끈다
    $ex = [Tab16Win]::GetWindowLongPtr($h, -20).ToInt64()
    [void][Tab16Win]::SetWindowLongPtr($h, -20, [IntPtr](($ex -bor 0x80) -band (-bnot 0x40000)))
    [Tab16Win]::Info($h)
  }
  'guard' {
    # 상태가 바뀔 때만 한 줄씩 남긴다: stolen(포커스를 가져감, 되돌리기 성공 여부), released(포커스가 떠남, 지속 ms)
    $want = [uint32]$a1
    $last = [Tab16Win]::GetForegroundWindow()
    $since = $null
    while ($true) {
      $fg = [Tab16Win]::GetForegroundWindow()
      [uint32]$fpid = 0
      [void][Tab16Win]::GetWindowThreadProcessId($fg, [ref]$fpid)
      if ($fpid -eq $want) {
        $ok = [Tab16Win]::SetForegroundWindow($last)
        if ($null -eq $since) {
          $since = Get-Date
          "$(Get-Date -Format o)`tstolen`t$ok`t$([Tab16Win]::Info($last))"
        }
      } else {
        if ($null -ne $since) {
          "$(Get-Date -Format o)`treleased`t$([int]((Get-Date) - $since).TotalMilliseconds)`t$([Tab16Win]::Info($fg))"
          $since = $null
        }
        if ($fg -ne [IntPtr]::Zero) { $last = $fg }
      }
      Start-Sleep -Milliseconds 50
    }
  }
  'vscreen' { $b = [System.Windows.Forms.SystemInformation]::VirtualScreen; "$($b.X),$($b.Y),$($b.Width),$($b.Height)" }
}
