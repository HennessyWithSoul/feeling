#!/bin/bash
# First install on a fresh Ubuntu 24.04+ or Debian 12+ host.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $EUID == 0 ]] || { echo '请使用 sudo bash deploy/install.sh'; exit 1; }
case "$(uname -m)" in
 x86_64) arch=amd64;;
 aarch64|arm64) arch=arm64;;
 *) echo '仅支持 amd64 和 arm64';exit 1;;
esac
[[ -f feeling-$arch ]] || { echo '请先解压 Linux 安装包';exit 1; }
if [[ -e /etc/feeling.env || -e /opt/feeling ]] || id feeling &>/dev/null; then
 echo '已存在 feeling 配置、目录或用户。此脚本仅用于首次安装。';exit 1
fi
apt-get update
apt-get install -y git ca-certificates postgresql python3 python3-venv curl
python3 -c 'import sys;assert sys.version_info >= (3,11), "需要 Python 3.11+"'
systemctl enable --now postgresql
if [[ -n "$(runuser -u postgres -- psql -Atqc "SELECT 1 FROM pg_roles WHERE rolname='feeling' UNION SELECT 1 FROM pg_database WHERE datname='feeling'")" ]]; then
 echo '数据库或角色已存在，请手动配置';exit 1
fi
useradd --system --user-group --home-dir /var/lib/feeling --shell /usr/sbin/nologin feeling
install -d -o feeling -g feeling /var/lib/feeling /opt/feeling /opt/feeling/ai
install -m755 "feeling-$arch" /opt/feeling/feeling
install -m644 ai/worker.py ai/setup.sh /opt/feeling/ai/
install -m644 lucide-LICENSE /opt/feeling/
install -m600 deploy/feeling.env.example /etc/feeling.env
install -m644 deploy/*.service /etc/systemd/system/
systemctl daemon-reload
cd /opt/feeling
runuser -u postgres -- createuser feeling
runuser -u postgres -- createdb --owner=feeling feeling
runuser -u feeling -- psql -d feeling -c 'SELECT current_user'
runuser -u feeling -- sh ai/setup.sh || { echo '模型安装失败，参考文档重试';exit 1; }
systemctl enable --now feeling-ai
curl -fsS --retry 30 --retry-delay 2 --retry-connrefused http://127.0.0.1:8766/
if [[ ${1:-} == --import-later ]];then
 echo '等待导入 SQLite，导入后请启动 feeling';exit 0
fi
systemctl enable --now feeling
curl -fsS --retry 10 --retry-delay 1 --retry-connrefused http://127.0.0.1:3000/healthz
