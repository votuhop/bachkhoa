#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
mkdir -p backups
stamp=$(date -u +%Y%m%dT%H%M%SZ)
# This script targets the local Cloud preview container.
# Quiesce the app during backup to preserve document/database consistency.
docker exec atlas-db pg_dump -U atlas -d atlas -Fc > "backups/database-$stamp.dump"
tar -czf "backups/documents-$stamp.tar.gz" -C storage .
printf 'Saved backup pair: %s\n' "$stamp"
