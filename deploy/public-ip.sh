#!/usr/bin/env bash
# feeling 专用，供仅运行本应用的 Alibaba Cloud Linux 3 新服务器使用。
set -Eeuo pipefail
ip=${1:?请传入服务器公网 IPv4 地址}
[[ $ip =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || { echo 'IPv4 地址格式错误' >&2; exit 1; }

conf=/etc/nginx/conf.d/feeling-ip.conf
cert=/etc/letsencrypt/live/$ip
bot=/opt/feeling-certbot/bin/certbot
die(){ echo "$*" >&2; exit 1; }
trap 'echo "第 $LINENO 行失败，保留上面的错误信息后再排查。" >&2' ERR
[[ $EUID == 0 ]] || die '请在服务器 root 终端执行'
curl -fsS http://127.0.0.1:3000/healthz | grep -qx ok || die '请先启动 feeling'
if [[ ! -f "$conf" ]] && { systemctl is-active --quiet nginx || systemctl is-active --quiet httpd; };then
 die '已有 Web 服务，请保留现有配置并手工合并站点。'
fi
if [[ -e "$conf" ]] && ! grep -qx '# feeling IP managed' "$conf";then
 die '同名文件已存在，停止避免覆盖'
fi
dnf -y install nginx
python3.11 -m venv /opt/feeling-certbot
/opt/feeling-certbot/bin/python -m pip install 'certbot>=5.4'
mkdir -p /usr/share/nginx/html/.well-known/acme-challenge
if systemctl is-active --quiet firewalld; then
 zone=$(firewall-cmd --get-default-zone)
 for service in http https;do
  firewall-cmd --zone="$zone" --add-service="$service"
  firewall-cmd --permanent --zone="$zone" --add-service="$service"
 done
fi
write_config(){
 local tmp
 tmp=$(mktemp)
 cat > "$tmp" <<EOF
# feeling IP managed
server {
    listen 80;
    server_name $ip;
    location ^~ /.well-known/acme-challenge/ { root /usr/share/nginx/html; }
    location / { return 301 https://$ip\$request_uri; }
}
EOF
 if [[ $1 == https ]];then
 cat >> "$tmp" <<EOF
server {
    listen 443 ssl default_server;
    server_name $ip;
    ssl_certificate $cert/fullchain.pem;
    ssl_certificate_key $cert/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $ip;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Real-IP \$remote_addr;
    }
}
EOF
 fi
 install -m644 "$tmp" "$conf"
 rm -f "$tmp"
 nginx -t
 systemctl enable --now nginx
 systemctl reload nginx
}
if [[ ! -f "$cert/fullchain.pem" ]];then
 write_config http
fi
echo '请阅读 Certbot 的提示，自行决定是否同意签发条款。'
"$bot" certonly --preferred-profile shortlived --webroot -w /usr/share/nginx/html --ip-address "$ip" --cert-name "$ip" --keep-until-expiring
write_config https
cat > /etc/systemd/system/feeling-cert.service <<EOF
[Unit]
Description=Renew feeling IP certificate
After=network-online.target nginx.service
[Service]
Type=oneshot
ExecStart=$bot renew --cert-name $ip --quiet --deploy-hook "systemctl reload nginx"
EOF
cat > /etc/systemd/system/feeling-cert.timer <<'EOF'
[Unit]
Description=Check feeling IP certificate twice daily
[Timer]
OnCalendar=*-*-* 00,12:00:00
RandomizedDelaySec=30m
Persistent=true
[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now feeling-cert.timer
curl -fsS --resolve "$ip:443:127.0.0.1" "https://$ip/healthz"
echo "请从另一台设备访问 https://$ip/healthz 验证公网入口。"
