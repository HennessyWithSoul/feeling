# feeling · 阿里云上海 ECS 首次部署

适用 Alibaba Cloud Linux 3 x86_64。建议先给系统盘做快照。安装脚本只适用于未安装 feeling、未初始化 PostgreSQL 的新实例。保留系统 Python 3.6，另装 Python 3.11。2 核、1.8 GiB 内存建议先少量朋友测试，不需要显卡。安装系统包仍需能访问阿里云软件源。

## 1. 上传

请将示例中的 `/path/to/feeling` 和 `YOUR_SERVER_IP` 替换为项目目录和服务器公网 IPv4 地址。若使用 `deploy/public-ip.sh` 配置 HTTPS，请运行 `bash deploy/public-ip.sh YOUR_SERVER_IP`。

在 Mac 终端运行下面两行。若通过阿里云 Workbench 登录且不能直接 SSH，可使用 Workbench 的文件管理把同一个压缩包上传到 /root，然后跳到第 2 节。

```sh
cd /path/to/feeling
scp dist/feeling-alinux3-x86_64.tar.gz root@YOUR_SERVER_IP:/root/
```

## 2. 在服务器 root 终端安装

```sh
mkdir -p /root/feeling-install
cd /root/feeling-install
tar -xzf /root/feeling-alinux3-x86_64.tar.gz
bash install-al3.sh
```

如果要保留本地的账号、好友和房间，最后一行请改为 `bash install-al3.sh --import-later`，然后执行第 3 节。默认直接启动空白新服。

脚本使用 DNF 安装 PostgreSQL 和 Python 3.11，创建本机 feeling 系统用户和同名数据库角色，配置 /etc/feeling.env。网页、规则插件内嵌在 Go 程序中。AI 使用离线的 ONNX 模型与 Python 依赖，安装过程无需 GitHub 和 PyTorch。服务由 systemd 管理。若失败请保留报错和安装目录，排除原因后可以重新运行同一命令。不要删除已有数据库。

## 3. 仅迁移时执行

在 Mac 项目目录暂停开局，运行以下命令。备份含账号和会话信息，妥善保管。导入程序不迁移会话。

```sh
umask 077
sqlite3 table.db ".backup 'feeling-import.db'"
scp feeling-import.db root@YOUR_SERVER_IP:/root/
```

在服务器 root 终端运行以下命令。只支持空目标库。导入成功后用户重新登录。

```sh
install -m600 -o feeling -g feeling /root/feeling-import.db /var/lib/feeling/import.db
cd /opt/feeling
source /etc/feeling.env
runuser -u feeling -- env DB_DRIVER=postgres DATABASE_URL="$DATABASE_URL" ./feeling -import-sqlite /var/lib/feeling/import.db && systemctl enable --now feeling
```

## 4. 验证

在服务器执行。预期两个服务均为 active，两个请求分别得到 ok 和 champion_v7。

```sh
systemctl is-active feeling feeling-ai
curl -fsS http://127.0.0.1:3000/healthz
curl -fsS http://127.0.0.1:8766/
free -h
```

出现异常时查看日志。

```sh
journalctl -u feeling -u feeling-ai -n 50 --no-pager
```

在 Mac 新开一个终端运行以下命令，保持该窗口打开，Chrome 访问 http://localhost:3300 。这要求 Mac 已具备到该云主机的 SSH 登录权限。若通过 Workbench 上传且没有 SSH 权限，先在控制台按自己的登录方式配置 SSH 或使用域名 HTTPS。

```sh
ssh -N -L 3300:127.0.0.1:3000 root@YOUR_SERVER_IP
```

创建卡波练习桌并开局，AI 行动后看房间标题是否显示 AI v7。网页只监听本机 3000，数据库使用本地套接字，AI 仅监听本机 8766。无需把这三个端口加到公网安全组。需要朋友从公网访问时，另配域名、HTTPS 反向代理和访问控制。不要分享 root 登录或 SSH 私钥。

## 5. 维护

修改 /etc/feeling.env 后用 `systemctl restart feeling` 生效。切换数据库不会搬迁数据。数据备份示例在 root 终端运行。

```sh
umask 077
cd /var/lib/feeling
runuser -u feeling -- pg_dump -Fc feeling > "/root/feeling-$(date +%F-%H%M).dump"
```

该包供本项目自用，含 [jiang-bo-yue/Cabo](https://github.com/jiang-bo-yue/Cabo/tree/143d2cf67c7221d1d1606e946db692a72932a64f) 中用于组织观察数据的 Python 文件和由 v7 策略网络转换的模型。未发现独立 LICENSE，公开分发前请确认授权。原始推理程序仍可在 Mac 上使用。
