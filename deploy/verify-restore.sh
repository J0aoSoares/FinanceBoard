#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
backup_dir="${BACKUP_DIR:-$root/backups}"
compose=("$root/deploy/fb.sh")
if [ -n "${FB_COMPOSE:-}" ]; then
  read -r -a compose <<< "$FB_COMPOSE"
fi
check_db="financeboard_restore_check"
current_db="${CURRENT_DB:-\$POSTGRES_DB}"
tables=(companies suppliers categories clients client_contacts projects bills receivables project_billings retainage_releases banks users)

latest="$(ls -1t "$backup_dir"/financeboard-*.sql.gz 2>/dev/null | head -n 1 || true)"
if [ -z "$latest" ]; then
  echo "Nenhum backup encontrado em $backup_dir"
  exit 1
fi

in_postgres() {
  "${compose[@]}" exec -T postgres sh -c "$1"
}

cleanup() {
  in_postgres "dropdb -U \"\$POSTGRES_USER\" --if-exists $check_db; rm -f /tmp/restore-check.sql.gz" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "Backup verificado: $(basename "$latest")"
cleanup
in_postgres "createdb -U \"\$POSTGRES_USER\" $check_db"
"${compose[@]}" cp "$latest" postgres:/tmp/restore-check.sql.gz
if ! in_postgres "set -o pipefail; gunzip -c /tmp/restore-check.sql.gz | psql -U \"\$POSTGRES_USER\" -d $check_db -v ON_ERROR_STOP=1 -q" >/dev/null; then
  echo "FALHA: o backup não pôde ser restaurado"
  exit 1
fi

count() {
  in_postgres "psql -U \"\$POSTGRES_USER\" -d $1 -tAc 'SELECT count(*) FROM \"$2\"'" 2>/dev/null | tr -d '[:space:]'
}

failed=0
printf '%-20s %10s %10s\n' "tabela" "backup" "atual"
for table in "${tables[@]}"; do
  restored="$(count "$check_db" "$table" || true)"
  current="$(count "$current_db" "$table" || true)"
  status=""
  if [ -z "$restored" ]; then
    status="  <- FALTA NO BACKUP"
    failed=1
  elif [ "$restored" = "0" ] && [ -n "$current" ] && [ "$current" != "0" ]; then
    status="  <- VAZIA NO BACKUP"
    failed=1
  fi
  printf '%-20s %10s %10s%s\n' "$table" "${restored:--}" "${current:--}" "$status"
done

if [ "$failed" -ne 0 ]; then
  echo "FALHA: a restauração não confere com o banco atual"
  exit 1
fi
echo "OK: backup restaurado e conferido; banco temporário removido"
