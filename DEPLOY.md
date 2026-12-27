# feeling 服务器部署

适用于一台全新的 Ubuntu 24.04 或 Debian 12/13 服务器，支持 x86_64 和 arm64。需要 sudo、Python 3.11 或以上，以及能访问系统软件源、GitHub、PyPI 和 PyTorch CPU 下载源的网络。安装包已包含 Go 可执行文件、网页和游戏规则。AI 运行在 CPU 上，不需要显卡。给朋友试玩建议预留 2 核 4 GB 内存和 8 GB 可用磁盘，此为起步估算。

以下命令将 `ubuntu` 换成你的 SSH 用户名，`203.0.113.10` 换成公网 IP，`play.example.com` 换成你自己的域名。不要把密码、私钥或数据库连接串发到聊天中。

## 1. Mac 上传安装包

在项目目录执行。已经有 dist/feeling-linux.tar.gz 时可以跳过第一行。若修改了网页、规则或 Go 代码，重新打包。

```sh
sh deploy/build.sh
scp dist/feeling-linux.tar.gz ubuntu@203.0.113.10:~/
ssh ubuntu@203.0.113.10
```

## 2. 服务器首次安装

脚本会安装 PostgreSQL 和 Python 运行环境，创建独立的系统用户、同名数据库角色和空库，下载指定版本的卡波 AI，注册两个 systemd 服务。保留系统默认的 PostgreSQL 本机 Unix socket 同名用户认证。已有 feeling 用户、库或安装目录时会停止。

```sh
mkdir -p ~/feeling-install
cd ~/feeling-install
tar xzf ~/feeling-linux.tar.gz
sudo bash deploy/install.sh
```

**如果想迁移 Mac 上的原账号**，最后一行改用 `sudo bash deploy/install.sh --import-later`，接着按第 3 节做。全新开服直接跳到第 4 节。

如果服务器自带的 Python 低于 3.11（如 Ubuntu 22.04 默认环境），建议选用 Ubuntu 24.04 镜像或自行提供 3.11+ 的 Python 环境。不要在已有站点的服务器上重装系统。

## 3. 可选，导入本地数据

在 Mac 项目目录操作。迁移前暂停开局，避免快照之后有新的操作。导出的文件包含账号、牌局和登录信息，注意妥善保管。导入时会跳过登录会话，所有人需重新登录。

```sh
umask 077
sqlite3 table.db ".backup 'feeling-import.db'"
scp feeling-import.db ubuntu@203.0.113.10:~/
```

在服务器执行。仅支持导入空库；若已经开服并生成练习桌，请新建一个空库，并把命令和 /etc/feeling.env 中的 dbname 一起改为新库名，不要清空已有库。

```sh
sudo install -o feeling -g feeling -m600 ~/feeling-import.db /var/lib/feeling/import.db
sudo -u feeling env DB_DRIVER=postgres DATABASE_URL='host=/var/run/postgresql dbname=feeling user=feeling sslmode=disable' /opt/feeling/feeling -import-sqlite /var/lib/feeling/import.db
sudo systemctl enable --now feeling
```

确认导入完成后，妥善归档或清理临时数据库副本。

## 4. 检查服务

```sh
sudo systemctl status feeling feeling-ai --no-pager
curl -fsS http://127.0.0.1:3000/healthz
curl -fsS http://127.0.0.1:8766/
sudo -u feeling psql -d feeling -c 'SELECT count(*) FROM rooms;'
```

网页健康检查应返回 `ok`，AI 应返回 `champion_v7`。卡波练习桌中，模型实际完成决策后，房间标题旁会显示 AI v7。若出现 AI 策略，查看下方日志。每个服务只运行一个实例。

```sh
sudo journalctl -u feeling -u feeling-ai -n 80 --no-pager
```

若首次安装卡在模型下载，修复网络后可单独重试以下命令。需要迁移时先完成第 3 节再启动 feeling。

```sh
cd /opt/feeling
sudo -u feeling -H sh ai/setup.sh
sudo systemctl enable --now feeling-ai
sudo systemctl enable --now feeling
```

## 5. 让朋友通过域名访问

在 DNS 添加一条 A 记录指向公网 IPv4。只有服务器可通过 IPv6 访问时才增加 AAAA 记录。云安全组和本机防火墙允许入站 TCP 80、443，SSH 管理端口只对自己的来源 IP 开放。无需公开 3000、5432 或 8766。默认开放注册，所有登录玩家均可加入公开房间。只想让朋友访问，可在反向代理增加访问控制。

新服务器可用 Caddy。若已使用 Nginx 或其他面板，把站点反代到 `http://127.0.0.1:3000` 并启用 HTTPS，不要同时启动两个占用 80 和 443 的服务。

```sh
sudo apt-get install -y caddy
sudoedit /etc/caddy/Caddyfile
```

新装的 Caddy 可把默认示例站点改为下面这段。已有其他站点则保留原配置并追加独立的站点块。

```caddyfile
play.example.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000
}
```

```sh
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl enable --now caddy
sudo systemctl reload caddy
curl -fsS https://play.example.com/healthz
```

现在可以打开 https://play.example.com 注册并邀请朋友。域名尚未准备好时，在 Mac 上用 `ssh -N -L 3300:127.0.0.1:3000 ubuntu@203.0.113.10` 临时测试，访问 http://localhost:3300 。服务默认启用 Secure Cookie，若浏览器限制本地 HTTP 登录，请用 HTTPS 正式域名。

## 6. 数据库和备份

使用 `sudoedit /etc/feeling.env` 修改配置，之后执行 `sudo systemctl restart feeling`。只切换连接不会自动搬数据。

| 键 | 含义 |
|---|---|
| DB_DRIVER | postgres 或 sqlite |
| DATABASE_URL | PostgreSQL DSN。本机用 Unix socket，远程建议用数据库服务商提供的 TLS 校验配置 |
| DB | SQLite 路径，systemd 服务使用 /var/lib/feeling/table.db |
| HOST、PORT | 默认 127.0.0.1 和 3000 |
| CABO_AI_URL | http://127.0.0.1:8766，留空则只使用规则策略 |
| COOKIE_SECURE | 正式 HTTPS 环境保持 true |

备份命令在服务器执行。定期将备份保存到服务器之外，并用独立测试库验证恢复。

```sh
umask 077
sudo -u feeling pg_dump -Fc feeling > "feeling-$(date +%F-%H%M).dump"
```

参考 [PostgreSQL 官方安装说明](https://www.postgresql.org/download/linux/ubuntu/)、[Caddy 安装](https://caddyserver.com/docs/install) 和 [Caddy 自动 HTTPS](https://caddyserver.com/docs/automatic-https)。
