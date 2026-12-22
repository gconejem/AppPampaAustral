#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/opt/pampa-austral/AppPampaAustral"
BACKUP_DIR="/opt/pampa-austral/backups"
RETENTION_DAYS=30
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")

cd "${PROJECT_DIR}"
source .env

mkdir -p "${BACKUP_DIR}"
BACKUP_FILE="${BACKUP_DIR}/pampa_austral_${TIMESTAMP}.sql.gz"

docker compose exec -T db pg_dump -U "${POSTGRES_USER:-pampa}" -d "${POSTGRES_DB:-pampa_austral}" | gzip > "${BACKUP_FILE}"

# Eliminar respaldos con más de 30 días
find "${BACKUP_DIR}" -type f -name "pampa_austral_*.sql.gz" -mtime +${RETENTION_DAYS} -delete

echo "[$(date -Iseconds)] Backup completado: ${BACKUP_FILE}"
