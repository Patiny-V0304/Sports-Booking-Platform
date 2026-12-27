param(
    [string]$Sdk = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME }
        elseif (Test-Path "$PSScriptRoot\..\.local\android-sdk\platforms\android-35\android.jar") { "$PSScriptRoot\..\.local\android-sdk" }
        else { "$env:LOCALAPPDATA\Android\Sdk" }),
    [string]$BuildTools = "$Sdk\build-tools\35.0.0",
    [string]$Platform = "$Sdk\platforms\android-35"
)
$ErrorActionPreference = "Stop"
function Invoke-AndroidTool {
    param([string]$Program)
    & $Program @args
    if ($LASTEXITCODE -ne 0) { throw "Failed ($LASTEXITCODE): $Program" }
}
$android = Join-Path $Platform android.jar
if (!(Test-Path $android) -or !(Test-Path "$BuildTools\aapt2.exe")) {
    throw "Install Android SDK Platform 35 and Build Tools 35.0.0, or specify -Platform and -BuildTools."
}
$java = Join-Path $env:JAVA_HOME bin
$work = Join-Path $PSScriptRoot build
$stage = Join-Path $work ([guid]::NewGuid().ToString("N"))
$web = Join-Path $stage web
$apk = Join-Path $work SanNha.apk
$key = Join-Path $work demo.keystore
New-Item -ItemType Directory -Force -Path "$stage\classes","$stage\dex" | Out-Null
Push-Location "$PSScriptRoot\..\frontend-web"
try {
    Invoke-AndroidTool node.exe node_modules/vite/bin/vite.js build --mode android --outDir $web
} finally { Pop-Location }

Invoke-AndroidTool "$BuildTools\aapt2.exe" compile --dir "$PSScriptRoot\res" -o "$stage\res.zip"
Invoke-AndroidTool "$BuildTools\aapt2.exe" link -o "$stage\app.apk" -I $android --manifest "$PSScriptRoot\AndroidManifest.xml" -A $web "$stage\res.zip"
Invoke-AndroidTool "$java\javac.exe" -encoding UTF-8 --release 11 -classpath $android -d "$stage\classes" "$PSScriptRoot\src\vn\sannha\mobile\MainActivity.java"
Invoke-AndroidTool "$java\jar.exe" cf "$stage\classes.jar" -C "$stage\classes" .
Invoke-AndroidTool "$java\java.exe" -cp "$BuildTools\lib\d8.jar" com.android.tools.r8.D8 --min-api 26 --lib $android --output "$stage\dex" "$stage\classes.jar"
Invoke-AndroidTool "$java\jar.exe" uf "$stage\app.apk" -C "$stage\dex" classes.dex
Invoke-AndroidTool "$BuildTools\zipalign.exe" -f 4 "$stage\app.apk" "$stage\aligned.apk"
# Local demonstration key only. Never distribute this key or use it for a store release.
if (!(Test-Path $key)) {
    Invoke-AndroidTool "$java\keytool.exe" -genkeypair -keystore $key -alias demo -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=San Nha Demo" -storepass android -keypass android
}
$signer = "$BuildTools\lib\apksigner.jar"
Invoke-AndroidTool "$java\java.exe" -jar $signer sign --ks $key --ks-pass pass:android --v4-signing-enabled false --out "$stage\SanNha.apk" "$stage\aligned.apk"
Invoke-AndroidTool "$java\java.exe" -jar $signer verify --verbose "$stage\SanNha.apk"
Copy-Item -LiteralPath "$stage\SanNha.apk" -Destination $apk
Write-Output "APK: $apk"
