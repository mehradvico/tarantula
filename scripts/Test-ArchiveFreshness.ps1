$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'TarantulaDeployPlan.ps1')
$scratchBase = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$scratch = [IO.Path]::GetFullPath((Join-Path $scratchBase ('tarantula-archive-test-' + [guid]::NewGuid().ToString('N'))))
if (-not $scratch.StartsWith($scratchBase, [StringComparison]::OrdinalIgnoreCase)) { throw 'Unexpected test workspace' }
try {
    $null = New-Item -ItemType Directory -Path (Join-Path $scratch 'src\App'),(Join-Path $scratch 'console\app'),(Join-Path $scratch 'src\App\bin'),(Join-Path $scratch 'console\.data') -Force
    $apiSource = Join-Path $scratch 'src\App\Report.cs'
    $consoleSource = Join-Path $scratch 'console\app\report.vue'
    $ignored = Join-Path $scratch 'src\App\bin\App.dll'
    $data = Join-Path $scratch 'console\.data\goals.json'
    $archive = Join-Path $scratch 'archive.tar.gz'
    foreach ($file in @($apiSource,$consoleSource,$ignored,$data,$archive)) { [IO.File]::WriteAllText($file,'fixture') }
    $time = [datetime]::Parse('2026-01-01T00:00:00Z').ToUniversalTime()
    foreach ($file in @($apiSource,$consoleSource)) { [IO.File]::SetLastWriteTimeUtc($file,$time.AddHours(-1)) }
    [IO.File]::SetLastWriteTimeUtc($archive,$time)
    if (-not (Get-TarantulaArchiveFreshness -Root $scratch -Archive $archive -Service api).Fresh) { throw 'Current API archive was rejected' }
    [IO.File]::SetLastWriteTimeUtc($apiSource,$time.AddHours(1))
    if ((Get-TarantulaArchiveFreshness -Root $scratch -Archive $archive -Service api).Fresh) { throw 'Stale API archive was accepted' }
    if (-not (Get-TarantulaArchiveFreshness -Root $scratch -Archive $archive -Service console).Fresh) { throw 'API source incorrectly invalidated console archive' }
    [IO.File]::SetLastWriteTimeUtc($apiSource,$time.AddHours(-1))
    [IO.File]::SetLastWriteTimeUtc($consoleSource,$time.AddHours(1))
    if ((Get-TarantulaArchiveFreshness -Root $scratch -Archive $archive -Service console).Fresh) { throw 'Stale console archive was accepted' }
    if (-not (Get-TarantulaArchiveFreshness -Root $scratch -Archive $archive -Service api).Fresh) { throw 'Console source incorrectly invalidated API archive' }
    if ((Get-TarantulaArchiveFreshness -Root $scratch -Archive $archive -Service all).Fresh) { throw 'Combined archive ignored changed console source' }
    [IO.File]::SetLastWriteTimeUtc($consoleSource,$time.AddHours(-1))
    if (-not (Get-TarantulaArchiveFreshness -Root $scratch -Archive $archive -Service all).Fresh) { throw 'Generated files or runtime data invalidated a current archive' }
    $null = New-Item -ItemType Directory -Path (Join-Path $scratch 'console\shared') -Force
    $sharedSource = Join-Path $scratch 'console\shared\messages.ts'
    [IO.File]::WriteAllText($sharedSource,'fixture')
    [IO.File]::SetLastWriteTimeUtc($sharedSource,$time.AddHours(1))
    if ((Get-TarantulaArchiveFreshness -Root $scratch -Archive $archive -Service console).Fresh) { throw 'Changed shared translations/schema did not invalidate the console archive' }
    if (-not (Get-TarantulaArchiveFreshness -Root $scratch -Archive $archive -Service api).Fresh) { throw 'Console shared source incorrectly invalidated the API archive' }

    [IO.File]::SetLastWriteTimeUtc($sharedSource,$time.AddHours(-1))
    $null = New-Item -ItemType Directory -Path (Join-Path $scratch 'sdk\web\src') -Force
    $sdkSource = Join-Path $scratch 'sdk\web\src\remote-config.ts'
    [IO.File]::WriteAllText($sdkSource,'fixture')
    [IO.File]::SetLastWriteTimeUtc($sdkSource,$time.AddHours(1))
    if ((Get-TarantulaArchiveFreshness -Root $scratch -Archive $archive -Service console).Fresh) { throw 'Changed SDK source did not invalidate the console archive' }
    if (-not (Get-TarantulaArchiveFreshness -Root $scratch -Archive $archive -Service api).Fresh) { throw 'SDK source incorrectly invalidated the API archive' }

    if ((Get-TarantulaArchiveFreshness -Root $scratch -Archive (Join-Path $scratch 'missing.tar.gz') -Service api).Fresh) { throw 'Missing archive was accepted' }
    'Archive freshness: stale/current, service isolation, generated/runtime files and missing archive checks passed.'
}
finally { if ($scratch.StartsWith($scratchBase,[StringComparison]::OrdinalIgnoreCase)) { Remove-Item -LiteralPath $scratch -Recurse -Force -ErrorAction SilentlyContinue } }
