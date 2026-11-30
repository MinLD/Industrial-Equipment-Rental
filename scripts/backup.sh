#!/usr/bin/env bash
set -euo pipefail
umask 077
project_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
backup_root=${DPR_BACKUP_DIR:-/opt/dprental/backups}
mkdir -p "$backup_root"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
# Run after quiescing all API/worker containers for a release backup.
bash "$project_root/scripts/compose.sh" exec -T postgres pg_dumpall -U postgres | gzip > "$backup_root/$stamp-postgres.sql.gz.partial"
gzip -t "$backup_root/$stamp-postgres.sql.gz.partial"
mv "$backup_root/$stamp-postgres.sql.gz.partial" "$backup_root/$stamp-postgres.sql.gz"
printf 'PostgreSQL backup: %s\n' "$backup_root/$stamp-postgres.sql.gz"
object_container=$(bash "$project_root/scripts/compose.sh" ps -a -q minio)
if [[ -n "$object_container" ]]; then
    object_volume=$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$object_container")
    postgres_container=$(bash "$project_root/scripts/compose.sh" ps -q postgres)
    archive_image=$(docker inspect --format '{{.Config.Image}}' "$postgres_container")
    test -n "$object_volume"
    bash "$project_root/scripts/compose.sh" stop minio
    docker run --rm --network none --mount "type=volume,source=$object_volume,target=/backup,readonly" \
        --entrypoint tar "$archive_image" -czf - -C /backup . > "$backup_root/$stamp-minio.tar.gz.partial"
    gzip -t "$backup_root/$stamp-minio.tar.gz.partial"
    mv "$backup_root/$stamp-minio.tar.gz.partial" "$backup_root/$stamp-minio.tar.gz"
    printf 'Object storage backup: %s\n' "$backup_root/$stamp-minio.tar.gz"
fi
