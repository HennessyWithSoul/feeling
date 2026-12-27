#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ "${FEELING_LOCAL_PG:-1}" = 1 ] && command -v brew >/dev/null && [ -x "$(brew --prefix postgresql@16)/bin/pg_ctl" ];then
 sh scripts/local-db.sh start
 export FEELING_LOCAL_PG=1
fi
go build -tags localdev -o feeling-local .
if [ -x .venv/bin/python ] && [ -z "${CABO_AI_URL:-}" ]; then
 export CABO_AI_URL=http://127.0.0.1:8766
 if ! curl -fsS "$CABO_AI_URL" 2>/dev/null | grep -qx champion_v7; then
  .venv/bin/python ai/worker.py &
  ai=$!
  trap 'kill "$ai" 2>/dev/null || true' EXIT
  curl -fsS --retry 20 --retry-delay 1 --retry-connrefused "$CABO_AI_URL"
 fi
fi
./feeling-local
