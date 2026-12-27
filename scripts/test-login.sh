#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
sh scripts/local-db.sh start
export PATH="$(brew --prefix postgresql@16)/bin:$PATH"
export PGHOST="$PWD/.local-pg" PGPORT=55439 PGUSER="$(id -un)" PGDATABASE=postgres
if [ "$(psql -XAtc "SELECT count(*) FROM pg_database WHERE datname='feeling_login'")" = 0 ]; then
 createdb feeling_login
fi
export DB_DRIVER=postgres DATABASE_URL="host='$PGHOST' port=55439 dbname=feeling_login sslmode=disable"
export HOST=127.0.0.1 PORT=3001 COOKIE_SECURE=false CABO_AI_URL=http://127.0.0.1:8766
go build -o feeling .
exec ./feeling
