#!/usr/bin/env bash
set -euo pipefail
IMAGE=10.0.0.10:5000/docker/ollama:latest
if docker inspect docker-cpu >/dev/null 2>&1; then docker start docker-cpu; exit 0; fi
if docker inspect ollama-cpu >/dev/null 2>&1; then docker start ollama-cpu; exit 0; fi
docker run -d --pull=never --name docker-cpu --restart unless-stopped \
  -p 127.0.0.1:11437:11434 \
  -v /mnt/fast-ssd-models/ollama-cpu:/root/.ollama \
  --add-host nas:10.0.0.10 \
  -e OLLAMA_HOST=0.0.0.0 \
  -e OLLAMA_MAX_LOADED_MODELS=3 \
  -e OLLAMA_NUM_PARALLEL=1 \
  -e OLLAMA_KEEP_ALIVE=30m \
  -e OLLAMA_CONTEXT_LENGTH=65536 \
  "$IMAGE"
