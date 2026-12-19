<#
.SYNOPSIS  Opens the local Tarantula console against the production API through an SSH tunnel.
.DESCRIPTION
    Reads the server read key from deploy\.env.prod without printing it. Opens an interactive SSH window if the
    tunnel is not already running. Use -ConsolePort 3001 to replace the usual local console after stopping it.
#>
param([int]$ConsolePort = 3101, [int]$TunnelPort = 5081)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$envFile = Join-Path $repo 'deploy\.env.prod'
$deployConfig = Join-Path $repo 'scripts\.env.deploy'
if (-not (Test-Path -LiteralPath $envFile)) { throw "Missing $envFile" }
if (-not (Test-Path -LiteralPath $deployConfig)) { throw "Missing $deployConfig" }
$key = ((Get-Content -LiteralPath $envFile | Where-Object { $_ -match '^PASTIL_READ_KEY=' }) -replace '^PASTIL_READ_KEY=', '').Trim()
if (-not $key) { throw 'PASTIL_READ_KEY not found in deploy\.env.prod' }
$hostLine = Get-Content -LiteralPath $deployConfig | Where-Object { $_ -match '^TARANTULA_DEPLOY_HOST=' } | Select-Object -First 1
$userLine = Get-Content -LiteralPath $deployConfig | Where-Object { $_ -match '^TARANTULA_DEPLOY_USER=' } | Select-Object -First 1
$serverHost = ($hostLine -split '=', 2)[1].Trim().Trim('"').Trim("'")
$serverUser = ($userLine -split '=', 2)[1].Trim().Trim('"').Trim("'")
if (-not $serverHost -or -not $serverUser) { throw 'Deploy host or user is missing in scripts\.env.deploy' }

$tunnel = Test-NetConnection -ComputerName 127.0.0.1 -Port $TunnelPort -WarningAction SilentlyContinue
if (-not $tunnel.TcpTestSucceeded) {
    # Opens the tunnel in its own window: type the server password THERE and leave that window open.
    Write-Host 'Opening the SSH tunnel in a new window. Type the server password in that window and leave it open.' -ForegroundColor Yellow
    Start-Process -FilePath 'ssh' -ArgumentList @('-N', '-o', 'ExitOnForwardFailure=yes', '-o', 'PreferredAuthentications=password', '-o', 'PubkeyAuthentication=no', '-L', "127.0.0.1:${TunnelPort}:127.0.0.1:5080", "${serverUser}@${serverHost}") -WindowStyle Normal
    $deadline = (Get-Date).AddSeconds(90)
    do {
        Start-Sleep -Seconds 2
        $tunnel = Test-NetConnection -ComputerName 127.0.0.1 -Port $TunnelPort -WarningAction SilentlyContinue
    } while (-not $tunnel.TcpTestSucceeded -and (Get-Date) -lt $deadline)
    if (-not $tunnel.TcpTestSucceeded) {
        Write-Host 'The tunnel did not come up within 90 seconds (wrong password?). Run the script again.' -ForegroundColor Red
        exit 1
    }
}

$env:NUXT_API_BASE = "http://127.0.0.1:$TunnelPort"
$env:NUXT_READ_KEY = $key
# The local console (:3100) is usually running from the same folder; Nuxt would refuse a second dev server.
$env:NUXT_IGNORE_LOCK = '1'
Set-Location (Join-Path $repo 'console')
Write-Host "Console on production data: http://localhost:$ConsolePort" -ForegroundColor Green
npm run dev -- --port $ConsolePort
