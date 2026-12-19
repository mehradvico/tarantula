param(
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9][A-Za-z0-9.-]{0,252}$')][string]$Server,
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$')][string]$User,
    [ValidateRange(1, 65535)][int]$Port = 22,
    [switch]$UseApprovedSudo,
    [switch]$InteractiveSudo,
    [switch]$Detailed,
    [string]$OutputPath = [System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), 'tarantula-live-inventory.txt')
)

$ErrorActionPreference = 'Stop'
$remote = @'
record() {
  printf 'TARANTULA: %s\n' "$*"
}
records() {
  while IFS= read -r line; do record "$line"; done
}
record '--- Tarantula containers ---'
docker_via_sudo=false
run_docker() {
  if [ "$docker_via_sudo" = true ]; then sudo -n docker "$@"; else docker "$@"; fi
}
run_read() {
  if [ "$docker_via_sudo" = true ]; then sudo -n "$@"; else "$@"; fi
}
containers=$(run_docker ps -a --filter 'name=tarantula' --format '{{.Names}} | {{.Image}} | {{.Status}} | {{.Ports}}' 2>&1) || {
  printf '%s\n' "$containers" | grep -Eo 'a password is required|permission denied|not allowed|not found|Cannot connect|try again' | records
  record 'Docker inventory unavailable to this account.'
  exit 20
}
printf '%s\n' "$containers" | records
for container in tarantula-api-1 tarantula-console-1 tarantula-clickhouse-1; do
  summary=$(run_docker inspect --type container --format 'Image={{.Config.Image}}; id={{.Image}}; state={{.State.Status}}; started={{.State.StartedAt}}; restarts={{.RestartCount}}' "$container" 2>/dev/null) || continue
  record "--- $container ---"
  record "$summary"
  run_docker inspect --type container --format 'Compose project={{index .Config.Labels "com.docker.compose.project"}}; directory={{index .Config.Labels "com.docker.compose.project.working_dir"}}; files={{index .Config.Labels "com.docker.compose.project.config_files"}}' "$container" | records
  run_docker inspect --type container --format '{{range .Mounts}}mount type={{.Type}} name={{.Name}} path={{.Source}} destination={{.Destination}} writable={{.RW}}{{println}}{{end}}{{range $name,$net := .NetworkSettings.Networks}}network={{$name}}{{println}}{{end}}' "$container" | records
  record 'Configured variable names (values omitted):'
  run_docker inspect --type container --format '{{range .Config.Env}}{{println .}}{{end}}' "$container" |
    sed 's/=.*//' | grep -Ei '^(NUXT_|TARANTULA_|PASTIL_|CLICKHOUSE_|ASPNETCORE_)' | sort -u | records
  record 'Error indicators in recent logs (last 24 hours, up to 2000 lines):'
  run_docker logs --since 24h --tail 2000 "$container" 2>&1 |
    grep -Eo 'read_unavailable|journey(_read_timeout|_unavailable|_event_limit)|SqlException|TimeoutException|ETIMEDOUT|ECONNREFUSED|ACCESS_DENIED|UNKNOWN_(TABLE|IDENTIFIER|DATABASE)|MEMORY_LIMIT_EXCEEDED|TOO_MANY_ROWS|TIMEOUT_EXCEEDED|CANNOT_PARSE_TEXT|AUTHENTICATION_FAILED|Code: [0-9]{1,6}' |
    sort | uniq -c | records
done
workdir=$(run_docker inspect --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' tarantula-api-1 2>/dev/null)
files=$(run_docker inspect --format '{{index .Config.Labels "com.docker.compose.project.config_files"}}' tarantula-api-1 2>/dev/null)
if [ -n "$files" ]; then
  record '--- Compose file metadata ---'
  printf '%s\n' "$files" | tr ',' '\n' | while IFS= read -r file; do
    case "$file" in /*) run_read stat -c '%y | %s bytes | %n' -- "$file" 2>/dev/null | records ;; esac
  done
fi
record '--- Backup filenames and metadata ---'
for directory in "$workdir" /var/backups/tarantula /opt/tarantula/backups /srv/tarantula/backups; do
  case "$directory" in
    ''|/) continue ;;
    /*)
      run_read find "$directory" -maxdepth 3 -type f \( -iname '*backup*' -o -iname '*snapshot*' -o -iname '*.dump' -o -iname '*.bak' -o -iname '*.sqlite*' -o -iname '*.sql.gz' \) \
        -printf '%TY-%Tm-%Td %TH:%TM | %s bytes | %p\n' 2>/dev/null | head -n 40 | records
      ;;
  esac
done
if [ "$detailed" = true ]; then
  record '--- Deployed storage and backup scope ---'
  run_docker volume ls --filter name=tarantula --format '{{.Name}}' | records
  settings_mount=$(run_docker inspect --format '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Source}}{{end}}{{end}}' tarantula-console-1 2>/dev/null)
  case "$settings_mount" in
    /var/lib/docker/volumes/tarantula_*/_data)
      run_read find "$settings_mount" -maxdepth 3 -type f -printf '%P | %s bytes | %TY-%Tm-%Td %TH:%TM\n' 2>/dev/null | head -n 100 | records
      ;;
  esac
  for directory in /root/backups /var/backups /srv/backups /opt/backups; do
    run_read find "$directory" -maxdepth 3 -type f -iname '*tarantula*' -printf '%p | %s bytes | %TY-%Tm-%Td %TH:%TM\n' 2>/dev/null | head -n 25 | records
  done
  record '--- Live Compose model ---'
  if [ "$files" = "$workdir/docker-compose.prod.yml" ]; then
    record 'Services:'
    run_docker compose --project-directory "$workdir" -f "$files" config --no-interpolate --services 2>/dev/null | records
    record 'Volumes:'
    run_docker compose --project-directory "$workdir" -f "$files" config --no-interpolate --volumes 2>/dev/null | records
    record 'Git revision:'
    run_read git -C "$workdir" rev-parse --verify HEAD 2>/dev/null | grep -E '^[0-9a-f]{40}$' | records
    for subdir in src console/server; do
      run_read grep -R -l -I --include='*.cs' --include='*.ts' 'read_unavailable' "$workdir/$subdir" 2>/dev/null | head -n 15 | records
    done
  fi
  record '--- Reverse proxy files for t.pastil.pet ---'
  run_read grep -R -l -I 't.pastil.pet' /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null | head -n 15 | records
fi

run_clickhouse() {
  run_docker exec tarantula-clickhouse-1 clickhouse-client --receive_timeout 8 --send_timeout 8 --query "$1"
}
if run_docker inspect --format '{{.State.Running}}' tarantula-clickhouse-1 2>/dev/null | grep -qx true; then
  record '--- Local ClickHouse query metadata ---'
  log_exists=$(run_clickhouse "EXISTS TABLE system.query_log FORMAT TSV" 2>/dev/null)
  case "$log_exists" in 0|1) record "system.query_log exists: $log_exists" ;; *) record 'Could not verify query_log availability.' ;; esac
  if [ "$log_exists" = 1 ]; then
    run_clickhouse "SELECT event_time, exception_code, query_duration_ms, read_rows FROM system.query_log WHERE event_date >= yesterday() AND event_time >= now() - INTERVAL 24 HOUR AND exception_code != 0 AND positionCaseInsensitive(query, 'tarantula') > 0 ORDER BY event_time DESC LIMIT 12 FORMAT TSV" 2>&1 |
      grep -Eo '^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9:]{8}[[:space:]][0-9]+[[:space:]][0-9]+[[:space:]][0-9]+$|Code: [0-9]{1,6}|ACCESS_DENIED|AUTHENTICATION_FAILED|UNKNOWN_TABLE|Connection refused|Timeout exceeded' | records
  fi
  if [ "$detailed" = true ]; then
    record 'ClickHouse version and server time UTC:'
    run_clickhouse "SELECT version(), now('UTC') FORMAT TSV" 2>/dev/null | records
    record 'Tarantula table names and engine:'
    run_clickhouse "SELECT database, name, engine FROM system.tables WHERE database = 'tarantula' ORDER BY name LIMIT 35 FORMAT TSV" 2>/dev/null | records
    record 'Event table column names and types:'
    run_clickhouse "SELECT name, type FROM system.columns WHERE database = 'tarantula' AND table = 'events' ORDER BY position FORMAT TSV" 2>/dev/null | records
    record 'Active part row counts on disk:'
    run_clickhouse "SELECT database, table, sum(rows), count() FROM system.parts WHERE active AND database = 'tarantula' GROUP BY database, table ORDER BY table LIMIT 35 FORMAT TSV" 2>/dev/null | records
    record 'ClickHouse recent error counters (server-wide, may include diagnostics):'
    run_clickhouse "SELECT name, code, value, toTimeZone(last_error_time,'UTC') FROM system.errors WHERE value > 0 ORDER BY last_error_time DESC LIMIT 22 FORMAT TSV" 2>/dev/null | records
    record 'ClickHouse low-memory overrides (numeric settings only):'
    run_read grep -hoE '<(log_queries|max_memory_usage|max_memory_usage_for_user|max_server_memory_usage|max_execution_time|max_rows_to_read|max_bytes_to_read|max_threads)>[0-9]+</[a-z_]+>' \
      "$workdir/clickhouse-low-memory.xml" "$workdir/users-low-memory.xml" 2>/dev/null | sort -u | records
    record 'ClickHouse server error-file indicators (last 500 lines):'
    run_docker exec tarantula-clickhouse-1 tail -n 500 /var/log/clickhouse-server/clickhouse-server.err.log 2>/dev/null |
      grep -Eo 'Code: [0-9]{1,6}|ACCESS_DENIED|UNKNOWN_(TABLE|IDENTIFIER|DATABASE)|MEMORY_LIMIT_EXCEEDED|TOO_MANY_ROWS|TIMEOUT_EXCEEDED|CANNOT_PARSE_TEXT|AUTHENTICATION_FAILED' |
      sort | uniq -c | records
  fi
fi
record 'Read-only inventory finished.'
'@

Write-Host 'Read-only Tarantula inventory. Enter the existing SSH password only in this terminal if OpenSSH asks.'
Write-Host "Output file: $OutputPath"
if ($UseApprovedSudo -or $InteractiveSudo) {
    $remote=$remote.Replace('docker_via_sudo=false', 'docker_via_sudo=false
if ! docker ps -q --filter "name=tarantula" >/dev/null 2>&1; then docker_via_sudo=true; fi
record "Using sudo authorization: $docker_via_sudo"')
}
$payload = $remote.Replace("`r", '') + "`n# End of read-only inventory"
$payload = "detailed=$($Detailed.IsPresent.ToString().ToLowerInvariant())`n$payload"
$sshOptions = @('-p', $Port, '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=10', '-o', 'NumberOfPasswordPrompts=1')
if ($InteractiveSudo) {
    $payload = $payload.Replace('sudo -n docker', 'sudo docker').Replace('sudo -n "$@"', 'sudo "$@"')
    $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($payload))
    $settings = [System.Diagnostics.ProcessStartInfo]::new()
    $settings.FileName = (Get-Command ssh -CommandType Application).Source
    $settings.Arguments = "-tt $($sshOptions -join ' ') $User@$Server `"printf %s $encoded | base64 -d | sh -s`""
    $settings.UseShellExecute = $false
    $settings.RedirectStandardOutput = $true
    $process = [System.Diagnostics.Process]::Start($settings)
    $writer = [System.IO.StreamWriter]::new($OutputPath, $false)
    $line = [System.Text.StringBuilder]::new()
    try {
        while (($character = $process.StandardOutput.Read()) -ge 0) {
            [Console]::Write([char]$character)
            if ($character -eq 10) {
                $record = $line.ToString().TrimEnd("`r")
                if ($record.StartsWith('TARANTULA: ')) { $writer.WriteLine($record.Substring(11)); $writer.Flush() }
                $null = $line.Clear()
            } elseif ($line.Length -lt 4096) {
                $null = $line.Append([char]$character)
            }
        }
        $process.WaitForExit()
        $sshExit = $process.ExitCode
    } finally { $writer.Dispose(); $process.Dispose() }
} else {
    $payload | & ssh -T @sshOptions "$User@$Server" 'sh -s' | Tee-Object -FilePath $OutputPath
    $sshExit = $LASTEXITCODE
}
[System.IO.File]::WriteAllText("$OutputPath.status", [string]$sshExit)
if ($sshExit -ne 0) { Write-Warning "SSH or read-only inventory exited with code $sshExit." }
