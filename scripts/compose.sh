#!/usr/bin/env bash
set -euo pipefail
project_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$project_root"
exec docker compose --env-file "${DPR_ENV_FILE:-$project_root/.env}" -f "$project_root/compose.yaml" "$@"
