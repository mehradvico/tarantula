$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'TarantulaDeployPlan.ps1')

$api = Get-TarantulaDeployPlan -Service api
$console = Get-TarantulaDeployPlan -Service console
$all = Get-TarantulaDeployPlan -Service all
if (($api.Images -join ',') -ne 'tarantula-api:latest' -or ($api.Services -join ',') -ne 'api') { throw 'API selection includes another service' }
if (($console.Images -join ',') -ne 'tarantula-console:latest' -or ($console.Services -join ',') -ne 'console') { throw 'Panel selection includes another service' }
if ($api.ArchiveBase -eq $console.ArchiveBase -or $api.ArchiveBase -eq $all.ArchiveBase) { throw 'Skip Build can reuse a combined or wrong-service archive' }
if ($api.BuildConsole -or $console.BuildApi) { throw 'A partial deployment builds the other service' }
if ($all.Images.Count -ne 2 -or $all.Services.Count -ne 2) { throw 'Combined CLI compatibility is broken' }
Write-Output 'Deployment selection: API-only, panel-only and combined CLI checks passed.'
