$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$backupDir = if ($env:BACKUP_DIR) { $env:BACKUP_DIR } else { Join-Path $root 'backups' }
$currentDb = if ($env:CURRENT_DB) { $env:CURRENT_DB } else { '$POSTGRES_DB' }
$checkDb = 'financeboard_restore_check'
$tables = @('companies', 'suppliers', 'categories', 'clients', 'client_contacts', 'projects', 'bills', 'receivables', 'project_billings', 'retainage_releases', 'banks', 'users')

function Invoke-Compose {
  if ($env:FB_COMPOSE_FILE) {
    docker compose -f $env:FB_COMPOSE_FILE @args
  } else {
    & (Join-Path $PSScriptRoot 'fb.ps1') @args
  }
}

function Invoke-Postgres([string]$command) {
  Invoke-Compose exec -T postgres sh -c $command
}

function Remove-CheckDatabase {
  Invoke-Postgres "dropdb -U `"`$POSTGRES_USER`" --if-exists $checkDb; rm -f /tmp/restore-check.sql.gz" 2>$null | Out-Null
}

$latest = Get-ChildItem -Path $backupDir -Filter 'financeboard-*.sql.gz' -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $latest) {
  Write-Host "Nenhum backup encontrado em $backupDir"
  exit 1
}

$failed = $false
try {
  Write-Host "Backup verificado: $($latest.Name)"
  Remove-CheckDatabase
  Invoke-Postgres "createdb -U `"`$POSTGRES_USER`" $checkDb"
  Invoke-Compose cp $latest.FullName postgres:/tmp/restore-check.sql.gz | Out-Null
  Invoke-Postgres "set -o pipefail; gunzip -c /tmp/restore-check.sql.gz | psql -U `"`$POSTGRES_USER`" -d $checkDb -v ON_ERROR_STOP=1 -q" | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Host 'FALHA: o backup não pôde ser restaurado'
    exit 1
  }

  function Get-Count([string]$database, [string]$table) {
    $value = Invoke-Postgres "psql -U `"`$POSTGRES_USER`" -d $database -tAc 'SELECT count(*) FROM `"$table`"'" 2>$null
    if ($LASTEXITCODE -ne 0) { return $null }
    return "$value".Trim()
  }

  Write-Host ('{0,-20} {1,10} {2,10}' -f 'tabela', 'backup', 'atual')
  foreach ($table in $tables) {
    $restored = Get-Count $checkDb $table
    $current = Get-Count $currentDb $table
    $status = ''
    if (-not $restored) {
      $status = '  <- FALTA NO BACKUP'
      $failed = $true
    } elseif ($restored -eq '0' -and $current -and $current -ne '0') {
      $status = '  <- VAZIA NO BACKUP'
      $failed = $true
    }
    $shownRestored = if ($restored) { $restored } else { '-' }
    $shownCurrent = if ($current) { $current } else { '-' }
    Write-Host ('{0,-20} {1,10} {2,10}{3}' -f $table, $shownRestored, $shownCurrent, $status)
  }
} finally {
  Remove-CheckDatabase
}

if ($failed) {
  Write-Host 'FALHA: a restauração não confere com o banco atual'
  exit 1
}
Write-Host 'OK: backup restaurado e conferido; banco temporário removido'
