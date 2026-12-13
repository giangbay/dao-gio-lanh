#!/bin/bash
# Chạy trên máy ảo Google Compute Engine mỗi lần khởi động (và khi cập nhật):
# cài Node.js 22, lấy code mới nhất từ GitHub và chạy game như một dịch vụ systemd ở cổng 80.
set -euo pipefail
meta() { curl -fs -H 'Metadata-Flavor: Google' "http://metadata.google.internal/computeMetadata/v1/instance/attributes/$1" || true; }
REPO="$(meta repo)"; BRANCH="$(meta branch)"; ALLOWED="$(meta allowed-origins)"
ADMINS="$(meta admin-users | tr -cd 'A-Za-z0-9_,')"; PUBURL="$(meta public-url | tr -cd 'A-Za-z0-9:/._-')" # chỉ giữ ký tự hợp lệ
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

cat > /etc/systemd/system/dao-gio-lanh.service <<UNIT
[Unit]
Description=Dao Gio Lanh game server
After=network-online.target
Wants=network-online.target

[Service]
User=game
WorkingDirectory=$APP
Environment=NODE_ENV=production PORT=80 DATA_DIR=$DATA ALLOWED_ORIGINS=$ALLOWED
Environment=ADMIN_USERS=$ADMINS PUBLIC_URL=$PUBURL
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
