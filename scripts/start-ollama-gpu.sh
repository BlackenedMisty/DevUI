#!/usr/bin/env bash
set -euo pipefail
# Use existing container image on NAS; do NOT pull ollama/ollama from public.
IMAGE=10.0.0.10:5000/docker/ollama:latest
if docker inspect docker-gpu >/dev/null 2>&1; then docker start docker-gpu; exit 0; fi
docker run -d --pull=never --name docker-gpu --gpus all \
  -p 127.0.0.1:11436:11434 \
  -v /mnt/fast-ssd-models/ollama:/root/.ollama \
  -e OLLAMA_HOST=127.0.0.1 \
  -e OLLAMA_MAX_LOADED_MODELS=1 \
  -e OLLAMA_NUM_PARALLEL=1 \
  -e OLLAMA_KEEP_ALIVE=30m \
  -e OLLAMA_CONTEXT_LENGTH=65536 \
  "$IMAGE"
