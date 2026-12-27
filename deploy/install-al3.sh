#!/usr/bin/env bash
# New installation only. Reruns after an interrupted installation use our marker.
set -euo pipefail
cd "$(dirname "$0")"
trap 'echo "第 $LINENO 行执行失败，请记录报错。不要删除已有数据库。" >&2' ERR
[[ $EUID == 0 ]] || { echo '请使用 root 运行';exit 1; }
source /etc/os-release
[[ $ID == alinux && $VERSION_ID == 3 && $(uname -m) == x86_64 ]] || {
 echo '本包仅支持 Alibaba Cloud Linux 3 x86_64';exit 1; }
[[ $# == 0 || ( $# == 1 && $1 == --import-later ) ]] || exit 2
sha256sum --quiet -c SHA256SUMS
app=/opt/feeling
marker=$app/.installing-al3
if [[ ! -f $marker ]];then
 if [[ -e $app || -e /etc/feeling.env || -e /var/lib/feeling || -e /var/lib/pgsql/data/PG_VERSION ]] || id feeling &>/dev/null || systemctl is-active --quiet postgresql; then
  echo '发现已有应用、用户或 PostgreSQL 实例，停止首次安装。'; exit 1
 fi
 install -d -m755 "$app"
 touch "$marker"
fi

echo '1/4 安装系统组件，不改默认 Python'
if ! rpm -q postgresql-server >/dev/null 2>&1; then
 for version in 16 15; do
  if dnf -q module info "postgresql:$version" >/dev/null 2>&1; then
   dnf -y module enable "postgresql:$version"
   break
  fi
 done
fi
dnf -y install postgresql-server postgresql python3.11 curl ca-certificates
python3.11 --version
if ! python3.11 -m pip --version;then dnf -y install python3.11-pip;fi
if ! id feeling &>/dev/null;then
 useradd --system --user-group --home-dir /var/lib/feeling --shell /sbin/nologin feeling
fi
install -d -m750 -o feeling -g feeling /var/lib/feeling
install -d -m755 "$app/ai" "$app/.third-party/Cabo/cabo"
install -m755 feeling-amd64 "$app/feeling"
install -m644 ai/worker.py "$app/ai/"
install -m644 cabo/*.py "$app/.third-party/Cabo/cabo/"
install -m644 champion_v7.onnx lucide-LICENSE "$app/"

echo '2/4 安装离线 CPU 推理依赖'
python3.11 -m venv "$app/.venv"
"$app/.venv/bin/python" -m pip install --no-index --no-cache-dir --find-links=./wheels numpy==2.2.6 onnxruntime==1.22.1
"$app/.venv/bin/python" -c 'import onnxruntime, numpy; print("ONNX Runtime",onnxruntime.__version__)'

echo '3/4 初始化本机 PostgreSQL'
if [[ ! -e /var/lib/pgsql/data/PG_VERSION ]];then
 LC_ALL=C.UTF-8 postgresql-setup --initdb
fi
systemctl enable --now postgresql
pg() { (cd / && runuser -u postgres -- "$@"); }
if [[ $(pg psql -XAtqc "SELECT count(*) FROM pg_roles WHERE rolname='feeling'") == 0 ]];then
 pg createuser feeling
fi
if [[ $(pg psql -XAtqc "SELECT count(*) FROM pg_database WHERE datname='feeling'") == 0 ]];then
 pg createdb --template=template0 --encoding=UTF8 --owner=feeling feeling
fi
socket=''
for path in /var/run/postgresql /run/postgresql /tmp;do
 if [[ -S $path/.s.PGSQL.5432 ]];then socket=$path;break;fi
done
[[ -n $socket ]] || { echo '未找到本地 PostgreSQL 套接字';exit 1; }
(cd / && runuser -u feeling -- psql -X -w -h "$socket" -d feeling -c 'SELECT current_user,version();')
if [[ ! -e /etc/feeling.env ]];then
 install -m600 feeling.env.example /etc/feeling.env
 sed -i "s|host=/var/run/postgresql|host=$socket|" /etc/feeling.env
fi
echo '4/4 启动服务'
install -m644 feeling.service feeling-ai.service /etc/systemd/system/
if [[ $socket == /tmp ]];then sed -i 's/PrivateTmp=true/PrivateTmp=false/' /etc/systemd/system/feeling.service;fi
systemctl daemon-reload
wait_for() {
 for ((k=0; k<45; k++));do
  if curl -fs --max-time 3 "http://127.0.0.1:$1/$2";then echo;return 0;fi
  sleep 1
 done
 journalctl -u "$3" -n 20 --no-pager;return 1
}
systemctl enable --now feeling-ai
wait_for 8766 '' feeling-ai
if [[ ${1:-} == --import-later ]];then
 echo '已预留空库，请完成迁移后启动 feeling。'
else
 systemctl enable --now feeling
 wait_for 3000 healthz feeling
 echo '安装完成，网页仅监听 127.0.0.1:3000'
fi
rm -f "$marker"
