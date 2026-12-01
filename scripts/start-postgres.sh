#!/usr/bin/env bash
set -euo pipefail
docker start client-center-postgres 2>/dev/null || true
