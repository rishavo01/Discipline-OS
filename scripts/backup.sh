#!/usr/bin/env bash
# =============================================================================
# Discipline OS — Dedicated Backup Script (PostgreSQL + Private File Storage)
# Strictly scoped ONLY to `discipline-os-postgres` and `discipline-os-storage`.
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

BACKUP_DIR="${BACKUP_DIR:-${APP_DIR}/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
PG_CONTAINER="discipline-os-postgres"
STORAGE_VOLUME="discipline-os-storage"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

DB_DUMP="${BACKUP_DIR}/discipline-os-db-${TIMESTAMP}.dump"
STORAGE_ARCHIVE="${BACKUP_DIR}/discipline-os-storage-${TIMESTAMP}.tar.gz"
CHECKSUM_FILE="${BACKUP_DIR}/discipline-os-${TIMESTAMP}.sha256"

echo "[$(date -u +%FT%TZ)] Starting Discipline OS PostgreSQL backup..."
docker exec "${PG_CONTAINER}" pg_dump \
  -U "${POSTGRES_USER:?POSTGRES_USER is required}" \
  -d "${POSTGRES_DB:?POSTGRES_DB is required}" \
  -Fc \
  --no-owner \
  --no-acl > "${DB_DUMP}"

# Integrity check via pg_restore --list inside container
docker exec -i "${PG_CONTAINER}" pg_restore --list < "${DB_DUMP}" > /dev/null
chmod 600 "${DB_DUMP}"

echo "[$(date -u +%FT%TZ)] Archiving dedicated Discipline OS file storage volume..."
docker run --rm \
  -v "${STORAGE_VOLUME}:/source:ro" \
  -v "${BACKUP_DIR}:/backup" \
  alpine:3.20 \
  tar -czf "/backup/$(basename "${STORAGE_ARCHIVE}")" -C /source .
tar -tzf "${STORAGE_ARCHIVE}" > /dev/null
chmod 600 "${STORAGE_ARCHIVE}"

(
  cd "${BACKUP_DIR}"
  sha256sum "$(basename "${DB_DUMP}")" "$(basename "${STORAGE_ARCHIVE}")" > "$(basename "${CHECKSUM_FILE}")"
  chmod 600 "$(basename "${CHECKSUM_FILE}")"
)

# Optional GPG encryption for off-site transfer
if [[ -n "${BACKUP_GPG_RECIPIENT:-}" ]]; then
  echo "[$(date -u +%FT%TZ)] Encrypting archives for GPG recipient ${BACKUP_GPG_RECIPIENT}..."
  gpg --yes --batch --trust-model always -e -r "${BACKUP_GPG_RECIPIENT}" "${DB_DUMP}"
  gpg --yes --batch --trust-model always -e -r "${BACKUP_GPG_RECIPIENT}" "${STORAGE_ARCHIVE}"
  chmod 600 "${DB_DUMP}.gpg" "${STORAGE_ARCHIVE}.gpg"
fi

echo "[$(date -u +%FT%TZ)] Pruning backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -maxdepth 1 -type f -name 'discipline-os-*' -mtime "+${RETENTION_DAYS}" -delete

echo "[$(date -u +%FT%TZ)] Backup complete & verified:"
echo "  DB Dump:   ${DB_DUMP}"
echo "  Storage:   ${STORAGE_ARCHIVE}"
echo "  Checksums: ${CHECKSUM_FILE}"
