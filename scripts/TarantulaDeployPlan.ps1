function Get-TarantulaDeployPlan {
    param([ValidateSet('api', 'console', 'all')][string]$Service = 'all')
    $buildApi = $Service -ne 'console'
    $buildConsole = $Service -ne 'api'
    $archiveBase = switch ($Service) {
        'api'     { 'tarantula-api-only' }
        'console' { 'tarantula-console-only' }
        'all'     { 'tarantula-api' } # Preserve the previous combined CLI archive.
    }
    [pscustomobject]@{
        BuildApi = $buildApi
        BuildConsole = $buildConsole
        ArchiveBase = $archiveBase
        Images = @(
            if ($buildApi) { 'tarantula-api:latest' }
            if ($buildConsole) { 'tarantula-console:latest' }
        )
        Services = @(
            if ($buildApi) { 'api' }
            if ($buildConsole) { 'console' }
        )
    }
}

function Get-TarantulaArchiveFreshness {
    param([Parameter(Mandatory=$true)][string]$Root, [Parameter(Mandatory=$true)][string]$Archive,
          [ValidateSet('api','console','all')][string]$Service='all')
    if (-not (Test-Path -LiteralPath $Archive -PathType Leaf)) {
        return [pscustomobject]@{ Fresh=$false; Reason='missing_archive'; LatestSource=$null; ArchiveModifiedUtc=$null }
    }
    $rootPath = [IO.Path]::GetFullPath($Root).TrimEnd('\','/')
    $plan = Get-TarantulaDeployPlan -Service $Service
    $folders = @(); $named = @()
    if ($plan.BuildApi) {
        $folders += Join-Path $rootPath 'src'
        $named += @('Dockerfile','.dockerignore','Directory.Build.props','Tarantula.sln') | ForEach-Object { Join-Path $rootPath $_ }
    }
    if ($plan.BuildConsole) {
        $folders += @('console\app','console\server','console\public','console\shared') | ForEach-Object { Join-Path $rootPath $_ }
        $folders += Join-Path $rootPath 'sdk\web\src'
        $named += @('build.mjs','package.json','package-lock.json') | ForEach-Object { Join-Path (Join-Path $rootPath 'sdk\web') $_ }
        $named += @('Dockerfile','.dockerignore','nuxt.config.ts','package.json','package-lock.json','tsconfig.json') | ForEach-Object { Join-Path (Join-Path $rootPath 'console') $_ }
    }
    $inputs = @($named | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | ForEach-Object { Get-Item -LiteralPath $_ })
    foreach ($folder in $folders) {
        if (Test-Path -LiteralPath $folder -PathType Container) {
            $inputs += @(Get-ChildItem -LiteralPath $folder -File -Recurse | Where-Object {
                $_.FullName -notmatch '(?i)(^|[\\/])(bin|obj|node_modules|\.nuxt|\.output|\.data)([\\/]|$)' -and $_.Name -notlike '.env*'
            })
        }
    }
    $latest = $inputs | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
    $archiveFile = Get-Item -LiteralPath $Archive
    if (-not $latest) { return [pscustomobject]@{ Fresh=$false; Reason='missing_source'; LatestSource=$null; ArchiveModifiedUtc=$archiveFile.LastWriteTimeUtc } }
    [pscustomobject]@{
        Fresh=($latest.LastWriteTimeUtc -le $archiveFile.LastWriteTimeUtc)
        Reason= $(if ($latest.LastWriteTimeUtc -le $archiveFile.LastWriteTimeUtc) {'current'} else {'stale_source'})
        LatestSource=$latest.FullName.Substring($rootPath.Length+1)
        LatestSourceModifiedUtc=$latest.LastWriteTimeUtc
        ArchiveModifiedUtc=$archiveFile.LastWriteTimeUtc
    }
}
