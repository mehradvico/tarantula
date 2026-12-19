# Child processes can inherit PowerShell 7 module paths from their launcher.
# Name-based autoload in Windows PowerShell 5.1 can then load incompatible type
# data (ObjectSecurity members are already present). Use this engine's module.
$tarantulaSecurityManifest = Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1'
Import-Module -Name $tarantulaSecurityManifest -ErrorAction Stop
