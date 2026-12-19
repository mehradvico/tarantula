[CmdletBinding()]
param(
    [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9.-]{0,252}$')][string]$Server = '46.34.163.222',
    [ValidatePattern('^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$')][string]$User = 'amirmohsen',
    [ValidateRange(1, 65535)][int]$Port = 22,
    [switch]$PackageOnly,
    [string]$ReceiptPath
)

$ErrorActionPreference = 'Stop'
$root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$rootPrefix = $root.TrimEnd('\', '/') + [System.IO.Path]::DirectorySeparatorChar
$utf8 = [System.Text.UTF8Encoding]::new($false)

$receiver = @'
set -eu
umask 077
release=$1
expected=$2
case "$release" in
    tarantula-[0-9]*) ;;
    *) exit 11 ;;
esac
case "$release" in
    *[!A-Za-z0-9._-]*) exit 11 ;;
esac
case "$expected" in
    *[!0-9a-f]*|'') exit 11 ;;
esac
[ "${#expected}" -eq 64 ] || exit 11
parent="$HOME/tarantula-uploads"
partial="$HOME/.$release.part"
[ -f "$partial" ] && [ ! -L "$partial" ] || exit 12
computed=$(sha256sum -- "$partial")
if [ "${computed%% *}" != "$expected" ]; then
    printf '%s\n' 'Incomplete upload or checksum mismatch. The .part file was kept.' >&2
    exit 13
fi
if [ -L "$parent" ]; then
    printf '%s\n' 'Upload directory must not be a symbolic link.' >&2
    exit 12
fi
mkdir -p -- "$parent"
destination="$parent/$release"
mkdir -- "$destination"
archive="$destination/tarantula-source.tar.gz"
mv -- "$partial" "$archive"
printf '%s  %s\n' "$expected" 'tarantula-source.tar.gz' > "$destination/SHA256SUMS"
printf 'Verified upload: %s\n' "$archive"
'@

try {
    $tar = (Get-Command tar.exe -CommandType Application | Select-Object -First 1).Source
    $git = (Get-Command git.exe -CommandType Application | Select-Object -First 1).Source
    if (-not $PackageOnly) {
        $ssh = (Get-Command ssh.exe -CommandType Application | Select-Object -First 1).Source
        $scp = (Get-Command scp.exe -CommandType Application | Select-Object -First 1).Source
    }

    $changelog = Get-Content -LiteralPath (Join-Path $root 'console/app/data/changelog.ts') -Raw
    $versionMatch = [regex]::Match($changelog, "APP_VERSION\s*=\s*'([0-9]+\.[0-9]+\.[0-9]+)'")
    if (-not $versionMatch.Success) { throw 'Could not identify the release version in console/app/data/changelog.ts.' }
    $version = $versionMatch.Groups[1].Value
    $nonce = [guid]::NewGuid().ToString('N').Substring(0, 12)
    $stamp = [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ', [System.Globalization.CultureInfo]::InvariantCulture)
    $release = "tarantula-$version-$stamp-$nonce"
    $packageDir = Join-Path ([System.IO.Path]::GetTempPath()) $release
    $null = [System.IO.Directory]::CreateDirectory($packageDir)
    $archive = Join-Path $packageDir 'tarantula-source.tar.gz'
    $manifest = Join-Path $packageDir 'files.txt'

    Write-Host "Packaging Tarantula $version from the current working tree ..."
    $candidates = @(& $git -C $root -c core.quotepath=false ls-files --cached --others --exclude-standard)
    if ($LASTEXITCODE -ne 0) { throw 'Git could not enumerate the Tarantula workspace.' }
    $buildFiles = @('.dockerignore', '.gitignore', 'Directory.Build.props', 'Dockerfile', 'Tarantula.sln', 'Upload-Tarantula.bat',
        'console/Dockerfile', 'console/Dockerfile.dockerignore',
        'console/Dockerfile.compose', 'console/Dockerfile.compose.dockerignore', 'deploy/.env.prod.example')
    $safeExtensions = '\.(?:cs|csproj|props|targets|json|md|ts|js|mjs|cjs|vue|css|html|xml|png|jpe?g|svg|ico|webp|webmanifest|sql|ya?ml|conf|example|ps1|bat|txt)$'
    $excluded = '(^|/)(?:\.[^/]+|node_modules|bin|obj|dist|backups?|secrets?)(/|$)|(?:credentials?|service[-_]?account|private[-_]?key)\.|(^|/)appsettings\.[^/]+\.json$'
    $paths = [System.Collections.Generic.List[string]]::new()
    foreach ($path in ($candidates | Sort-Object -Unique)) {
        $sourceFile = $path -match '^(assets|console|demo|deploy|docs|scripts|sdk/web|src|tests)/' -and
            $path -match $safeExtensions -and $path -notmatch $excluded
        if ($path -notin $buildFiles -and -not $sourceFile) {
            continue
        }
        $fullPath = [System.IO.Path]::GetFullPath((Join-Path $root $path))
        if (-not $fullPath.StartsWith($rootPrefix, [StringComparison]::OrdinalIgnoreCase)) { throw "File outside the workspace: $path" }
        if (-not (Test-Path -LiteralPath $fullPath -PathType Leaf)) { continue }
        $entry = Get-Item -LiteralPath $fullPath -Force
        while ($entry -and $entry.FullName -ne $root) {
            if ($entry.Attributes -band [System.IO.FileAttributes]::ReparsePoint) { throw "Symbolic link or junction in package: $path" }
            if ($entry -is [System.IO.FileInfo]) { $entry = $entry.Directory } else { $entry = $entry.Parent }
        }
        $paths.Add($path)
    }

    foreach ($required in @('.dockerignore', 'Dockerfile', 'Directory.Build.props', 'console/Dockerfile', 'console/Dockerfile.dockerignore',
        'console/Dockerfile.compose', 'console/Dockerfile.compose.dockerignore',
        'console/package-lock.json', 'deploy/docker-compose.prod.yml', 'deploy/docker-compose.console.yml', 'sdk/web/build.mjs',
        'src/Tarantula.Ingest.Api/Program.cs')) {
        if ($required -notin $paths) { throw "Release file missing: $required" }
    }
    [System.IO.File]::WriteAllLines($manifest, [string[]]$paths, $utf8)
    & $tar -czf $archive --no-recursion -C $root -T $manifest
    if ($LASTEXITCODE -ne 0) { throw 'Tarantula packaging failed.' }
    $entries = @(& $tar -tzf $archive)
    if ($LASTEXITCODE -ne 0 -or $entries.Count -ne $paths.Count -or (Compare-Object $entries $paths -CaseSensitive)) {
        throw 'The archive contents differ from the workspace manifest.'
    }
    $stream = [System.IO.File]::OpenRead($archive)
    try {
        $sha256 = [System.Security.Cryptography.SHA256]::Create()
        try {
            $checksum = [System.BitConverter]::ToString($sha256.ComputeHash($stream)).Replace('-', '').ToLowerInvariant()
        } finally { $sha256.Dispose() }
    } finally { $stream.Dispose() }
    Write-Host "Package: $archive ($($paths.Count) files)"
    Write-Host "SHA-256: $checksum"

    if ($PackageOnly) { exit 0 }

    Write-Host "Uploading to ${User}@${Server}:~/tarantula-uploads/$release"
    Write-Host 'OpenSSH may ask for the password once to copy and once to verify. Enter it in this window.'
    $connectionOptions = @('-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=12', '-o', 'ServerAliveInterval=20', '-o', 'ServerAliveCountMax=3')
    & $scp -P $Port @connectionOptions $archive "${User}@${Server}:.$release.part"
    if ($LASTEXITCODE -ne 0) { throw "SCP upload failed (exit code $LASTEXITCODE). Local package: $archive" }

    Write-Host 'Checking the uploaded package on the server ...'
    $encoded = [Convert]::ToBase64String($utf8.GetBytes($receiver.Replace("`r", '')))
    $command = "printf %s $encoded | base64 -d | sh -s -- $release $checksum"
    & $ssh -T -p $Port @connectionOptions "$User@$Server" $command
    if ($LASTEXITCODE -ne 0) { throw "Verification failed (exit code $LASTEXITCODE). The uploaded file remains a .part until verified." }

    if ($ReceiptPath) {
        $receipt = [ordered]@{
            state = 'verified'
            version = $version
            destination = "${User}@${Server}:~/tarantula-uploads/$release/tarantula-source.tar.gz"
            sha256 = $checksum
        }
        [System.IO.File]::WriteAllText($ReceiptPath, ($receipt | ConvertTo-Json -Compress), $utf8)
    }
    Write-Host 'Upload verified. Release package ready for review.' -ForegroundColor Green
} catch {
    $message = $_.Exception.Message
    if ($ReceiptPath) {
        [System.IO.File]::WriteAllText($ReceiptPath, (@{ state = 'failed'; message = $message } | ConvertTo-Json -Compress), $utf8)
    }
    Write-Host $message -ForegroundColor Red
    exit 1
}
