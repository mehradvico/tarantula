$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'TarantulaRemoteBuild.ps1')
$scriptText = Get-TarantulaRemoteConsoleBuildScript -RemoteDir '/root/tarantula' -BuildId ('a' * 32) -ArchiveName 'tarantula-console-source.tar.gz'
foreach ($required in @('--memory=1g','--memory-swap=1g','--cpus=1','--pids-limit=128','--oom-score-adj=1000','--max-old-space-size=768','MemAvailable','1400000','2000000','COPY .output ./.output','USER node','/root/tarantula/.build/console-')) {
    if (-not $scriptText.Contains($required)) { throw ('Missing build boundary: '+$required) }
}
foreach ($forbidden in @('.env.prod','console-goals','compose up','docker system prune','docker builder prune')) { if ($scriptText.Contains($forbidden)) { throw ('Builder touches runtime configuration: '+$forbidden) } }
foreach ($path in @('/root/../bad',"/root/x'",'/','relative')) {
    $rejected=$false;try { Get-TarantulaRemoteConsoleBuildScript -RemoteDir $path -BuildId ('a'*32) -ArchiveName 'tarantula-console-source.tar.gz' | Out-Null } catch { $rejected=$true };if(-not $rejected){throw 'Unsafe build path accepted'}
}
$path=Join-Path ([IO.Path]::GetTempPath()) ('tk-build-syntax-'+[guid]::NewGuid().ToString('N')+'.sh')
try {
    [IO.File]::WriteAllText($path,$scriptText,(New-Object Text.UTF8Encoding($false)))
    $bash='C:\Program Files\Git\bin\bash.exe'
    if(-not(Test-Path -LiteralPath $bash)){throw 'Git bash unavailable for syntax check'}
    & $bash -n $path
    if($LASTEXITCODE-ne 0){throw 'Remote build shell syntax failed'}
} finally {Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue}
Write-Output 'Remote console build: quotas, cleanup boundary, runtime isolation and shell syntax passed.'
