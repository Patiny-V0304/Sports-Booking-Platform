$ErrorActionPreference = 'Stop'
$simulationRoot = Split-Path -Parent $PSScriptRoot
$simulationStateFile = Join-Path $simulationRoot '.local/simulation/processes.json'
if (Test-Path -LiteralPath $simulationStateFile) {
    $simulationRunningProcesses = @(Get-CimInstance Win32_Process -Filter "Name = 'java.exe'")
    $simulationRecords = Get-Content -LiteralPath $simulationStateFile -Raw | ConvertFrom-Json
    foreach ($owned in $simulationRecords) {
        $simulationJar = [System.IO.Path]::GetFullPath($owned.Jar)
        if (!$simulationJar.StartsWith($simulationRoot + '\', [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Process record is outside this workspace.' }
        # Oracle's javapath launcher may create a child JVM with a different PID.
        foreach ($simulationProcess in $simulationRunningProcesses) {
            $simulationCommand = $simulationProcess.CommandLine
            if ($simulationCommand -and $simulationCommand.Contains($simulationJar) -and $simulationCommand.Contains('--spring.profiles.active=simulation')) {
                Stop-Process -Id ([int]$simulationProcess.ProcessId)
                Write-Output "Stopped $($owned.Name)."
            }
        }
    }
}
Push-Location $simulationRoot
try {
    $simulationPreviousPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        & docker compose -p sports-simulation -f compose.simulation.yml stop
        $simulationDockerExit = $LASTEXITCODE
    } finally { $ErrorActionPreference = $simulationPreviousPreference }
    if ($simulationDockerExit -ne 0) { throw 'Could not stop simulation infrastructure.' }
    Write-Output 'Simulation stopped. Its database volume is preserved.'
} finally { Pop-Location }
