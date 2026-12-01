#!/usr/bin/env bash
pkill -f 'uvicorn app.main:app' || true
