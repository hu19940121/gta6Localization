param(
    [string]$RepoDir = ""
)

$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
if (-not $RepoDir) { $RepoDir = $env:VEYRA_REPO_DIR }
if (-not $RepoDir) {
    $RepoDir = Join-Path (Split-Path -Parent $ProjectRoot) "Veyra-LocalizationPlus"
}

$RepoGamesub = Join-Path $RepoDir "scripts\gamesub\python\gamesub"
$TargetGamesub = Join-Path $ProjectRoot "src\gamesub"

if (-not (Test-Path $RepoGamesub)) {
    throw "Source repo not found: $RepoGamesub`nPass -RepoDir <path-to-Veyra-LocalizationPlus> or set `$env:VEYRA_REPO_DIR."
}
New-Item -ItemType Directory -Force -Path (Join-Path $TargetGamesub "vendor") | Out-Null

Get-ChildItem $RepoGamesub -Filter "*.py" | Copy-Item -Destination $TargetGamesub -Force
Copy-Item (Join-Path $RepoGamesub "vendor\*") (Join-Path $TargetGamesub "vendor") -Recurse -Force

foreach ($cache in @((Join-Path $TargetGamesub "__pycache__"), (Join-Path $TargetGamesub "vendor\__pycache__"))) {
    if (Test-Path $cache) { Remove-Item $cache -Recurse -Force }
}

$pyCount = (Get-ChildItem $TargetGamesub -Filter "*.py").Count
Write-Host "Synced $pyCount Python modules from $RepoGamesub -> $TargetGamesub"
