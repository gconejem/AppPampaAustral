#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${PROJECT_DIR}"

BRANCH="${1:-$(git rev-parse --abbrev-ref HEAD)}"

echo "=========================================="
echo " Despliegue AppPampaAustral (rama: ${BRANCH})"
echo "=========================================="

echo "[1/6] Respaldando base de datos..."
bash "${PROJECT_DIR}/scripts/backup-db.sh"

echo "[2/6] Descargando cambios desde origin/${BRANCH}..."
git pull --ff-only origin "${BRANCH}"

echo "[3/6] Construyendo imagen de la aplicación..."
docker compose build app

echo "[4/6] Aplicando migraciones de Prisma..."
docker compose run --rm app prisma migrate deploy

echo "[5/6] Levantando contenedores actualizados..."
docker compose up -d

echo "[6/6] Limpiando imágenes antiguas sin uso..."
docker image prune -f

echo "=========================================="
echo " Estado de los servicios:"
echo "=========================================="
docker compose ps
docker compose logs --tail=20 app
