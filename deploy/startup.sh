#!/bin/bash
# Chạy trên máy ảo Google Compute Engine mỗi lần khởi động và mỗi lần cập nhật (deploy/gce-deploy.sh đặt file này vào metadata).
# Website Cafe 448 (server/, src/, build/ ở thư mục gốc) chạy bằng Node.js + MySQL, sau Caddy (HTTPS).
#   metadata site=legacy : chạy website cũ (thư mục legacy/). Dữ liệu hai bản nằm chung chỗ nên đổi qua lại được.
# Script này chạy được cả với cách xếp thư mục trước đây (website mới ở app/, website cũ ở thư mục gốc).
# Bản mới luôn được chạy thử ở cổng phụ trước. Chạy thử hỏng thì website đang có vẫn chạy tiếp và bản hỏng bị bỏ qua.
# Mật khẩu được tạo ngay trên máy, nằm trong /etc/cafe448 (chỉ root đọc được), không in ra log.
set -euo pipefail
exec 8>/run/cafe448-deploy.lock; flock 8

APP=/opt/dao-gio-lanh DATA=/var/lib/dao-gio-lanh ETC=/etc/cafe448 STATE=/var/lib/cafe448
MYSQL_PORT=3307 CHECK_PORT=8099
SCRIPT_VERSION=2 # hiện ở /healthz (deploy), để biết máy chủ đã có script nào
export DEBIAN_FRONTEND=noninteractive

say() { echo "[cafe448] $*"; }
meta() { curl -fs -H 'Metadata-Flavor: Google' "http://metadata.google.internal/computeMetadata/v1/instance/attributes/$1" || true; }
REPO="$(meta repo)"; BRANCH="$(meta branch)"; ALLOWED="$(meta allowed-origins)"
REPO="${REPO:-https://github.com/giangbay/dao-gio-lanh.git}"; BRANCH="${BRANCH:-main}"
SITE="$(meta site | tr -cd 'a-z')"
DOMAIN="$(meta domain | tr -cd 'A-Za-z0-9.-' | tr 'A-Z' 'a-z')" # chỉ giữ ký tự hợp lệ
PUBURL="$(meta public-url | tr -cd 'A-Za-z0-9:/._-')"
ADMINS="$(meta admin-users | tr -cd 'A-Za-z0-9_,')" # chỉ website cũ dùng
ADMIN_EMAIL="$(meta admin-email | tr -cd 'A-Za-z0-9@.+_-')"
AUTO_UPDATE="$(meta auto-update | tr -cd '01')" # 0 = tắt tự cập nhật từ GitHub
if [ -n "$DOMAIN" ]; then PORT=8080 HOST=127.0.0.1 PUBURL="${PUBURL:-https://$DOMAIN}"; else PORT=80 HOST=0.0.0.0; fi

# ---- Phần mềm nền ----
apt_ready=""
apt_install() {
  [ -n "$apt_ready" ] || { apt-get update -y; apt_ready=1; }
  apt-get install -y --no-install-recommends "$@"
}
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  apt_install ca-certificates curl gnupg git
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
command -v git >/dev/null || apt_install git
id game >/dev/null 2>&1 || useradd --system --home "$DATA" --shell /usr/sbin/nologin game
mkdir -p "$DATA" && chown game:game "$DATA" && chmod 700 "$DATA"
install -d -m 700 "$ETC" "$STATE"
# MySQL và Node cùng chạy trên máy nhỏ: có thêm 1 GB swap để không bị thiếu bộ nhớ lúc cập nhật.
if [ "$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)" -lt 3000 ] && [ -z "$(swapon --noheadings --show)" ]; then
  { fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap -q /swapfile && swapon /swapfile; } || say "Không bật được swap, vẫn chạy tiếp."
fi

# ---- Mã nguồn ----
commit() { git -C "$APP" rev-parse "$1" 2>/dev/null; }
# Hai cách xếp thư mục: website mới ở gốc và website cũ ở legacy/, hoặc (trước đây) app/ và gốc.
app_dir() { if [ -f "$APP/server/index.js" ]; then echo "$APP"; else echo "$APP/app"; fi; }
legacy_dir() { if [ -f "$APP/legacy/server.js" ]; then echo "$APP/legacy"; else echo "$APP"; fi; }
# Lúc dời thư mục, website đang chạy vẫn đọc ảnh và bài viết ở chỗ cũ cho tới khi khởi động lại: nối tạm chỗ cũ sang chỗ mới.
BRIDGES=("app/build:build" "app/public:public" "web/content:content" "ops:content/ops")
drop_bridges() {
  local pair
  for pair in "${BRIDGES[@]}"; do if [ -L "$APP/${pair%%:*}" ]; then rm "$APP/${pair%%:*}"; fi; done
  rmdir "$APP/web" 2>/dev/null || true
}
add_bridges() {
  local pair old
  systemctl is-active -q cafe448 && [ "$(app_dir)" = "$APP" ] || return 0
  for pair in "${BRIDGES[@]}"; do
    old="$APP/${pair%%:*}"
    if [ ! -e "$old" ] && [ -e "$APP/${pair#*:}" ]; then mkdir -p "$(dirname "$old")" && ln -s "$APP/${pair#*:}" "$old"; fi
  done
}
use_commit() { drop_bridges; git -C "$APP" reset --hard "$1"; add_bridges; }
if [ -d "$APP/.git" ]; then
  git -C "$APP" fetch --depth 1 origin "$BRANCH"
  if [ "$SITE" != legacy ] && [ "$(commit FETCH_HEAD)" = "$(cat "$STATE/bad-commit" 2>/dev/null)" ]; then
    say "Bỏ qua bản $(commit FETCH_HEAD | cut -c1-7): lần trước chạy thử bị lỗi."
  else
    use_commit FETCH_HEAD
  fi
else
  git clone --depth 1 --branch "$BRANCH" "$REPO" "$APP"
fi

install_deps() { # chỉ cài lại khi danh sách thư viện hoặc bản Node đổi
  local dir="$1" mark want
  mark="$dir/node_modules/.da-cai"
  want="$(sha256sum < "$dir/package-lock.json") $(node --version)"
  [ "$(cat "$mark" 2>/dev/null)" = "$want" ] && return 0
  (cd "$dir" && npm ci --omit=dev --no-audit --no-fund) && echo "$want" > "$mark"
}

# ---- MySQL (chỉ nghe trên máy này) ----
random_text() { head -c 600 /dev/urandom | tr -dc 'abcdefghjkmnpqrstuvwxyz23456789' | cut -c1-"$1"; }
create_secrets() {
  [ -f "$ETC/app.env" ] && [ -f "$ETC/mysql.env" ] && return 0
  local password admin
  password="$(random_text 40)"; admin="$(random_text 16 | sed 's/..../&-/g; s/-$//')"
  (
    umask 077
    printf 'MYSQL_ROOT_PASSWORD=%s\nMYSQL_DATABASE=cafe448\nMYSQL_USER=cafe448\nMYSQL_PASSWORD=%s\n' "$(random_text 40)" "$password" > "$ETC/mysql.env"
    printf 'MYSQL_HOST=127.0.0.1\nMYSQL_PORT=%s\nMYSQL_DATABASE=cafe448\nMYSQL_USER=cafe448\nMYSQL_PASSWORD=%s\nADMIN_EMAIL=%s\nADMIN_PASSWORD=%s\n' \
      "$MYSQL_PORT" "$password" "${ADMIN_EMAIL:-toidencafe@gmail.com}" "$admin" > "$ETC/app.env"
  )
}
mysql_ready() { docker exec cafe448-mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -h127.0.0.1 -u"$MYSQL_USER" -e "SELECT 1" "$MYSQL_DATABASE"' >/dev/null 2>&1; }
start_mysql() {
  command -v docker >/dev/null || apt_install docker.io apparmor || return 1
  systemctl enable --now docker || return 1
  if ! docker inspect cafe448-mysql >/dev/null 2>&1; then
    local image="" candidate
    for candidate in mysql:8.4 mirror.gcr.io/library/mysql:8.4 public.ecr.aws/docker/library/mysql:8.4; do
      if docker pull -q "$candidate"; then image="$candidate"; break; fi
    done
    [ -n "$image" ] || { say "Không tải được MySQL."; return 1; }
    docker run -d --name cafe448-mysql --restart unless-stopped \
      -p "127.0.0.1:$MYSQL_PORT:3306" -v "$STATE/mysql:/var/lib/mysql" --env-file "$ETC/mysql.env" \
      --log-opt max-size=10m --log-opt max-file=3 "$image" \
      --performance-schema=OFF --innodb-buffer-pool-size=64M --max-connections=60 --disable-log-bin >/dev/null || return 1
  fi
  docker start cafe448-mysql >/dev/null || return 1
  local i
  for i in $(seq 1 90); do mysql_ready && return 0; sleep 2; done
  say "MySQL chưa sẵn sàng sau 3 phút."; docker logs --tail 20 cafe448-mysql; return 1
}

# ---- Dịch vụ ----
write_app_unit() { # tên, cổng, địa chỉ nghe, Restart=
  cat > "/etc/systemd/system/$1.service" <<UNIT
[Unit]
Description=Cafe 448 ($1)
After=network-online.target docker.service
Wants=network-online.target docker.service

[Service]
User=game
WorkingDirectory=$(app_dir)
Environment=DEPLOY_SCRIPT=$SCRIPT_VERSION NODE_ENV=production PORT=$2 HOST=$3 DATA_DIR=$DATA APP_URL=$PUBURL
EnvironmentFile=$ETC/app.env
# Gmail gửi thư: GMAIL_USER, GMAIL_APP_PASSWORD (đã có sẵn từ website cũ)
EnvironmentFile=-$DATA/pos.env
ExecStart=/usr/bin/node server/index.js --production
Restart=$4
RestartSec=3
TimeoutStopSec=20
AmbientCapabilities=CAP_NET_BIND_SERVICE
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$DATA
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT
}
write_legacy_unit() {
  local listen="PORT=80"
  if [ -n "$DOMAIN" ]; then listen="PORT=8080 HOST=127.0.0.1 TRUST_PROXY=1"; ALLOWED="${ALLOWED:+$ALLOWED,}https://$DOMAIN"; fi
  cat > /etc/systemd/system/dao-gio-lanh.service <<UNIT
[Unit]
Description=Cafe 448 (website cu)
After=network-online.target
Wants=network-online.target

[Service]
User=game
WorkingDirectory=$(legacy_dir)
Environment=NODE_ENV=production $listen DATA_DIR=$DATA ALLOWED_ORIGINS=$ALLOWED
Environment=ADMIN_USERS=$ADMINS PUBLIC_URL=$PUBURL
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
}
write_units() {
  write_legacy_unit
  write_app_unit cafe448 "$PORT" "$HOST" always
  write_app_unit cafe448-check "$CHECK_PORT" 127.0.0.1 no
}
write_units

cat > /usr/local/bin/cafe448-backup <<'BACKUP'
#!/bin/bash
# Sao lưu cơ sở dữ liệu: cafe448-backup <nhãn> <số bản giữ lại>
set -euo pipefail
umask 077
LABEL="${1:-tay}" KEEP="${2:-7}" DIR=/var/lib/cafe448/backups
mkdir -p "$DIR"
FILE="$DIR/$LABEL-$(date +%Y%m%d-%H%M%S).sql.gz"
trap 'rm -f "$FILE.tmp"' EXIT
docker exec cafe448-mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" exec mysqldump --single-transaction --no-tablespaces -h127.0.0.1 -u"$MYSQL_USER" "$MYSQL_DATABASE"' | gzip > "$FILE.tmp"
mv "$FILE.tmp" "$FILE"
find "$DIR" -name "$LABEL-*.sql.gz" | sort -r | tail -n +"$((KEEP + 1))" | xargs -r rm --
echo "Đã sao lưu: $FILE"
BACKUP
cat > /usr/local/bin/cafe448-status <<'STATUS'
#!/bin/bash
# Website nào đang chạy. Thêm --login để xem tài khoản quản trị ban đầu.
if systemctl is-active -q cafe448; then NAME="website mới"; elif systemctl is-active -q dao-gio-lanh; then NAME="website cũ"; else NAME="KHÔNG CÓ WEBSITE NÀO"; fi
echo "Đang chạy: $NAME, bản $(git -C /opt/dao-gio-lanh rev-parse --short=7 HEAD)"
BAD="$(cat /var/lib/cafe448/bad-commit 2>/dev/null)" && [ -n "$BAD" ] && echo "Bản ${BAD:0:7} chạy thử bị lỗi nên không dùng. Xem lỗi: sudo journalctl -u cafe448-check -n 50"
if [ "${1:-}" = "--login" ] && [ -f /etc/cafe448/app.env ]; then
  echo "Trang quản trị: /admin"
  sed -n 's/^ADMIN_EMAIL=/  Email: /p; s/^ADMIN_PASSWORD=/  Mật khẩu ban đầu: /p' /etc/cafe448/app.env
fi
exit 0
STATUS
# Cứ 5 phút xem GitHub có gì mới. Bài blog và báo cáo được đọc thẳng từ file nên không phải khởi động lại website.
cat > /usr/local/bin/dao-gio-lanh-update <<'UPDATE'
#!/bin/bash
set -euo pipefail
exec 9>/run/dao-gio-lanh-update.lock; flock -n 9 || exit 0
BRANCH="$(curl -fs -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/attributes/branch || true)"
cd /opt/dao-gio-lanh
git fetch -q --depth 1 origin "${BRANCH:-main}"
NEW="$(git rev-parse FETCH_HEAD)"
[ "$(git rev-parse HEAD)" = "$NEW" ] && exit 0
if systemctl is-active -q cafe448; then
  [ "$NEW" = "$(cat /var/lib/cafe448/bad-commit 2>/dev/null || true)" ] && exit 0
  if git diff --quiet HEAD FETCH_HEAD -- server src build package-lock.json content/cafe-data.json app cafe-data.json; then
    exec 8>/run/cafe448-deploy.lock; flock 8
    git reset -q --hard "$NEW"; git tag -f last-good >/dev/null
    rm -f /var/lib/cafe448/bad-commit
    echo "Đã lấy nội dung mới ${NEW:0:7}, không cần khởi động lại."
    exit 0
  fi
else
  for f in legacy/server.js legacy/cms.js server.js cms.js; do
    if git cat-file -e "FETCH_HEAD:$f" 2>/dev/null && ! git show "FETCH_HEAD:$f" | node --check - 2>/dev/null; then
      echo "Bỏ qua bản ${NEW:0:7}: $f lỗi cú pháp"; exit 1
    fi
  done
fi
echo "Cập nhật $(git rev-parse --short HEAD) -> ${NEW:0:7}"
exec google_metadata_script_runner startup
UPDATE
chmod 755 /usr/local/bin/cafe448-backup /usr/local/bin/cafe448-status /usr/local/bin/dao-gio-lanh-update

write_timer() { # tên, lệnh, mô tả, dòng lịch
  printf '[Unit]\nDescription=%s\nAfter=network-online.target\n[Service]\nType=oneshot\nExecStart=%s\n' "$3" "$2" > "/etc/systemd/system/$1.service"
  printf '[Unit]\nDescription=%s\n[Timer]\n%b\n[Install]\nWantedBy=timers.target\n' "$3" "$4" > "/etc/systemd/system/$1.timer"
}
write_timer dao-gio-lanh-update /usr/local/bin/dao-gio-lanh-update "Cafe 448: lay ban moi tu GitHub" 'OnBootSec=5min\nOnUnitActiveSec=5min'
write_timer cafe448-backup "/usr/local/bin/cafe448-backup dem 7" "Cafe 448: sao luu moi dem" 'OnCalendar=*-*-* 03:30:00 Asia/Ho_Chi_Minh\nPersistent=true'
systemctl daemon-reload

# ---- HTTPS ----
# Làm trước khi đổi website: nhờ vậy vài giây đổi bản, khách chỉ chờ chứ không gặp lỗi.
if [ -n "$DOMAIN" ]; then
  if ! command -v caddy >/dev/null; then
    apt_install debian-keyring debian-archive-keyring apt-transport-https gnupg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -y && apt-get install -y caddy
  fi
  {
    # Lúc website khởi động lại vài giây, Caddy giữ khách chờ thay vì báo lỗi.
    printf '%s {\n\tencode zstd gzip\n\treverse_proxy 127.0.0.1:8080 {\n\t\tlb_try_duration 30s\n\t}\n}\n' "$DOMAIN"
    # www chỉ bật khi tên miền đã có bản ghi, để không xin chứng chỉ vô ích.
    if getent ahosts "www.$DOMAIN" >/dev/null; then printf 'www.%s {\n\tredir https://%s{uri} permanent\n}\n' "$DOMAIN" "$DOMAIN"; fi
  } > /etc/caddy/Caddyfile
  systemctl enable --quiet caddy && systemctl reload-or-restart caddy
elif systemctl list-unit-files caddy.service >/dev/null 2>&1; then
  systemctl disable --now caddy || true # bỏ tên miền: trả cổng 80 cho website
fi

# ---- Chạy website ----
healthy() { # cổng, dịch vụ: chờ tới khi website nối được cơ sở dữ liệu và trang chủ có nội dung
  local i page
  for i in $(seq 1 60); do
    if curl -fs -m 5 -o /dev/null "http://127.0.0.1:$1/healthz"; then
      page="$(curl -fs -m 10 "http://127.0.0.1:$1/" || true)"
      if [[ "$page" == *"<h1"* ]]; then return 0; fi
    fi
    if systemctl is-failed -q "$2"; then return 1; fi
    sleep 1
  done
  return 1
}
check_new() { # chạy thử ở cổng phụ, website đang có không bị đụng tới
  local result=0
  install_deps "$(app_dir)" || return 1
  systemctl reset-failed cafe448-check 2>/dev/null || true
  systemctl restart cafe448-check || return 1
  healthy "$CHECK_PORT" cafe448-check || { result=1; journalctl -u cafe448-check -n 25 --no-pager || true; }
  systemctl stop cafe448-check || true
  return "$result"
}
use_new() {
  systemctl stop dao-gio-lanh 2>/dev/null || true
  systemctl disable --quiet dao-gio-lanh 2>/dev/null || true
  systemctl enable --quiet cafe448
  systemctl restart cafe448
  healthy "$PORT" cafe448
}
use_legacy() {
  install_deps "$(legacy_dir)"
  systemctl stop cafe448 2>/dev/null || true
  systemctl disable --quiet cafe448 2>/dev/null || true
  systemctl enable --quiet dao-gio-lanh
  systemctl restart dao-gio-lanh
}

failed=""
if [ "$SITE" = legacy ]; then
  use_legacy
  say "Đang chạy website cũ."
elif create_secrets && start_mysql; then
  if systemctl is-active -q cafe448; then cafe448-backup cap-nhat 5 || say "Không sao lưu được trước khi cập nhật."; fi
  NOW="$(commit HEAD)"
  if check_new && use_new; then
    git -C "$APP" tag -f last-good >/dev/null
    rm -f "$STATE/bad-commit"
    # Website đã chạy ở chỗ mới: bỏ các lối nối tạm và phần còn sót của thư mục app/ cũ.
    drop_bridges
    if [ "$(app_dir)" = "$APP" ] && [ -d "$APP/app" ] && [ ! -e "$APP/app/package.json" ]; then rm -rf "$APP/app"; fi
    say "Website mới đang chạy, bản ${NOW:0:7}."
  else
    failed=1
    GOOD="$(commit 'refs/tags/last-good^{commit}' || true)"
    if [ "$GOOD" = "$NOW" ]; then
      say "Bản ${NOW:0:7} trước đây chạy tốt nhưng giờ chưa trả lời. Xem: journalctl -u cafe448 -n 50"
      systemctl is-active -q cafe448 || systemctl restart cafe448
    else
      echo "$NOW" > "$STATE/bad-commit"
      if [ -n "$GOOD" ]; then
        say "Bản ${NOW:0:7} chạy thử bị lỗi. Giữ bản ${GOOD:0:7}."
        use_commit "$GOOD"
        write_units; systemctl daemon-reload # bản trước có thể xếp thư mục theo cách khác
        install_deps "$(app_dir)"
        # Khởi động lại để website và file trên đĩa chắc chắn cùng một bản.
        use_new || say "Bản ${GOOD:0:7} cũng chưa trả lời. Xem: journalctl -u cafe448 -n 50"
      else
        say "Website mới chưa chạy được. Giữ website cũ."
        use_legacy
      fi
    fi
  fi
else
  failed=1
  say "Chưa dựng được MySQL."
  systemctl is-active -q cafe448 || use_legacy
fi

if [ "$SITE" = legacy ]; then systemctl disable --now cafe448-backup.timer 2>/dev/null || true; else systemctl enable --quiet --now cafe448-backup.timer; fi
if [ "$AUTO_UPDATE" = 0 ]; then systemctl disable --now dao-gio-lanh-update.timer || true; else systemctl enable --quiet --now dao-gio-lanh-update.timer; fi
[ -z "$failed" ] || exit 1
