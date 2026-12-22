#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/opt/pampa-austral/AppPampaAustral"
BACKUP_DIR="/opt/pampa-austral/backups"
RETENTION_DAYS=30
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")

cd "${PROJECT_DIR}"

get_env_var() {
  grep -E "^${1}=" .env | tail -n 1 | cut -d '=' -f 2- | tr -d '\r' | sed -E 's/^["'\'']|["'\'']$//g'
}

PG_USER="$(get_env_var POSTGRES_USER)"
PG_DB="$(get_env_var POSTGRES_DB)"
PG_USER="${PG_USER:-pampa}"
PG_DB="${PG_DB:-pampa_austral}"

mkdir -p "${BACKUP_DIR}"
BACKUP_FILE="${BACKUP_DIR}/pampa_austral_${TIMESTAMP}.sql.gz"

docker compose exec -T db pg_dump -U "${PG_USER}" -d "${PG_DB}" | gzip > "${BACKUP_FILE}"

# Eliminar respaldos con más de 30 días
find "${BACKUP_DIR}" -type f -name "pampa_austral_*.sql.gz" -mtime +${RETENTION_DAYS} -delete

echo "[$(date -Iseconds)] Backup completado: ${BACKUP_FILE}"
