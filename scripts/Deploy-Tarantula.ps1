<#
.SYNOPSIS
    One-command deploy of the Tarantula ingest API (+ ClickHouse) to the Pastil server.

.DESCRIPTION
    Same pattern as Pastil's other deploy scripts (PuTTY pscp/plink, DPAPI-saved SSH password), so it also runs from
    Pastil Deploy. The server is small and shared, so the image is built HERE and shipped as an archive.

    Local:   1. docker build -t tarantula-api:latest .
             2. docker save + gzip -> deploy\tarantula-api.tar.gz
    Upload:  3. compose file, ClickHouse low-memory config, image archive
             4. deploy\.env.prod ONLY when the server has none (or with -ForceEnv); line endings are normalised to LF
    Remote:  5. docker load, docker compose up -d --no-build, wait for ClickHouse + API
             6. checks: no stray CR in secrets, /v1/live answers, memory left

    Connection settings: scripts\.env.deploy (gitignored). The SSH password is prompted, or saved once with -SaveCredential.
    The reverse proxy (nginx + certificate for t.pastil.pet) is NOT touched by this script.

.PARAMETER SkipBuild   Reuse the last built archive.
.PARAMETER Service     api or console for an independent deploy; all preserves the combined CLI workflow.
.PARAMETER ForceEnv    Overwrite the server's .env.prod with the local one (new keys!). Needed only after New-Keys.ps1.
.PARAMETER SaveCredential / ClearCredential   Manage the DPAPI-encrypted SSH password.
#>
param(
    [string]$ServerHost,
    [string]$ServerUser,
    [string]$RemoteDir,
    [switch]$SkipBuild,
    [switch]$ForceEnv,
    [switch]$SaveCredential,
    [switch]$ClearCredential,
    [switch]$ServerApiTunnel,
    [switch]$RemoteConsoleBuild,
    [string]$ConsoleNodeImage,
    [ValidateSet('api', 'console', 'all')]
    [string]$Service = 'all'
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'TarantulaSecurity.ps1')
. (Join-Path $PSScriptRoot 'TarantulaDeployPlan.ps1')
. (Join-Path $PSScriptRoot 'TarantulaRemoteBuild.ps1')
if ($RemoteConsoleBuild -and ($Service -ne 'console' -or $SkipBuild -or $ForceEnv -or $ServerApiTunnel -or $SaveCredential -or $ClearCredential)) { throw 'RemoteConsoleBuild requires Service console and cannot reuse archives or replace runtime secrets.' }
$plan = Get-TarantulaDeployPlan -Service $Service

$Root       = Split-Path -Parent $PSScriptRoot
$DeployDir  = Join-Path $Root 'deploy'
$ConfigPath = Join-Path $PSScriptRoot '.env.deploy'
$CredPath   = Join-Path $PSScriptRoot '.deploy-credential.xml'
# Separate artifacts prevent an earlier upload/scanner/failed process from locking this run.
$archiveRunId = [guid]::NewGuid().ToString('N')
$ArchiveName = if ($RemoteConsoleBuild) { 'tarantula-console-source.tar.gz' } elseif ($SkipBuild) { "$($plan.ArchiveBase).tar.gz" } else { "$($plan.ArchiveBase)-$archiveRunId.tar.gz" }
$Archive    = Join-Path $DeployDir $ArchiveName
$ImageTar   = Join-Path $DeployDir "$($plan.ArchiveBase)-$archiveRunId.tar"

$script:StepIndex = 0

function Write-Step { param([string]$Message) $script:StepIndex++; Write-Host ''; Write-Host ("[{0}] {1}" -f $script:StepIndex, $Message) -ForegroundColor Cyan }
function Write-Ok   { param([string]$Message) Write-Host ("    OK  {0}" -f $Message) -ForegroundColor Green }
function Write-Warn { param([string]$Message) Write-Host ("    !!  {0}" -f $Message) -ForegroundColor Yellow }
function Stop-WithError { param([string]$Message) Write-Host ''; Write-Host ("  FAILED: {0}" -f $Message) -ForegroundColor Red; exit 1 }

function Invoke-NativeCapture {
    param([string]$Exe, [string[]]$Arguments)
    $ErrorActionPreference = 'SilentlyContinue'
    $output = & $Exe @Arguments 2>&1
    [pscustomobject]@{ ExitCode = $LASTEXITCODE; Text = ($output | Out-String) }
}

function Invoke-NativeStreaming {
    param([string]$Exe, [string[]]$Arguments)
    $ErrorActionPreference = 'Continue'
    & $Exe @Arguments 2>&1 | ForEach-Object {
        if ($_ -is [System.Management.Automation.ErrorRecord]) { Write-Host $_.Exception.Message } else { Write-Host $_ }
    }
    return $LASTEXITCODE
}

function Resolve-Executable {
    param([string]$Name, [string[]]$Fallbacks)
    $command = Get-Command $Name -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    foreach ($candidate in $Fallbacks) { if (Test-Path -LiteralPath $candidate) { return $candidate } }
    return $null
}

if ($ClearCredential) {
    if (Test-Path -LiteralPath $CredPath) { Remove-Item -LiteralPath $CredPath -Force; Write-Host 'Stored deploy credential removed.' -ForegroundColor Green }
    else { Write-Host 'No stored credential to remove.' -ForegroundColor Yellow }
    exit 0
}

# --- configuration ----------------------------------------------------------
$config = @{}
if (Test-Path -LiteralPath $ConfigPath) {
    foreach ($line in (Get-Content -LiteralPath $ConfigPath)) {
        $t = $line.Trim()
        if (-not $t -or $t.StartsWith('#')) { continue }
        $i = $t.IndexOf('=')
        if ($i -le 0) { continue }
        $config[$t.Substring(0, $i).Trim()] = $t.Substring($i + 1).Trim().Trim('"').Trim("'")
    }
}
if (-not $ServerHost) { $ServerHost = $config['TARANTULA_DEPLOY_HOST'] }
if (-not $ServerUser) { $ServerUser = $config['TARANTULA_DEPLOY_USER'] }
if (-not $RemoteDir)  { $RemoteDir  = $config['TARANTULA_DEPLOY_REMOTE_DIR'] }
if ($plan.BuildConsole) {
    if (-not $ConsoleNodeImage) { $ConsoleNodeImage = $config['TARANTULA_NODE_IMAGE'] }
    try { $ConsoleNodeImage = Resolve-TarantulaConsoleNodeImage -Image $ConsoleNodeImage }
    catch { Stop-WithError $_.Exception.Message }
}
if (-not $ServerUser) { $ServerUser = 'root' }
if (-not $RemoteDir)  { $RemoteDir  = '/root/tarantula' }
if (-not $ServerHost) {
    Write-Host "  No server host. Create $ConfigPath with TARANTULA_DEPLOY_HOST=<ip> (gitignored), or pass -ServerHost." -ForegroundColor Yellow
    exit 1
}

Write-Host ''
Write-Host '  Tarantula deploy' -ForegroundColor White
Write-Host ("  service: {0}" -f $Service) -ForegroundColor White
Write-Host ("  target: {0}@{1}:{2}" -f $ServerUser, $ServerHost, $RemoteDir) -ForegroundColor DarkGray

# --- prerequisites ----------------------------------------------------------
Write-Step 'Checking prerequisites'
$dockerExe = Resolve-Executable -Name 'docker' -Fallbacks @('C:\Program Files\Docker\Docker\resources\bin\docker.exe')
$tarExe    = Resolve-Executable -Name 'tar'    -Fallbacks @("$env:SystemRoot\System32\tar.exe")
$pscpExe   = Resolve-Executable -Name 'pscp'   -Fallbacks @('C:\Program Files\PuTTY\pscp.exe')
$plinkExe  = Resolve-Executable -Name 'plink'  -Fallbacks @('C:\Program Files\PuTTY\plink.exe')
if (-not $dockerExe) { Stop-WithError 'docker not found. Start Docker Desktop.' }
if (-not $tarExe)    { Stop-WithError 'tar not found (expected in Windows System32).' }
if (-not $pscpExe)   { Stop-WithError 'pscp not found. Install PuTTY (https://www.putty.org).' }
if (-not $plinkExe)  { Stop-WithError 'plink not found. Install PuTTY (https://www.putty.org).' }
Write-Ok 'docker, tar, pscp, plink available'

# --- credential -------------------------------------------------------------
if ($SkipBuild) {
    # Only completed archives of the selected service; never a .partial or another service.
    # Retain support for the legacy fixed archive name.
    $archivePattern = '^' + [regex]::Escape($plan.ArchiveBase) + '(?:-[a-f0-9]{32})?\.tar\.gz$'
    $cachedArchive = Get-ChildItem -LiteralPath $DeployDir -File -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -match $archivePattern -and $_.Length -gt 0 } |
        Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
    if ($cachedArchive) {
        $ArchiveName = $cachedArchive.Name
        $Archive = $cachedArchive.FullName
    }
    $freshness = Get-TarantulaArchiveFreshness -Root $Root -Archive $Archive -Service $Service
    if (-not $freshness.Fresh) {
        Stop-WithError "The $Service archive is missing or older than source '$($freshness.LatestSource)'. Turn off Skip Build and deploy again. No upload was performed."
    }
    Write-Ok "Skip Build archive is current for $Service"
}
Write-Step 'Resolving SSH credential'
$securePassword = $null
if ($SaveCredential) {
    $securePassword = Read-Host -Prompt "  SSH password for $ServerUser@$ServerHost" -AsSecureString
    $securePassword | ConvertFrom-SecureString | Set-Content -LiteralPath $CredPath -Encoding utf8
    Write-Ok "Credential saved (DPAPI-encrypted) to $CredPath"
    exit 0
} elseif (Test-Path -LiteralPath $CredPath) {
    try {
        $securePassword = (Get-Content -LiteralPath $CredPath -Raw).Trim() | ConvertTo-SecureString -ErrorAction Stop
        Write-Ok 'Using stored credential'
    } catch { Write-Warn 'Stored credential could not be decrypted. Prompting instead.' }
}
if (-not $securePassword) {
    if ([Console]::IsInputRedirected) {
        Stop-WithError 'No usable stored SSH credential and no console to type it in. Click the key icon on the Tarantula card in Pastil Deploy to save the password, then run again.'
    }
    $securePassword = Read-Host -Prompt "  SSH password for $ServerUser@$ServerHost" -AsSecureString
}

$pwFile = Join-Path ([System.IO.Path]::GetTempPath()) ("tarantula-{0}.tmp" -f ([guid]::NewGuid().ToString('N')))
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    [System.IO.File]::WriteAllText($pwFile, [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr), (New-Object System.Text.UTF8Encoding($false)))
} finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }

$tmpEnv = $null
$tmpRemote = $null
function Remove-Temp {
    if (Test-Path -LiteralPath $pwFile) {
        try { [System.IO.File]::WriteAllText($pwFile, ('0' * 256)) } catch { }
        Remove-Item -LiteralPath $pwFile -Force -ErrorAction SilentlyContinue
    }
    if ($tmpEnv -and (Test-Path -LiteralPath $tmpEnv)) { Remove-Item -LiteralPath $tmpEnv -Force -ErrorAction SilentlyContinue }
    if ($tmpRemote -and (Test-Path -LiteralPath $tmpRemote)) { Remove-Item -LiteralPath $tmpRemote -Force -ErrorAction SilentlyContinue }
}

try {
    if ($ServerApiTunnel) {
        # Connection-only mode. No archive/build/upload/remote command is executed.
        $existing = Get-NetTCPConnection -State Listen -LocalAddress 127.0.0.1 -LocalPort 5081 -ErrorAction SilentlyContinue
        if ($existing) { Write-Ok 'Server API tunnel already listens on 127.0.0.1:5081'; return }
        $tunnelError = Join-Path ([IO.Path]::GetTempPath()) ('tarantula-tunnel-' + [guid]::NewGuid().ToString('N') + '.log')
        $tunnel = Start-Process -FilePath $plinkExe -ArgumentList @('-batch', '-ssh', '-N', '-T', '-l', $ServerUser, '-pwfile', $pwFile, '-L', '127.0.0.1:5081:127.0.0.1:5080', $ServerHost) -WindowStyle Hidden -RedirectStandardError $tunnelError -PassThru
        $ready = $false
        foreach ($attempt in 1..40) {
            Start-Sleep -Milliseconds 250
            $tunnel.Refresh()
            if ($tunnel.HasExited) { break }
            if (Get-NetTCPConnection -State Listen -LocalAddress 127.0.0.1 -LocalPort 5081 -ErrorAction SilentlyContinue) { $ready = $true; break }
        }
        if (-not $ready) {
            if (-not $tunnel.HasExited) { Stop-Process -Id $tunnel.Id -Force }
            Write-Host '  Tunnel did not start. No build or upload was performed.' -ForegroundColor Red
            if (Test-Path -LiteralPath $tunnelError) { Get-Content -LiteralPath $tunnelError -Tail 5 }
            throw 'Server API tunnel unavailable.'
        }
        Write-Ok ('Server API tunnel started on 127.0.0.1:5081 (PID ' + $tunnel.Id + ')')
        return
    }
    if ($RemoteConsoleBuild) { Get-TarantulaRemoteConsoleBuildScript -RemoteDir $RemoteDir -BuildId ('a'*32) -ArchiveName $ArchiveName -ConsoleNodeImage $ConsoleNodeImage | Out-Null }
    # --- connection -----------------------------------------------------------
    Write-Step 'Testing SSH connection'
    $probe = Invoke-NativeCapture -Exe $plinkExe -Arguments @('-batch', '-ssh', '-l', $ServerUser, '-pwfile', $pwFile, $ServerHost, 'echo tarantula-ssh-ok')
    if ($probe.ExitCode -ne 0) {
        if ($probe.Text -match 'host key is not cached|server''s host key') {
            Write-Host "  The server host key is not cached. Run once and answer y:  plink -ssh $ServerUser@$ServerHost" -ForegroundColor Yellow
            Stop-WithError 'Host key not cached.'
        }
        Write-Host $probe.Text -ForegroundColor DarkGray
        Stop-WithError 'SSH connection failed. Check host, user and password.'
    }
    Write-Ok "Connected to $ServerUser@$ServerHost"

    # --- build ----------------------------------------------------------------
    if ($RemoteConsoleBuild) {
        # Only source is uploaded. Private env/data and generated/dependency folders stay local.
        Write-Step 'Bundling the SDK and packaging console source for a bounded server build'
        $nodeExe = Resolve-Executable -Name 'node' -Fallbacks @('C:\Program Files\nodejs\node.exe')
        if (-not $nodeExe) { Stop-WithError 'Node.js is required to bundle the SDK.' }
        $sdkDir = Join-Path $Root 'sdk\web'
        Push-Location -LiteralPath $sdkDir
        try { $code = Invoke-NativeStreaming -Exe $nodeExe -Arguments @('build.mjs') }
        finally { Pop-Location }
        if ($code -ne 0) { Stop-WithError 'Web SDK bundling failed.' }
        Copy-Item -LiteralPath (Join-Path $sdkDir 'dist\tarantula.min.js') -Destination (Join-Path $Root 'console\public\sdk\tarantula.min.js') -Force
        $code = Invoke-NativeStreaming -Exe 'tar' -Arguments @('-czf',$Archive,'--exclude=node_modules','--exclude=.nuxt','--exclude=.output','--exclude=.data','--exclude=.git','--exclude=.env*','--exclude=*.log','-C',(Join-Path $Root 'console'),'.')
        if ($code -ne 0) { Stop-WithError 'Console source packaging failed.' }
    }
    if ($SkipBuild -or $RemoteConsoleBuild) {
        Write-Step 'Build skipped'
        if (-not (Test-Path -LiteralPath $Archive)) { Stop-WithError "No archive at $Archive; run without -SkipBuild." }
    } else {
        if ($plan.BuildApi) {
            Write-Step 'Building the API image locally'
            $code = Invoke-NativeStreaming -Exe $dockerExe -Arguments @('build', '-t', 'tarantula-api:latest', $Root)
            if ($code -ne 0) { Stop-WithError "docker build (api) failed (exit code $code)" }
        }
        if ($plan.BuildConsole) {
            Write-Step 'Bundling the web SDK for the console'
            $nodeExe = Resolve-Executable -Name 'node' -Fallbacks @('C:\Program Files\nodejs\node.exe')
            if (-not $nodeExe) { Stop-WithError 'Node.js is required to bundle the web SDK before a panel deployment.' }
            $sdkDir = Join-Path $Root 'sdk\web'
            Push-Location -LiteralPath $sdkDir
            try { $code = Invoke-NativeStreaming -Exe $nodeExe -Arguments @('build.mjs') }
            finally { Pop-Location }
            if ($code -ne 0) { Stop-WithError 'Web SDK bundling failed. Install its locked dev dependencies in sdk\web, then retry.' }
            Copy-Item -LiteralPath (Join-Path $sdkDir 'dist\tarantula.min.js') -Destination (Join-Path $Root 'console\public\sdk\tarantula.min.js') -Force
            Write-Step 'Building the console image locally'
            Write-Host ("    Node base image: {0}" -f $ConsoleNodeImage) -ForegroundColor DarkGray
            $code = Invoke-NativeStreaming -Exe $dockerExe -Arguments @('build', '--build-arg', "NODE_IMAGE=$ConsoleNodeImage", '-t', 'tarantula-console:latest', '-f', (Join-Path $Root 'console\Dockerfile'), (Join-Path $Root 'console'))
            if ($code -ne 0) { Stop-WithError "docker build (console) failed (exit code $code)" }
        }
        Write-Step 'Exporting the image'
        $code = Invoke-NativeStreaming -Exe $dockerExe -Arguments (@('save') + $plan.Images + @('-o', $ImageTar))
        if ($code -ne 0) { Stop-WithError "docker save failed (exit code $code)" }
        # Finish gzip before publishing its name. SkipBuild never sees a partial archive.
        $partialArchive = $Archive + '.partial'
        $imageInput = $null; $archiveOutput = $null; $gzipOutput = $null
        try {
            try {
                $imageInput = [System.IO.File]::OpenRead($ImageTar)
                $archiveOutput = [System.IO.File]::Open($partialArchive, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
                $gzipOutput = New-Object System.IO.Compression.GZipStream($archiveOutput, [System.IO.Compression.CompressionLevel]::Optimal)
                $imageInput.CopyTo($gzipOutput)
            } finally {
                try { if ($gzipOutput) { $gzipOutput.Dispose() } }
                finally {
                    try { if ($archiveOutput) { $archiveOutput.Dispose() } }
                    finally { if ($imageInput) { $imageInput.Dispose() } }
                }
            }
            Move-Item -LiteralPath $partialArchive -Destination $Archive
            $code = 0
        } catch { $code = 1; Write-Host $_.Exception.Message }
        finally {
            Remove-Item -LiteralPath $ImageTar -Force -ErrorAction SilentlyContinue
            Remove-Item -LiteralPath $partialArchive -Force -ErrorAction SilentlyContinue
        }
        if ($code -ne 0) { Stop-WithError 'Compressing the image failed; no partial archive was uploaded.' }
    }
    Write-Ok ("archive {0} MB" -f [math]::Round((Get-Item -LiteralPath $Archive).Length / 1MB, 1))

    # --- upload ---------------------------------------------------------------
    Write-Step 'Uploading'
    $null = Invoke-NativeCapture -Exe $plinkExe -Arguments @('-batch', '-ssh', '-l', $ServerUser, '-pwfile', $pwFile, $ServerHost, "mkdir -p '$RemoteDir'")
    $files = @(
        'docker-compose.prod.yml'
        if ($plan.BuildApi) { 'clickhouse-low-memory.xml'; 'users-low-memory.xml' }
        $ArchiveName
    ) | ForEach-Object { Join-Path $DeployDir $_ }
    foreach ($f in $files) { if (-not (Test-Path -LiteralPath $f)) { Stop-WithError "Missing $f" } }
    $code = Invoke-NativeStreaming -Exe $pscpExe -Arguments (@('-batch', '-pwfile', $pwFile) + $files + @("{0}@{1}:{2}/" -f $ServerUser, $ServerHost, $RemoteDir))
    if ($code -ne 0) { Stop-WithError "Upload failed (exit code $code)" }

    $hasEnv = (Invoke-NativeCapture -Exe $plinkExe -Arguments @('-batch', '-ssh', '-l', $ServerUser, '-pwfile', $pwFile, $ServerHost, "test -f '$RemoteDir/.env.prod' && echo yes || echo no")).Text.Trim() -eq 'yes'
    $localEnv = Join-Path $DeployDir '.env.prod'
    if ($ForceEnv -or -not $hasEnv) {
        if (-not (Test-Path -LiteralPath $localEnv)) { Stop-WithError 'deploy\.env.prod is missing. Run deploy\New-Keys.ps1 first.' }
        # Always LF: a CR at the end of a value silently breaks keys and passwords on Linux.
        $tmpEnv = Join-Path ([System.IO.Path]::GetTempPath()) ("tarantula-env-{0}.tmp" -f ([guid]::NewGuid().ToString('N')))
        $text = [System.IO.File]::ReadAllText($localEnv).Replace("`r`n", "`n").Replace("`r", "`n")
        [System.IO.File]::WriteAllText($tmpEnv, $text, (New-Object System.Text.UTF8Encoding($false)))
        $code = Invoke-NativeStreaming -Exe $pscpExe -Arguments @('-batch', '-pwfile', $pwFile, $tmpEnv, ("{0}@{1}:{2}/.env.prod" -f $ServerUser, $ServerHost, $RemoteDir))
        if ($code -ne 0) { Stop-WithError "Uploading .env.prod failed (exit code $code)" }
        Write-Ok 'uploaded .env.prod (LF line endings)'
    } else {
        Write-Ok 'server already has .env.prod; left unchanged (use -ForceEnv to replace it)'
    }
    Write-Ok 'Upload complete'

    # --- remote ---------------------------------------------------------------
    Write-Step "Loading the image and deploying $Service"
    $startServices = if ($Service -eq 'console') {
        # A panel deployment must not recreate its API dependency.
        "docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --no-build --no-deps console"
    } else {
        # Selecting api starts ClickHouse when needed, but never selects the console.
        "docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --no-build $($plan.Services -join ' ')"
    }
    $apiChecks = if ($plan.BuildApi) { @"
echo '--> waiting for the API'
API_ADDRESS=`$(docker compose -f docker-compose.prod.yml --env-file .env.prod port api 8080 | head -n 1)
test -n "`$API_ADDRESS"
READ_KEY=`$(grep '^PASTIL_READ_KEY=' .env.prod | cut -d= -f2- | tr -d '\r')
ok=0
for i in `$(seq 1 100); do
  last=`$(curl -sS -m 10 -o /tmp/tk-live.json -w '%{http_code}' -H "X-Tarantula-Read-Key:`$READ_KEY" "http://`$API_ADDRESS/v1/live" 2>/dev/null || true)
  if [ "`$last" = 200 ]; then ok=1; break; fi
  sleep 2
done
echo "live API status: `$last"
if [ `$ok -ne 1 ]; then echo 'API did not answer'; exit 1; fi
analytics=`$(curl -sS -m 15 -o /tmp/tk-analytics.json -w '%{http_code}' -H "X-Tarantula-Read-Key:`$READ_KEY" "http://`$API_ADDRESS/v1/analytics/events?days=7")
echo "event analytics API status: `$analytics"
if [ "`$analytics" != 200 ]; then echo 'Event analytics API did not answer'; exit 1; fi
"@ } else { '' }
    $consoleChecks = if ($plan.BuildConsole) { @'
echo '--> waiting for the console'
CONSOLE_ADDRESS=$(docker compose -f docker-compose.prod.yml --env-file .env.prod port console 3000 | head -n 1)
test -n "$CONSOLE_ADDRESS"
ok=0
for i in $(seq 1 40); do
  login=$(curl -s -m 5 -o /dev/null -w '%{http_code}' "http://$CONSOLE_ADDRESS/login" || true)
  if [ "$login" = 200 ]; then ok=1; break; fi
  sleep 2
done
echo "console login status: $login"
if [ $ok -ne 1 ]; then echo 'Console did not answer'; exit 1; fi
unauthenticated=$(curl -s -m 10 -o /dev/null -w '%{http_code}' "http://$CONSOLE_ADDRESS/api/business/overview")
echo "data without a session: $unauthenticated"
if [ "$unauthenticated" != 401 ]; then echo 'Console authentication check failed'; exit 1; fi
'@ } else { '' }
    $containerNames = @(
        if ($plan.BuildApi) { 'tarantula-api-1'; 'tarantula-clickhouse-1' }
        if ($plan.BuildConsole) { 'tarantula-console-1' }
    ) -join ' '
    $prepareImage = if ($RemoteConsoleBuild) { Get-TarantulaRemoteConsoleBuildScript -RemoteDir $RemoteDir -BuildId ([guid]::NewGuid().ToString('N')) -ArchiveName $ArchiveName -ConsoleNodeImage $ConsoleNodeImage } else { "gunzip -c '$ArchiveName' | docker load" }
    $remote = @"
set -e
cd '$RemoteDir'
chmod 600 .env.prod
sed -i 's/\r$//' .env.prod
# The console's session-cookie key is generated ON THE SERVER the first time and never leaves it.
[ -n "`$(tail -c1 .env.prod)" ] && echo >> .env.prod
grep -q '^CONSOLE_SESSION_SECRET=.\{32,\}' .env.prod || { sed -i '/^CONSOLE_SESSION_SECRET=/d' .env.prod; echo "CONSOLE_SESSION_SECRET=`$(openssl rand -hex 32)" >> .env.prod; echo 'created CONSOLE_SESSION_SECRET'; }
echo '--> preparing the selected image'
$prepareImage
echo '--> compose up'
$startServices
$apiChecks
$consoleChecks
docker compose -f docker-compose.prod.yml --env-file .env.prod ps $($plan.Services -join ' ')
rm -f '$ArchiveName'
docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' $containerNames
free -m | head -2
"@
    $remote = $remote.Replace("`r`n", "`n")
    $tmpRemote = Join-Path ([System.IO.Path]::GetTempPath()) ("tarantula-remote-{0}.sh" -f ([guid]::NewGuid().ToString('N')))
    [System.IO.File]::WriteAllText($tmpRemote, $remote, (New-Object System.Text.UTF8Encoding($false)))
    $code = Invoke-NativeStreaming -Exe $plinkExe -Arguments @('-batch', '-ssh', '-l', $ServerUser, '-pwfile', $pwFile, '-m', $tmpRemote, $ServerHost)
    if ($code -ne 0) { Stop-WithError "Remote step failed (exit code $code). See the log above." }

    Write-Host ''
    Write-Host "  Tarantula $Service deployment finished." -ForegroundColor Green
    Write-Host '  Public access still needs the nginx server block + certificate for t.pastil.pet (see docs\deploy\PRODUCTION.md).' -ForegroundColor DarkGray
}
finally {
    Remove-Temp
}
