#!/usr/bin/env bash
set -euo pipefail
umask 077
project_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$project_root"
: "${RELEASE_SHA:?Provide the full commit SHA published by the release workflow}"
export DPR_ENV_FILE=${DPR_ENV_FILE:-/opt/dprental/shared/.env}
export DPR_BACKUP_DIR=${DPR_BACKUP_DIR:-/opt/dprental/backups}
exec 9>/opt/dprental/deploy.lock
flock -n 9 || { echo 'Another deployment is already running.' >&2; exit 1; }
python3 scripts/preflight.py --env-file "$DPR_ENV_FILE" --release
bash scripts/compose.sh config --quiet
docker info >/dev/null
# Ensure all images are present before stopping a running release. Reuse images
# already pulled for this immutable SHA when retrying a deployment.
bash scripts/compose.sh --profile migration pull --policy missing --quiet
apps=$(python3 - <<'PY'
import json
services=json.load(open('deploy/services.json'))
print(' '.join('gateway' if s['id']=='gateway' else s['id']+'-service' for s in services), 'payment-integrity frontend caddy')
PY
)
# A release creates brief downtime while writes are quiesced and migrations run.
if [[ -n "$(bash scripts/compose.sh ps -a -q postgres)" ]]; then
    bash scripts/compose.sh up -d --wait postgres
    bash scripts/compose.sh stop $apps
    bash scripts/backup.sh
fi
bash scripts/compose.sh up -d --wait postgres valkey kafka minio meilisearch
while IFS= read -r topic; do
    bash scripts/compose.sh exec -T kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 \
        --create --if-not-exists --partitions 1 --replication-factor 1 --topic "$topic" </dev/null
done < deploy/kafka-topics.txt
bash scripts/compose.sh up --no-deps --force-recreate --exit-code-from db-init db-init
bash scripts/compose.sh up --no-deps --force-recreate --exit-code-from minio-init minio-init
python3 - <<'PY' | while IFS= read -r service; do
import json
for s in json.load(open('deploy/services.json')):
    for context in s['contexts']:
        print('integrity-migrate' if context=='IntegrityDbContext' else s['id']+'-migrate')
PY
    printf 'Running migrations: %s\n' "$service"
    bash scripts/compose.sh --profile migration run --rm --no-deps -T "$service" </dev/null
done
bash scripts/compose.sh up -d --wait --wait-timeout 300
bash scripts/compose.sh exec -T frontend node -e "fetch('http://gateway:8080/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
mapfile -t public_urls < <(python3 - "$DPR_ENV_FILE" <<'PY'
from pathlib import Path
import sys
sys.path.insert(0, 'scripts')
from env import read_env
env = read_env(Path(sys.argv[1]))
print(f"https://{env['APP_DOMAIN']}/")
print(f"https://{env['API_DOMAIN']}/health/ready")
PY
)
[[ ${#public_urls[@]} -eq 2 ]]
for url in "${public_urls[@]}"; do
    curl --fail --silent --show-error --retry 12 --retry-all-errors --retry-delay 5 --max-time 10 "$url" >/dev/null
done
mkdir -p /opt/dprental/shared
printf '%s\n' "$RELEASE_SHA" > /opt/dprental/shared/current-sha
ln -sfn "$project_root" /opt/dprental/current
echo "Deployment healthy: $RELEASE_SHA"
