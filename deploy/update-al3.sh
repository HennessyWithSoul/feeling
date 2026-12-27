#!/usr/bin/env bash
# Upgrade an existing deploy/install-al3.sh installation only.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
die() { echo "$*" >&2; exit 1; }
[[ $EUID == 0 && $(uname -m) == x86_64 ]] || die '需要在 x86_64 服务器使用 root 运行'
app=/opt/feeling
envfile=/etc/feeling.env
[[ -x $app/feeling && -f $app/ai/worker.py && -x $app/.venv/bin/python && -f $envfile ]] || die '未找到现有 feeling 安装'
sha256sum -c SHA256SUMS
exec 9>/run/feeling-upgrade.lock
flock -n 9 || die '已有升级任务'
grep -qx 'DB_DRIVER=postgres' "$envfile" && grep -qx 'PORT=3000' "$envfile" || die '数据库或端口和原安装不符，未执行更新'
socket=$(sed -n "s|^DATABASE_URL='host=\(/[^ ]*\) dbname=feeling user=feeling sslmode=disable'$|\1|p" "$envfile")
case "$socket" in /var/run/postgresql|/run/postgresql|/tmp) ;; *) die '未识别原 PostgreSQL 配置，未执行更新';; esac
systemctl is-active --quiet feeling || die '请先检查原服务 systemctl status feeling'
"$app/.venv/bin/python" -c 'import ast, pathlib; ast.parse(pathlib.Path("worker.py").read_text())'
backup=$(mktemp -d "/root/feeling-backup-$(date +%Y%m%d-%H%M%S)-XXXXXX")
echo "备份目录 $backup"
cp -p "$app/feeling" "$backup/feeling"
cp -p "$app/ai/worker.py" "$backup/worker.py"
cp -p "$envfile" "$backup/feeling.env"
replace_files() {
  install -m755 "$1" "$app/.feeling.new"
  install -m644 "$2" "$app/ai/.worker.new"
  mv -f "$app/.feeling.new" "$app/feeling"
  mv -f "$app/ai/.worker.new" "$app/ai/worker.py"
}
recover() {
  trap - EXIT
  set +e
  echo "升级未完成，尝试恢复原程序。备份目录 $backup" >&2
  replace_files "$backup/feeling" "$backup/worker.py"
  systemctl restart feeling-ai
  systemctl restart feeling
  exit 1
}
wait_for() {
  for ((i=0; i<30; i++)); do
    if curl -fs --max-time 2 "http://127.0.0.1:$1" | grep -qx "$2"; then return 0; fi
    sleep 1
  done
  journalctl -u "$3" -n 12 --no-pager >&2
  return 1
}
echo '暂停服务，备份数据库'
trap recover EXIT
systemctl stop feeling
(cd / && runuser -u feeling -- pg_dump -w -h "$socket" -Fc feeling) > "$backup/feeling.dump"
pg_restore -l "$backup/feeling.dump" >/dev/null
replace_files feeling-amd64 worker.py
systemctl restart feeling-ai
wait_for 8766/ champion_v7 feeling-ai
systemctl start feeling
wait_for 3000/healthz ok feeling
trap - EXIT
echo "升级成功，主程序和 AI 检查通过。备份目录 $backup"
