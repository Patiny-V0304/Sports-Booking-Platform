param(
    [string]$Adb = $(if ($env:ANDROID_HOME) { "$env:ANDROID_HOME\platform-tools\adb.exe" } else { "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" }),
    [switch]$Install,
    [switch]$Disconnect
)
$ErrorActionPreference = "Stop"
if (!(Test-Path $Adb)) { $Adb = "$PSScriptRoot\..\.local\android-sdk\platform-tools\adb.exe" }
if (!(Test-Path $Adb)) { $Adb = (Get-Command adb.exe).Source }
if ($Install) {
    if ($Disconnect) { throw "Choose -Install or -Disconnect." }
    & $Adb -d install -r "$PSScriptRoot\build\SanNha.apk"
    if ($LASTEXITCODE -ne 0) { throw "Unable to install San Nha. Check your device and signature." }
    return
}
if ($Disconnect) {
    & $Adb -d reverse --remove tcp:5173
} else {
    $config = Invoke-RestMethod -Uri 'http://127.0.0.1:8080/api/v1/payments/config' -TimeoutSec 5
    if (!$config.data) { throw "Check API Gateway and booking-service." }
    & $Adb -d reverse tcp:5173 tcp:8080
}
if ($LASTEXITCODE -ne 0) { throw "Connect one authorized Android device via USB and retry." }
