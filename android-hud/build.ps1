$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Tools = Join-Path (Split-Path -Parent $Root) "tools"
$Jdk = Join-Path $Tools "jdk17"
$Sdk = Join-Path $Tools "android-sdk"
$BuildTools = Join-Path $Sdk "build-tools\34.0.0"
$AndroidJar = Join-Path $Sdk "platforms\android-34\android.jar"

$Javac = Join-Path $Jdk "bin\javac.exe"
$Keytool = Join-Path $Jdk "bin\keytool.exe"
$Aapt2 = Join-Path $BuildTools "aapt2.exe"
$D8 = Join-Path $BuildTools "d8.bat"
$ZipAlign = Join-Path $BuildTools "zipalign.exe"
$ApkSigner = Join-Path $BuildTools "apksigner.bat"

$env:JAVA_HOME = $Jdk
$env:PATH = "$Jdk\bin;$env:PATH"

$Build = Join-Path $Root "build"
if (Test-Path $Build) { Remove-Item $Build -Recurse -Force }
$Gen = Join-Path $Build "gen"
$Obj = Join-Path $Build "obj"
$ResFlat = Join-Path $Build "res-flat"
$Dex = Join-Path $Build "dex"
New-Item -ItemType Directory -Force -Path $Gen, $Obj, $ResFlat, $Dex | Out-Null

Write-Host "[1/6] Compiling resources with aapt2..."
& $Aapt2 compile --dir (Join-Path $Root "res") -o (Join-Path $ResFlat "res.zip")
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed" }

Write-Host "[2/6] Linking resources and generating R.java..."
$UnalignedApk = Join-Path $Build "app-unaligned.apk"
& $Aapt2 link `
    -o $UnalignedApk `
    -I $AndroidJar `
    --manifest (Join-Path $Root "AndroidManifest.xml") `
    --java $Gen `
    --min-sdk-version 28 `
    --target-sdk-version 34 `
    (Join-Path $ResFlat "res.zip")
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed" }

Write-Host "[3/6] Compiling Java sources..."
$JavaFiles = @(Get-ChildItem -Path (Join-Path $Root "src"), $Gen -Filter "*.java" -Recurse | ForEach-Object { $_.FullName })
& $Javac -encoding UTF-8 -source 11 -target 11 -classpath $AndroidJar -d $Obj $JavaFiles
if ($LASTEXITCODE -ne 0) { throw "javac failed" }

Write-Host "[4/6] Converting bytecode to classes.dex with d8..."
$ClassFiles = @(Get-ChildItem -Path $Obj -Filter "*.class" -Recurse | ForEach-Object { $_.FullName })
& $D8 --min-api 28 --lib $AndroidJar --output $Dex $ClassFiles
if ($LASTEXITCODE -ne 0) { throw "d8 failed" }

Write-Host "[5/6] Adding classes.dex and aligning APK..."
Push-Location $Dex
& (Join-Path $Jdk "bin\jar.exe") uf $UnalignedApk "classes.dex"
Pop-Location
if ($LASTEXITCODE -ne 0) { throw "jar uf failed" }

$AlignedApk = Join-Path $Build "app-aligned.apk"
& $ZipAlign -f 4 $UnalignedApk $AlignedApk
if ($LASTEXITCODE -ne 0) { throw "zipalign failed" }

Write-Host "[6/6] Signing APK (v2/v3)..."
$Keystore = Join-Path $Root "debug.keystore"
if (-not (Test-Path $Keystore)) {
    & $Keytool -genkeypair -v -keystore $Keystore -storepass android -alias hudkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=GTA6Hud,O=Local,C=CN"
    if ($LASTEXITCODE -ne 0) { throw "keytool failed" }
}
$FinalApk = Join-Path $Root "gta6-hud-overlay.apk"
& $ApkSigner sign --ks $Keystore --ks-pass pass:android --key-pass pass:android --ks-key-alias hudkey --out $FinalApk $AlignedApk
if ($LASTEXITCODE -ne 0) { throw "apksigner failed" }

Write-Host "BUILD_OK: $FinalApk ($([math]::Round((Get-Item $FinalApk).Length / 1KB, 1)) KB)"
