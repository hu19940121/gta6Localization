param(
    [Parameter(Position = 0)]
    [ValidateSet("start", "demo", "reload", "stop", "status")]
    [string]$Action = "start",
    [string]$TvIp = "192.168.6.164",
    [int]$Port = 0
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Adb = Join-Path $ProjectRoot "tools\platform-tools\adb.exe"
if (-not (Test-Path $Adb)) {
    throw "ADB not found at $Adb"
}

if ($Port -le 0) {
    $Port = 18765
    $settingsPath = Join-Path $ProjectRoot "user_settings.json"
    if (Test-Path $settingsPath) {
        try {
            $cfg = Get-Content -Raw $settingsPath | ConvertFrom-Json
            if ($cfg.port) { $Port = [int]$cfg.port }
        } catch {}
    }
}

function Get-LanIp {
    try {
        $sock = New-Object System.Net.Sockets.Socket([System.Net.Sockets.AddressFamily]::InterNetwork, [System.Net.Sockets.SocketType]::Dgram, [System.Net.Sockets.ProtocolType]::Udp)
        $sock.Connect("8.8.8.8", 80)
        $ip = ([System.Net.IPEndPoint]$sock.LocalEndPoint).Address.ToString()
        $sock.Close()
        return $ip
    } catch {
        return "127.0.0.1"
    }
}

$Target = "${TvIp}:5555"
& $Adb connect $Target | Out-Null

switch ($Action) {
    "start" {
        $lan = Get-LanIp
        $url = "http://${lan}:${Port}/?theme=transparent"
        Write-Host "[TV HUD] Starting live overlay -> $url"
        & $Adb -s $Target shell "am start-foreground-service -n com.gta6loc.hud/.HudOverlayService --es url '$url'"
    }
    "demo" {
        $lan = Get-LanIp
        $url = "http://${lan}:${Port}/?theme=transparent&demo=1"
        Write-Host "[TV HUD] Starting demo overlay -> $url"
        & $Adb -s $Target shell "am start-foreground-service -n com.gta6loc.hud/.HudOverlayService --es url '$url'"
    }
    "reload" {
        Write-Host "[TV HUD] Reloading overlay WebView..."
        & $Adb -s $Target shell "am start-foreground-service -n com.gta6loc.hud/.HudOverlayService -a com.gta6loc.hud.ACTION_RELOAD"
    }
    "stop" {
        Write-Host "[TV HUD] Stopping overlay service..."
        & $Adb -s $Target shell "am stopservice -n com.gta6loc.hud/.HudOverlayService"
    }
    "status" {
        & $Adb -s $Target shell "dumpsys SurfaceFlinger --list | grep -E 'Gta6SubtitleHud|ExternalSourceActivity'"
    }
}
