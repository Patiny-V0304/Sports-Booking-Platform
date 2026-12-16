param([switch]$Build)
$ErrorActionPreference = 'Stop'
$simulationRoot = Split-Path -Parent $PSScriptRoot
$simulationState = Join-Path $simulationRoot '.local/simulation'
$simulationServices = @(
    @{ Name = 'identity-service'; Port = 8081; Db = 'identity_db' },
    @{ Name = 'facility-service'; Port = 8082; Db = 'facility_db' },
    @{ Name = 'booking-service'; Port = 8083; Db = 'booking_db' },
    @{ Name = 'matchmaking-service'; Port = 8084; Db = 'matchmaking_db' },
    @{ Name = 'api-gateway'; Port = 8080; Db = $null }
)
# Do not replace any existing application, or start against an unknown database.
foreach ($service in $simulationServices) {
    $simulationProbe = [System.Net.Sockets.TcpClient]::new()
    try {
        $simulationProbe.Connect('127.0.0.1', $service.Port)
        throw "Port $($service.Port) is already in use. Stop the intended application before starting simulation."
    } catch [System.Net.Sockets.SocketException] {
        # Closed port, safe to start our own process.
    } finally { $simulationProbe.Dispose() }
}
New-Item -ItemType Directory -Path $simulationState -Force | Out-Null
Push-Location $simulationRoot
try {
    if ($Build) {
        # Source and API contracts changed since the previous packaged JARs. Tests were run separately.
        $simulationPreviousPreference = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        try {
            & mvn package '-DskipTests' *> (Join-Path $simulationState 'package.log')
            $simulationPackageExit = $LASTEXITCODE
        } finally { $ErrorActionPreference = $simulationPreviousPreference }
        if ($simulationPackageExit -ne 0) { Get-Content (Join-Path $simulationState 'package.log') -Tail 35; throw 'Backend packaging failed.' }
    }
    foreach ($service in $simulationServices) {
        $simulationJarPath = Join-Path $simulationRoot "$($service.Name)/target/$($service.Name)-1.0.0.jar"
        if (!(Test-Path -LiteralPath $simulationJarPath)) {
            throw 'Packaged JAR is missing. Run this script with -Build.'
        }
        $simulationInputs = @(Get-ChildItem -LiteralPath (Join-Path $simulationRoot "$($service.Name)/src/main") -Recurse -File)
        $simulationInputs += @(Get-ChildItem -LiteralPath (Join-Path $simulationRoot 'common-library/src/main') -Recurse -File)
        $simulationInputs += @(Get-Item -LiteralPath (Join-Path $simulationRoot 'pom.xml'), (Join-Path $simulationRoot "$($service.Name)/pom.xml"))
        $simulationJarTime = (Get-Item -LiteralPath $simulationJarPath).LastWriteTimeUtc
        if ($simulationInputs | Where-Object { $_.LastWriteTimeUtc -gt $simulationJarTime }) {
            throw "$($service.Name) JAR is older than its source. Re-run explicitly with -Build."
        }
    }
    $simulationPreviousPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        & docker compose -p sports-simulation -f compose.simulation.yml up -d --wait --wait-timeout 180
        $simulationDockerExit = $LASTEXITCODE
    } finally { $ErrorActionPreference = $simulationPreviousPreference }
    if ($simulationDockerExit -ne 0) { throw 'Simulation infrastructure did not become healthy.' }
    $simulationPreviousPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { $simulationJavaSettings = & java -XshowSettings:properties -version 2>&1 } finally { $ErrorActionPreference = $simulationPreviousPreference }
    $simulationJavaHomeLine = $simulationJavaSettings | ForEach-Object { "$_" } | Where-Object { $_ -match '^\s*java.home\s*=' } | Select-Object -First 1
    if (!$simulationJavaHomeLine) { throw 'Cannot determine the actual JDK path.' }
    $simulationJavaHome = ($simulationJavaHomeLine -replace '^\s*java.home\s*=\s*', '').Trim()
    $simulationJava = Join-Path $simulationJavaHome 'bin/java.exe'
    if (!(Test-Path -LiteralPath $simulationJava)) { throw 'Actual Java executable is missing.' }
    $simulationConfig = (Join-Path $PSScriptRoot 'simulation.yml').Replace('\', '/')
    $simulationProcesses = @()
    try {
        foreach ($service in $simulationServices) {
            $simulationJar = Join-Path $simulationRoot "$($service.Name)/target/$($service.Name)-1.0.0.jar"
            $simulationArguments = @('-Xms64m', '-Xmx256m', '-Duser.timezone=Asia/Ho_Chi_Minh', '-jar', "`"$simulationJar`"", '--spring.profiles.active=simulation', "`"--spring.config.additional-location=file:$simulationConfig`"", "--server.port=$($service.Port)")
            $simulationReceiver = (Join-Path $simulationState 'receiver.yml').Replace('\', '/')
            if ($service.Name -eq 'booking-service' -and (Test-Path -LiteralPath $simulationReceiver)) {
                $simulationArguments = @($simulationArguments | Where-Object { $_ -notlike '*--spring.config.additional-location=*' })
                $simulationArguments += "`"--spring.config.additional-location=file:$simulationConfig,file:$simulationReceiver`""
            }
            if ($service.Db) { $simulationArguments += "--spring.datasource.url=jdbc:postgresql://127.0.0.1:15432/$($service.Db)?sslmode=disable" }
            $simulationProcess = Start-Process -FilePath $simulationJava -ArgumentList $simulationArguments -WorkingDirectory $simulationRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $simulationState "$($service.Name).out.log") -RedirectStandardError (Join-Path $simulationState "$($service.Name).err.log") -PassThru
            $simulationProcesses += @{ Name = $service.Name; Id = $simulationProcess.Id; Jar = $simulationJar; Started = $simulationProcess.StartTime.ToUniversalTime().ToString('o') }
        }
    } finally { ConvertTo-Json -InputObject @($simulationProcesses) | Set-Content -LiteralPath (Join-Path $simulationState 'processes.json') -Encoding UTF8 }
    Write-Output 'Started isolated simulation services. Logs and owned process IDs are in .local/simulation.'
    Write-Output 'Wait for Gateway port 8080, then open http://127.0.0.1:5173 and sign in with simulation test accounts.'
} finally { Pop-Location }
