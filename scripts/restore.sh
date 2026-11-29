#!/usr/bin/env bash
# =============================================================================
# Discipline OS — Backup Verification & Restore Script
# Modes:
#   1) Isolated restore verification test (SAFE — creates & drops temp DB):
#      ./scripts/restore.sh --verify-isolated /opt/discipline-os/backups/discipline-os-db-TIMESTAMP.dump
#   2) Full restore (DESTRUCTIVE to Discipline OS DB only — requires --confirm-restore):
#      ./scripts/restore.sh --confirm-restore /path/to/db.dump [/path/to/storage.tar.gz]
# NEVER touches MeroPharma containers, databases, or volumes.
# =============================================================================
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/discipline-os}"
ENV_FILE="${APP_DIR}/.env"

if [[ -f "${ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
fi

PG_CONTAINER="discipline-os-postgres"
STORAGE_VOLUME="discipline-os-storage"
MODE="${1:-}"
DB_DUMP="${2:-}"
STORAGE_ARCHIVE="${3:-}"

if [[ -z "${MODE}" || -z "${DB_DUMP}" || ! -f "${DB_DUMP}" ]]; then
  echo "Usage:"
  echo "  $0 --verify-isolated <db.dump>"
  echo "  $0 --confirm-restore <db.dump> [storage.tar.gz]"
  exit 1
fi

if [[ "${MODE}" == "--verify-isolated" ]]; then
  TEST_DB="discipline_os_restore_test_$(date +%s)"
  echo "[1/4] Creating isolated temporary database ${TEST_DB}..."
  docker exec "${PG_CONTAINER}" psql -U "${POSTGRES_USER}" -d postgres -c "CREATE DATABASE \"${TEST_DB}\";"

  cleanup() {
    docker exec "${PG_CONTAINER}" psql -U "${POSTGRES_USER}" -d postgres -c "DROP DATABASE IF EXISTS \"${TEST_DB}\";" >/dev/null 2>&1 || true
  }
  trap cleanup EXIT

  echo "[2/4] Restoring dump into isolated database ${TEST_DB}..."
  docker exec -i "${PG_CONTAINER}" pg_restore \
    -U "${POSTGRES_USER}" \
    -d "${TEST_DB}" \
    --no-owner \
    --no-acl \
    --exit-on-error < "${DB_DUMP}"

  echo "[3/4] Running table count verification query..."
  docker exec "${PG_CONTAINER}" psql -U "${POSTGRES_USER}" -d "${TEST_DB}" -c \
    "SELECT 'users' AS table_name, COUNT(*) FROM \"User\" UNION ALL SELECT 'tasks', COUNT(*) FROM \"DailyTask\" UNION ALL SELECT 'sync_events', COUNT(*) FROM \"SyncEvent\";"

  echo "[4/4] Cleaning up temporary database ${TEST_DB}..."
  echo "VERIFIED: Dump restored cleanly into an isolated temporary PostgreSQL database."
  exit 0
fi

if [[ "${MODE}" == "--confirm-restore" ]]; then
  echo "Stopping discipline-os-backend before restoring ${POSTGRES_DB}..."
  docker stop discipline-os-backend >/dev/null 2>&1 || true

  echo "Restoring PostgreSQL database ${POSTGRES_DB}..."
  docker exec -i "${PG_CONTAINER}" pg_restore \
    -U "${POSTGRES_USER}" \
    -d "${POSTGRES_DB}" \
    --clean \
    --if-exists \
    --no-owner \
    --no-acl \
    --exit-on-error < "${DB_DUMP}"

  if [[ -n "${STORAGE_ARCHIVE}" && -f "${STORAGE_ARCHIVE}" ]]; then
    echo "Restoring Discipline OS private file storage volume..."
    docker run --rm \
      -v "${STORAGE_VOLUME}:/target" \
      -v "$(dirname "${STORAGE_ARCHIVE}"):/backup:ro" \
      alpine:3.20 \
      sh -c "rm -rf /target/* && tar -xzf /backup/$(basename "${STORAGE_ARCHIVE}") -C /target"
  fi

  echo "Restarting discipline-os-backend..."
  docker start discipline-os-backend
  echo "Restore complete."
  exit 0
fi

echo "Unknown mode: ${MODE}"
exit 1
