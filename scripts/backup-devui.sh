#!/usr/bin/env bash
set -euo pipefail
DEST=/mnt/ssd-state/devui-backups
mkdir -p "$DEST"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
FILE="$DEST/devui-$STAMP.sql"
docker exec client-center-postgres pg_dump -U blackmist -d client_center --schema=devui > "$FILE"
chmod 600 "$FILE"
find "$DEST" -name 'devui-*.sql' -mtime +14 -delete
echo "$FILE"
