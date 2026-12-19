param([switch]$Restart)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$consoleRoot = Join-Path $projectRoot 'console'
$settings = @{}
$allowed = @('PASTIL_READ_KEY','PASTIL_WRITE_KEY','CONSOLE_SESSION_SECRET','PUBLIC_URL')
foreach ($line in [IO.File]::ReadAllLines((Join-Path $projectRoot 'deploy\.env.prod'))) {
    if ($line.TrimStart().StartsWith('#')) { continue }
    $index = $line.IndexOf('=')
    if ($index -lt 1) { continue }
    $name = $line.Substring(0,$index).Trim()
    if ($allowed -contains $name) { $settings[$name] = $line.Substring($index+1).Trim().Trim('"').Trim("'") }
}
if (-not $settings['PASTIL_READ_KEY']) { throw 'The server project read key is not configured.' }
if (-not (Get-NetTCPConnection -State Listen -LocalAddress 127.0.0.1 -LocalPort 5081 -ErrorAction SilentlyContinue)) {
    & (Join-Path $PSScriptRoot 'Deploy-Tarantula.ps1') -ServerApiTunnel -Service api
    if (-not (Get-NetTCPConnection -State Listen -LocalAddress 127.0.0.1 -LocalPort 5081 -ErrorAction SilentlyContinue)) { throw 'Server API tunnel is unavailable.' }
}
$listeners = @(Get-NetTCPConnection -State Listen -LocalPort 3001 -ErrorAction SilentlyContinue)
if ($listeners.Count -gt 0) {
    if (-not $Restart) { Write-Output 'Local console is already listening on3001. Use -Restart to restart it.'; return }
    foreach ($listener in $listeners) {
        $owner = Get-CimInstance Win32_Process -Filter ('ProcessId='+$listener.OwningProcess)
        if ($owner.Name -ne 'node.exe' -or $owner.CommandLine -notmatch 'nuxt' -or $owner.CommandLine -notmatch 'Tarantula|3001') { throw 'Port3001 belongs to another process; it was not stopped.' }
        $children = @(Get-CimInstance Win32_Process -Filter ('ParentProcessId='+$owner.ProcessId) | Where-Object { $_.Name -eq 'node.exe' })
        Stop-Process -Id $owner.ProcessId -Force
        foreach ($child in $children) { Stop-Process -Id $child.ProcessId -Force -ErrorAction SilentlyContinue }
    }
}
# Nuxt creates a child process that does not keep the launcher's execArgv.
# Inherit the limit in every Node child, not just the CLI process.
$env:NODE_OPTIONS = '--max-old-space-size=512'
$env:NUXT_API_BASE = 'http://127.0.0.1:5081'
$env:NUXT_READ_KEY = $settings['PASTIL_READ_KEY']
$env:NUXT_PROJECT_ID = 'pastil'
$env:NUXT_SESSION_SECRET = $settings['CONSOLE_SESSION_SECRET']
$env:NUXT_PUBLIC_WRITE_KEY = $settings['PASTIL_WRITE_KEY']
$publicUrl = $settings['PUBLIC_URL']
if (-not $publicUrl) { $publicUrl = 'https://t.pastil.pet' }
$env:NUXT_PUBLIC_COLLECT_URL = $publicUrl
$env:NUXT_PUBLIC_SDK_URL = $publicUrl.TrimEnd('/')+'/sdk/tarantula.min.js'
$stdout = Join-Path ([IO.Path]::GetTempPath()) 'tarantula-local-console.stdout.log'
$stderr = Join-Path ([IO.Path]::GetTempPath()) 'tarantula-local-console.stderr.log'
$node = (Get-Command node -ErrorAction Stop).Source
$process = Start-Process -FilePath $node -ArgumentList @('--max-old-space-size=512','node_modules/nuxt/bin/nuxt.mjs','dev','--no-fork','--host','127.0.0.1','--port','3001') -WorkingDirectory $consoleRoot -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
$startupDeadline = [DateTime]::UtcNow.AddSeconds(120)
while ([DateTime]::UtcNow -lt $startupDeadline) {
    Start-Sleep -Milliseconds 500
    $process.Refresh()
    if ($process.HasExited) { throw ('Local console exited; see '+$stderr) }
    try {
        $response = Invoke-WebRequest -Uri 'http://127.0.0.1:3001/' -UseBasicParsing -TimeoutSec 2
        if ($response.StatusCode -eq 200) { Write-Output ('Local console ready: http://localhost:3001/ ; IPv4 http://127.0.0.1:3001/ ; server API tunnel5081 ; PID '+$process.Id); return }
    } catch { }
}
throw ('Local console startup timed out; see '+$stderr)
