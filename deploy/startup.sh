#!/bin/bash
# Chạy trên máy ảo Google Compute Engine mỗi lần khởi động (và khi cập nhật):
# cài Node.js 22, lấy code mới nhất từ GitHub và chạy game như một dịch vụ systemd.
# Có tên miền (metadata domain): Caddy nhận HTTPS ở cổng 443 (tự lấy chứng chỉ Let's Encrypt), game chạy sau ở 127.0.0.1:8080.
# Không có tên miền: game chạy thẳng ở cổng 80 (HTTP, chỉ nên dùng để thử).
set -euo pipefail
meta() { curl -fs -H 'Metadata-Flavor: Google' "http://metadata.google.internal/computeMetadata/v1/instance/attributes/$1" || true; }
REPO="$(meta repo)"; BRANCH="$(meta branch)"; ALLOWED="$(meta allowed-origins)"
ADMINS="$(meta admin-users | tr -cd 'A-Za-z0-9_,')"; PUBURL="$(meta public-url | tr -cd 'A-Za-z0-9:/._-')" # chỉ giữ ký tự hợp lệ
DOMAIN="$(meta domain | tr -cd 'A-Za-z0-9.-' | tr 'A-Z' 'a-z')"
AUTO_UPDATE="$(meta auto-update | tr -cd '01')" # 0 = tắt tự cập nhật từ GitHub
REPO="${REPO:-https://github.com/giangbay/dao-gio-lanh.git}"; BRANCH="${BRANCH:-main}"
APP=/opt/dao-gio-lanh DATA=/var/lib/dao-gio-lanh

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  apt-get update -y && apt-get install -y ca-certificates curl gnupg git
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
command -v git >/dev/null || apt-get install -y git
id game >/dev/null 2>&1 || useradd --system --home "$DATA" --shell /usr/sbin/nologin game
mkdir -p "$DATA" && chown game:game "$DATA" && chmod 700 "$DATA"

if [ -d "$APP/.git" ]; then
  git -C "$APP" fetch --depth 1 origin "$BRANCH" && git -C "$APP" reset --hard FETCH_HEAD
else
  git clone --depth 1 --branch "$BRANCH" "$REPO" "$APP"
fi
cd "$APP" && npm ci --omit=dev --no-audit --no-fund

if [ -n "$DOMAIN" ]; then # HTTPS qua Caddy
  if ! command -v caddy >/dev/null; then
    apt-get install -y debian-keyring debian-archive-keyring apt-transport-https gnupg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -y && apt-get install -y caddy
  fi
  cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
	encode gzip
	reverse_proxy 127.0.0.1:8080
}
CADDY
  LISTEN="PORT=8080 HOST=127.0.0.1 TRUST_PROXY=1"; PUBURL="${PUBURL:-https://$DOMAIN}"
  ALLOWED="${ALLOWED:+$ALLOWED,}https://$DOMAIN"
else
  LISTEN="PORT=80"
fi

cat > /etc/systemd/system/dao-gio-lanh.service <<UNIT
[Unit]
Description=Dao Gio Lanh game server
After=network-online.target
Wants=network-online.target

[Service]
User=game
WorkingDirectory=$APP
Environment=NODE_ENV=production $LISTEN DATA_DIR=$DATA ALLOWED_ORIGINS=$ALLOWED
Environment=ADMIN_USERS=$ADMINS PUBLIC_URL=$PUBURL
# Khoá trang /admin (bắt buộc khi chạy sau HTTPS): thêm dòng ADMIN_KEY=... (từ 12 ký tự) vào $DATA/pos.env
# Số liệu thật của quán: tạo $DATA/pos.env (chmod 600, chủ game) chứa POS_MYSQL_URL=mysql://user:pass@host:3306/db — không để mật khẩu trong metadata
EnvironmentFile=-$DATA/pos.env
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=3
AmbientCapabilities=CAP_NET_BIND_SERVICE
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$DATA
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable dao-gio-lanh
systemctl restart dao-gio-lanh
# Caddy bật sau khi game đã rời cổng 80 (lần đầu chạy không tên miền, game giữ cổng 80)
if [ -n "$DOMAIN" ]; then
  systemctl enable caddy && systemctl reload-or-restart caddy
elif systemctl list-unit-files caddy.service >/dev/null 2>&1; then
  systemctl disable --now caddy || true # bỏ tên miền: trả cổng 80 cho game
fi

# Tự cập nhật: cứ 5 phút xem nhánh trên GitHub có commit mới không; có thì kiểm tra cú pháp rồi chạy lại script này
# (người đang chơi bị ngắt vài giây khi game khởi động lại). Tắt: AUTO_UPDATE=0 bash deploy/gce-deploy.sh
cat > /usr/local/bin/dao-gio-lanh-update <<'UPD'
#!/bin/bash
set -euo pipefail
exec 9>/run/dao-gio-lanh-update.lock; flock -n 9 || exit 0
B="$(curl -fs -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/attributes/branch || true)"
cd /opt/dao-gio-lanh
git fetch -q --depth 1 origin "${B:-main}"
[ "$(git rev-parse HEAD)" = "$(git rev-parse FETCH_HEAD)" ] && exit 0
for f in server.js cms.js; do
  if git cat-file -e "FETCH_HEAD:$f" 2>/dev/null && ! git show "FETCH_HEAD:$f" | node --check - 2>/dev/null; then
    echo "Bỏ qua bản $(git rev-parse --short FETCH_HEAD): $f lỗi cú pháp"; exit 1
  fi
done
echo "Cập nhật $(git rev-parse --short HEAD) -> $(git rev-parse --short FETCH_HEAD)"
exec google_metadata_script_runner startup
UPD
chmod 755 /usr/local/bin/dao-gio-lanh-update
cat > /etc/systemd/system/dao-gio-lanh-update.service <<UNIT
[Unit]
Description=Dao Gio Lanh: cap nhat code moi nhat tu GitHub
After=network-online.target
[Service]
Type=oneshot
ExecStart=/usr/local/bin/dao-gio-lanh-update
UNIT
cat > /etc/systemd/system/dao-gio-lanh-update.timer <<UNIT
[Unit]
Description=Dao Gio Lanh: kiem tra GitHub moi 5 phut
[Timer]
OnBootSec=5min
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
if [ "$AUTO_UPDATE" = "0" ]; then systemctl disable --now dao-gio-lanh-update.timer || true; else systemctl enable --now dao-gio-lanh-update.timer; fi
