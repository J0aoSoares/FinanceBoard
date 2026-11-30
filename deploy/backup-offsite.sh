#!/bin/sh
set -u

backup_dir="${BACKUP_DIR:-/backups}"
keep_days="${BACKUP_REMOTE_KEEP_DAYS:-90}"
interval_hours="${BACKUP_REMOTE_INTERVAL_HOURS:-6}"
run_once="${BACKUP_REMOTE_RUN_ONCE:-false}"

copy_once() {
  stamp="$(date '+%Y-%m-%d %H:%M')"
  if [ -z "${BACKUP_REMOTE:-}" ]; then
    echo "$stamp AVISO: backup externo não configurado (BACKUP_REMOTE vazio). Os backups estão só neste computador."
    return 0
  fi
  if rclone copy "$backup_dir" "$BACKUP_REMOTE" \
    --include "financeboard-*.sql.gz" --log-level NOTICE; then
    rclone delete "$BACKUP_REMOTE" \
      --include "financeboard-*.sql.gz" --min-age "${keep_days}d" \
      --log-level NOTICE
    echo "$stamp backup externo ok: $BACKUP_REMOTE"
  else
    echo "$stamp backup externo FALHOU: $BACKUP_REMOTE"
    return 1
  fi
}

if [ "$run_once" = "true" ]; then
  copy_once
  exit $?
fi

while true; do
  copy_once || true
  sleep $((interval_hours * 3600))
done
