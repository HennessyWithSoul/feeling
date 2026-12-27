#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export PATH="$(brew --prefix postgresql@16)/bin:$PATH"
base="$PWD/.local-pg"
export PGDATA="$base/data" PGHOST="$base" PGPORT=55439 PGUSER="$(id -un)" PGDATABASE=postgres
umask 077
mkdir -p "$base"
case "${1:-start}" in
 stop) exec pg_ctl -D "$PGDATA" stop ;;
 sql) shift; exec psql -X -d feeling_dev "$@" ;;
 start) ;;
 *) echo "usage: $0 start|stop|sql"; exit 1;;
esac
if [ ! -f "$PGDATA/PG_VERSION" ];then
 initdb --locale=C -E UTF8 --auth-local=peer --auth-host=reject -D "$PGDATA" >/dev/null
fi
if ! pg_ctl -D "$PGDATA" status >/dev/null;then
 pg_ctl -D "$PGDATA" -o "-p $PGPORT -h '' -k '$PGHOST'" -l "$base/postgres.log" start
fi
if [ "$(psql -XAtc "SELECT count(*) FROM pg_database WHERE datname='feeling_dev'")" = 0 ];then
 createdb feeling_dev
fi
