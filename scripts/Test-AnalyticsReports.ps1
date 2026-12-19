param(
    [uri]$BaseUrl = 'http://127.0.0.1:5080',
    [ValidateRange(1, 720)][int]$Hours = 24,
    [ValidateSet(7, 30)][int]$Days = 7,
    [string]$ExpectedProjectId,
    [switch]$RequireExistingData
)

$ErrorActionPreference = 'Stop'
if (-not $BaseUrl.IsAbsoluteUri -or -not $BaseUrl.IsLoopback -or $BaseUrl.Scheme -notin 'http', 'https' -or $BaseUrl.UserInfo) {
    throw 'Use the private API on loopback or through a loopback tunnel.'
}
$readKey = $env:TARANTULA_SMOKE_READ_KEY
if ([string]::IsNullOrWhiteSpace($readKey)) { throw 'Set TARANTULA_SMOKE_READ_KEY in the process environment.' }

Add-Type -AssemblyName System.Net.Http
$handler = [Net.Http.HttpClientHandler]::new()
$handler.AllowAutoRedirect = $false
$client = [Net.Http.HttpClient]::new($handler)
$client.BaseAddress = $BaseUrl
$client.Timeout = [TimeSpan]::FromSeconds(35)
$client.DefaultRequestHeaders.Add('X-Tarantula-Read-Key', $readKey)

$checks = @(
    @{ Path = '/health'; Read = { param($data) if ($data.status -eq 'ok') { 'ready' } } }
    @{ Path = '/v1/business/status'; Read = { param($data) if ($data.status -eq 'connected') { 'connected' } } }
    @{ Path = '/v1/business/vendors'; Read = { param($data)
        if ($data.vendors -is [array] -and $data.total -eq $data.vendors.Count -and (-not $RequireExistingData -or $data.total -gt 0)) {
            "$($data.total) vendor rows"
        }
    } }
    @{ Path = '/v1/project'; Read = { param($data)
        if ($data.id -and $data.name -and (-not $ExpectedProjectId -or $data.id -ceq $ExpectedProjectId)) {
            "project $($data.id)"
        }
    } }
    @{ Path = '/v1/behavior/sessions?hours=1'; Read = { param($data)
        if ($data.sessions -is [array] -and $null -ne $data.totalSessions) { "$($data.totalSessions) replayable sessions" }
    } }
    @{ Path = '/v1/behavior/heatmap?hours=1'; Read = { param($data)
        if ($data.pages -is [array] -and $data.gridSize -gt 0) { "$($data.pages.Count) pages with interaction events" }
    } }
    @{ Path = '/v1/behavior/funnel?hours=1'; Read = { param($data)
        if ($data.stages -is [array] -and $data.stages.Count -eq 4) { 'four funnel stages ready' }
    } }
    @{ Path = "/v1/journey?hours=$Hours"; Read = { param($data)
        if ($data.entries -is [array] -and $null -ne $data.sessions -and (-not $RequireExistingData -or $data.sessions -gt 0)) {
            "$($data.sessions) sessions with pageviews"
        }
    } }
    @{ Path = "/v1/product-analytics?hours=$Hours"; Read = { param($data)
        $hasFunnels = $data.funnel -is [array] -and $data.funnel.Count -eq 4 -and $data.booking.funnel -is [array] -and $data.booking.funnel.Count -eq 5
        $hasSessions = -not $RequireExistingData -or $data.sessions -gt 0
        if ($hasFunnels -and $hasSessions) {
            "$($data.checkouts) checkout starts, $($data.booking.paymentStarts) booking payment starts"
        }
    } }
    @{ Path = "/v1/behavior/events?days=$Days"; Read = { param($data)
        if ($data.daily -is [array] -and $data.daily.Count -eq ($Days + 1) -and $null -ne $data.totals.events) {
            if (-not $RequireExistingData -or $data.totals.events -gt 0) { "$($data.totals.events) activity events" }
        }
    } }
    @{ Path = "/v1/behavior/events?days=$Days&goal=booking_paid"; Read = { param($data)
        if ($null -ne $data.totals.goalSessions -and $data.totals.goalSessions -le $data.totals.sessions) {
            "$($data.totals.goalSessions) sessions reached booking_paid"
        }
    } }
    @{ Path = "/v1/behavior/retention?days=$Days"; Read = { param($data)
        if ($data.cohorts -is [array] -and $data.cohorts.Count -eq ($Days + 1) -and $data.offsets[0] -eq 0) {
            "$($data.cohorts.Count) cohort days"
        }
    } }
)

$failed = $false
try {
    foreach ($check in $checks) {
        $status = '-'
        $result = 'request_failed'
        $requestId = ''
        try {
            $response = $client.GetAsync($check.Path).GetAwaiter().GetResult()
            try {
                $status = [int]$response.StatusCode
                if ($response.Headers.Contains('X-Tarantula-Request-Id')) {
                    $candidate = $response.Headers.GetValues('X-Tarantula-Request-Id') | Select-Object -First 1
                    if ($candidate -cmatch '^[A-Za-z0-9:-]{1,80}$') { $requestId = $candidate }
                }
                if ($response.Content.Headers.ContentType.MediaType -ne 'application/json') {
                    $result = 'expected_json'
                    $failed = $true
                } else {
                    $data = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json
                    if ($response.IsSuccessStatusCode) {
                        $result = & $check.Read $data
                        if (-not $result) { $result = 'unexpected_report_schema'; $failed = $true }
                    } else {
                        $result = if ($data.error -cmatch '^[a-z][a-z0-9_]{0,59}$') { $data.error } else { 'request_failed' }
                        $failed = $true
                    }
                }
            } finally { $response.Dispose() }
        } catch { $failed = $true }
        [pscustomobject]@{ Endpoint = $check.Path; Http = $status; Result = $result; RequestId = $requestId }
    }
} finally { $client.Dispose() }

if ($failed) { exit 1 }
