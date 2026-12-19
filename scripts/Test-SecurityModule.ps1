# Run in Windows PowerShell 5.1 launched with an inherited PowerShell 7 module path.
# Only synthetic test data is encrypted; no stored credential is accessed.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'TarantulaSecurity.ps1')
$fixture = ConvertTo-SecureString 'fixture-not-a-real-password' -AsPlainText -Force
$cipher = ConvertFrom-SecureString $fixture
$roundtrip = ConvertTo-SecureString $cipher
if ($roundtrip.Length -ne $fixture.Length) { throw 'Secure-string roundtrip failed' }
Write-Output 'Security module and synthetic credential roundtrip passed.'
