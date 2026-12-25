#!/bin/bash
# Kiểm tra deploy/startup.sh và deploy/gce-deploy.sh với lệnh hệ thống giả: không cần root, Docker hay Google Cloud.
# Chạy: npm run test:deploy
set -uo pipefail
cd "$(dirname "$0")/.."
REAL_GIT="$(command -v git)" REAL_NODE="$(command -v node)" ROOT="$PWD"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
FAILS=0
ok() { if "${@:2}"; then echo "  ✓ $1"; else echo "  ✗ $1"; FAILS=$((FAILS + 1)); fi; }
has() { grep -qF -- "$2" "$1"; }
hasnt() { ! grep -qF -- "$2" "$1"; }
is() { [ "$1" = "$2" ] || { echo "    nhận: $1"; echo "    cần:  $2"; return 1; }; }
mode() { stat -c %a "$1"; }

# ---- Máy giả ----
S="$T/may"; BIN="$T/bin"; mkdir -p "$BIN" "$S"/{etc/systemd/system,etc/caddy,var/lib,opt,usr/local/bin,run,meta,active,enabled}
stub() { { echo '#!/bin/bash'; echo "S='$S'"; cat; } > "$BIN/$1"; chmod +x "$BIN/$1"; }
for name in apt-get useradd chown sleep journalctl fallocate mkswap swapon flock getent npm; do stub "$name" <<< "echo \"$name \$*\" >> \$S/lenh.log"; done
stub id <<< 'exit 0'
stub caddy <<< 'exit 0'
stub docker <<'STUB'
echo "docker $*" >> "$S/lenh.log"
[ -f "$S/mysql-hong" ] && case "$1" in pull|start) exit 1;; esac
if [ "$1" = inspect ]; then [ -f "$S/co-mysql" ]; exit; fi
if [ "$1" = run ]; then touch "$S/co-mysql"; fi
if [ "$1" = exec ] && [[ "$*" == *mysqldump* ]]; then echo "-- du lieu"; fi
exit 0
STUB
stub systemctl <<'STUB'
echo "systemctl $*" >> "$S/lenh.log"
verb="$1"; shift; now=""; names=()
for a in "$@"; do case "$a" in --now) now=1;; -*) ;; *) names+=("${a%.service}");; esac; done
for n in "${names[@]:-}"; do
  case "$verb" in
    start|restart|reload-or-restart) touch "$S/active/$n";;
    stop) rm -f "$S/active/$n";;
    enable) touch "$S/enabled/$n"; [ -z "$now" ] || touch "$S/active/$n";;
    disable) rm -f "$S/enabled/$n"; [ -z "$now" ] || rm -f "$S/active/$n";;
    is-active) [ -f "$S/active/$n" ]; exit;;
    is-failed) [ -f "$S/active/$n" ] && [ -f "$S/opt/dao-gio-lanh/hong" ]; exit;;
  esac
done
exit 0
STUB
stub curl <<'STUB'
url="${@: -1}"
case "$url" in
  *metadata.google.internal*) cat "$S/meta/${url##*/}" 2>/dev/null || exit 22;;
  *127.0.0.1:*) # website "hỏng" khi bản đang có chứa file hong
    [ -f "$S/opt/dao-gio-lanh/hong" ] && exit 7
    # Trong lúc chạy thử bản mới, website đang chạy còn đọc được ảnh và bài viết ở chỗ cũ không?
    [[ "$url" == *:8099/ ]] && [ -f "$S/opt/dao-gio-lanh/app/build/client/anh" ] && [ -f "$S/opt/dao-gio-lanh/app/public/anh2" ] && [ -f "$S/opt/dao-gio-lanh/web/content/blog/a.md" ] && touch "$S/cho-cu-con-doc-duoc"
    [[ "$url" == */healthz ]] || echo '<h1>Cafe 448</h1>';;
esac
STUB
chmod +x "$BIN"/*
# Cùng script thật, chỉ đổi đường dẫn hệ thống vào thư mục tạm.
into_sandbox() { sed -E "s#(^|[^A-Za-z0-9_.}/])/(etc|opt|var/lib|usr/local/bin|run|swapfile)#\1$S/\2#g" "$1"; }
into_sandbox deploy/startup.sh > "$T/startup.sh"
SANDBOX_PATH="$BIN:$S/usr/local/bin:$PATH"
startup() { PATH="$SANDBOX_PATH" bash "$T/startup.sh" > "$T/out.log" 2>&1; }

# ---- Kho mã nguồn giả ----
G="$T/kho"; git() { "$REAL_GIT" -c user.name=t -c user.email=t@example.com -c advice.detachedHead=false "$@"; }
mkdir -p "$G/app"; git init -q -b main "$G"
printf '{}' > "$G/package-lock.json"; printf '{}' > "$G/app/package-lock.json"; mkdir -p "$G/node_modules" "$G/app/node_modules"
touch "$G/node_modules/.giu" "$G/app/node_modules/.giu" "$G/server.js" "$G/cms.js"
mkdir -p "$G/app/build/client" "$G/app/public" "$G/public" "$G/ops"; touch "$G/app/build/client/anh" "$G/app/public/anh2" "$G/public/cu" "$G/ops/status.json"
commit() { git -C "$G" add -A; git -C "$G" commit -qm "$1"; git -C "$G" rev-parse HEAD; }
HEAD_NOW() { git -C "$S/opt/dao-gio-lanh" rev-parse HEAD; }
printf 'file://%s' "$G" > "$S/meta/repo"; printf 'cafe448.test' > "$S/meta/domain"
UNITS="$S/etc/systemd/system"

echo "Website cũ đang chạy, bản mới hỏng ngay lần đầu"
touch "$G/hong"; commit dau >/dev/null; touch "$S/active/dao-gio-lanh"
startup; ok "báo lỗi" test $? -ne 0
ok "website cũ vẫn chạy" test -f "$S/active/dao-gio-lanh"
ok "website mới không được bật" test ! -f "$S/active/cafe448"

echo "Lần đầu chuyển sang website mới"
rm "$G/hong"; A="$(commit tot)"
startup; ok "chạy xong không lỗi" test $? -eq 0
ok "website mới chạy" test -f "$S/active/cafe448"
ok "website cũ dừng và không tự bật lại" test ! -f "$S/active/dao-gio-lanh" -a ! -f "$S/enabled/dao-gio-lanh"
ok "chạy thử xong thì tắt bản thử" test ! -f "$S/active/cafe448-check"
ok "bật sao lưu mỗi đêm" test -f "$S/enabled/cafe448-backup.timer"
ok "website chỉ nghe trong máy, sau Caddy" has "$UNITS/cafe448.service" "PORT=8080 HOST=127.0.0.1"
ok "Caddy phục vụ đúng tên miền" has "$S/etc/caddy/Caddyfile" "cafe448.test {"
ok "MySQL chỉ nghe trong máy" has "$S/lenh.log" "127.0.0.1:3307:3306"
is "$(mode "$S/etc/cafe448") $(mode "$S/etc/cafe448/app.env") $(mode "$S/etc/cafe448/mysql.env")" "700 600 600"; ok "file mật khẩu chỉ root đọc được" test $? -eq 0
secrets="$(sed -n 's/^[A-Z_]*PASSWORD=//p' "$S/etc/cafe448/app.env" "$S/etc/cafe448/mysql.env" | sort -u)"
ok "có 3 mật khẩu, mỗi cái đủ dài" test "$(awk 'length >= 16' <<< "$secrets" | wc -l)" -eq 3
no_leak() { local s; for s in $secrets; do ! grep -rqF -- "$s" "$T/out.log" "$S/lenh.log" "$UNITS" || return 1; done; }
ok "mật khẩu không nằm trong log, lệnh hay file dịch vụ" no_leak

echo "Chạy lại"
before="$(cat "$S/etc/cafe448/app.env")"; runs="$(grep -c 'docker run' "$S/lenh.log")"
startup; ok "chạy xong không lỗi" test $? -eq 0
ok "giữ nguyên mật khẩu" is "$(cat "$S/etc/cafe448/app.env")" "$before"
ok "không tạo thêm MySQL" is "$(grep -c 'docker run' "$S/lenh.log")" "$runs"
ok "sao lưu trước khi cập nhật" test -n "$(ls "$S"/var/lib/cafe448/backups/cap-nhat-*.sql.gz 2>/dev/null)"

echo "Bản mới bị lỗi khi website mới đang chạy"
touch "$G/hong"; B="$(commit hong)"
startup; ok "báo lỗi" test $? -ne 0
ok "giữ bản trước" is "$(HEAD_NOW)" "$A"
ok "website mới vẫn chạy" test -f "$S/active/cafe448"
ok "ghi nhớ bản lỗi" is "$(cat "$S/var/lib/cafe448/bad-commit")" "$B"
startup; ok "lần sau bỏ qua bản lỗi" is "$(HEAD_NOW)" "$A"
ok "và không báo lỗi nữa" has "$T/out.log" "Bỏ qua bản"

echo "Có bản sửa"
rm "$G/hong"; echo sua > "$G/app/sua"; C="$(commit sua)"
startup; ok "dùng bản sửa" is "$(HEAD_NOW)" "$C"
ok "quên bản lỗi" test ! -f "$S/var/lib/cafe448/bad-commit"

echo "SITE=legacy quay về website cũ, rồi bật lại"
printf legacy > "$S/meta/site"; startup
ok "website cũ chạy, website mới dừng" test -f "$S/active/dao-gio-lanh" -a ! -f "$S/active/cafe448"
ok "dữ liệu website mới còn nguyên" is "$(cat "$S/etc/cafe448/app.env")" "$before"
printf new > "$S/meta/site"; startup
ok "website mới chạy lại" test -f "$S/active/cafe448" -a ! -f "$S/active/dao-gio-lanh"

echo "MySQL không khởi động được"
touch "$S/mysql-hong"; startup; ok "báo lỗi" test $? -ne 0
ok "không dừng website đang chạy" test -f "$S/active/cafe448"
rm "$S/mysql-hong"

echo "Tự cập nhật mỗi 5 phút"
into_sandbox "$S/usr/local/bin/dao-gio-lanh-update" > "$T/update.sh"
stub google_metadata_script_runner <<< 'echo "chạy lại startup"'
update() { PATH="$SANDBOX_PATH" bash "$T/update.sh" > "$T/up.log" 2>&1; }
update; ok "không có gì mới thì im lặng" test ! -s "$T/up.log"
mkdir -p "$G/web/content/blog"; echo bai > "$G/web/content/blog/a.md"; D="$(commit bai)"
update; ok "bài blog mới: lấy về, không khởi động lại" is "$(HEAD_NOW) $(grep -c 'không cần khởi động lại' "$T/up.log")" "$D 1"
echo moi > "$G/app/moi"; commit app >/dev/null
update; ok "website đổi: chạy lại startup" has "$T/up.log" "chạy lại startup"

echo "Dời thư mục: website mới từ app/ ra ngoài cùng, website cũ vào legacy/"
WEB="$S/opt/dao-gio-lanh"; folder_of() { sed -n 's/^WorkingDirectory=//p' "$UNITS/$1.service"; }
startup; OLD="$(HEAD_NOW)"; mkdir -p "$WEB/app/node_modules/thu-vien"; rm -f "$S/cho-cu-con-doc-duoc"
ok "trước khi dời, website chạy ở app/" is "$(folder_of cafe448)" "$WEB/app"
mkdir -p "$G/server" "$G/content" "$G/legacy/node_modules"; touch "$G/server/index.js" "$G/legacy/node_modules/.giu"; printf '{"moi":1}' > "$G/package-lock.json"; printf '{}' > "$G/legacy/package-lock.json"
mv "$G/public" "$G/legacy/public"; mv "$G/app/public" "$G/public"; mv "$G/app/build" "$G/build"; mv "$G/web/content/blog" "$G/content/blog"; mv "$G/ops" "$G/content/ops"; mv "$G/server.js" "$G/cms.js" "$G/legacy/"; rm -rf "$G/app" "$G/web"
touch "$G/hong"; commit "doi hong" >/dev/null
startup; ok "bản dời bị lỗi: quay về bản trước" is "$(HEAD_NOW)" "$OLD"
ok "và website lại chạy ở app/" is "$(folder_of cafe448) $(test -f "$S/active/cafe448" && echo chay)" "$WEB/app chay"
ok "không còn lối nối tạm nào" test -z "$(find "$WEB" -type l)"
rm "$G/hong"; E="$(commit "doi tot")"; mkdir -p "$WEB/app/node_modules/thu-vien"
startup; ok "bản dời chạy tốt thì dùng" is "$(HEAD_NOW)" "$E"
ok "website chạy ở thư mục ngoài cùng" is "$(folder_of cafe448) $(test -f "$S/active/cafe448" && echo chay)" "$WEB chay"
ok "trong lúc đổi, chỗ cũ vẫn đọc được" test -f "$S/cho-cu-con-doc-duoc"
ok "đổi xong thì dọn chỗ cũ" test ! -e "$WEB/app" -a ! -e "$WEB/web" -a ! -L "$WEB/ops"
into_sandbox "$S/usr/local/bin/dao-gio-lanh-update" > "$T/update.sh"
echo bai2 > "$G/content/blog/b.md"; F="$(commit bai2)"
update; ok "bài blog mới ở chỗ mới: không khởi động lại" is "$(HEAD_NOW) $(grep -c 'không cần khởi động lại' "$T/up.log")" "$F 1"
echo x > "$G/server/moi.js"; commit server >/dev/null
update; ok "đổi server/: chạy lại startup" has "$T/up.log" "chạy lại startup"
printf legacy > "$S/meta/site"; startup
ok "website cũ chạy từ legacy/" is "$(folder_of dao-gio-lanh) $(test -f "$S/active/dao-gio-lanh" && echo chay)" "$WEB/legacy chay"
printf new > "$S/meta/site"; startup
ok "bật lại website mới" test -f "$S/active/cafe448" -a ! -f "$S/active/dao-gio-lanh"

# ---- Cloud Shell ----
echo "Lệnh trong Cloud Shell"
stub gcloud <<'STUB'
echo "gcloud $*" >> "$S/gcloud.log"
case "$*" in
  "config get-value project") cat "$S/project" 2>/dev/null;;
  "projects list"*) printf 'khac\nquan-cafe\n';;
  *"--project quan-cafe"*"instances list"*) cat "$S/vung" 2>/dev/null;;
  *"instances create"*) touch "$S/da-tao";;
  *"instances describe"*) [ -f "$S/vung" ] || [ -f "$S/da-tao" ] || exit 1;;&
  *"disks describe"*) echo dao-gio-lanh-daily;;
  *"metadata.items"*) printf 'repo\thttps://x\ndomain\tcafe448.test\n';;
  *"natIP"*) echo 203.0.113.9;;
esac
exit 0
STUB
cloud() { rm -f "$S/gcloud.log"; env PATH="$BIN:$PATH" "$@" bash deploy/gce-deploy.sh > "$T/cloud.log" 2>&1; }
echo asia-southeast1-c > "$S/vung"; echo khac > "$S/project"
cloud; ok "tự tìm đúng project và vùng của máy đang có" has "$T/cloud.log" "Project: quan-cafe, máy ảo: dao-gio-lanh, vùng: asia-southeast1-c"
ok "cập nhật máy đó, không tạo máy mới" hasnt "$S/gcloud.log" "instances create"
ok "nhận ra tên miền đã lưu" has "$T/cloud.log" "https://cafe448.test/"
ok "không ghi đè tên miền, tài khoản đã lưu" hasnt "$S/gcloud.log" "domain="
cloud SITE=legacy; ok "SITE=legacy gửi đúng lựa chọn" has "$S/gcloud.log" "|site=legacy"
cloud SITE=abc; ok "SITE sai thì dừng" test $? -ne 0
rm "$S/vung"; cloud; ok "không thấy máy thì dừng, không tự tạo máy tốn tiền" test $? -ne 0
ok "và không tạo gì" hasnt "$S/gcloud.log" "create"
cloud CREATE=1 PROJECT=quan-cafe; ok "CREATE=1 mới tạo máy" has "$S/gcloud.log" "instances create"

echo "Nối Google Sheets"
echo asia-southeast1-c > "$S/vung"; echo khac > "$S/project"; rm -f "$S"/{robot,ip-co-dinh,hong-gan,hong-sao-luu}
stub gcloud <<'STUB'
echo "gcloud $*" >> "$S/gcloud.log"
case "$*" in
  "config get-value project") cat "$S/project";;
  "projects list"*) printf 'khac\nquan-cafe\n';;
  *"--project quan-cafe"*"instances list"*) cat "$S/vung";;
  *"serviceAccounts[0].email"*) cat "$S/robot" 2>/dev/null || echo "123-compute@developer.gserviceaccount.com";;
  *"serviceAccounts[0].scopes"*) if [ -f "$S/robot" ]; then echo https://www.googleapis.com/auth/spreadsheets; else echo https://www.googleapis.com/auth/logging.write; fi;;
  *"networkTier"*) echo STANDARD;;
  *"natIP"*) echo 203.0.113.9;;
  *"metadata.items"*) printf 'domain\tcafe448.test\n';;
  *"addresses list"*) if [ -f "$S/ip-co-dinh" ]; then echo dao-gio-lanh-ip; fi;;
  *"addresses create"*) touch "$S/ip-co-dinh";;
  *"cafe448-backup"*) [ ! -f "$S/hong-sao-luu" ] || exit 1;;
  *"instances start"*) if [ -f "$S/het-cho" ]; then rm "$S/het-cho"; exit 1; fi;;
  *"set-service-account"*) [ ! -f "$S/hong-gan" ] || exit 1; echo cafe448-lich-noi-dung@quan-cafe.iam.gserviceaccount.com > "$S/robot";;
esac
exit 0
STUB
link() { rm -f "$S/gcloud.log"; env PATH="$BIN:$PATH" bash deploy/noi-google-sheets.sh > "$T/noi.log" 2>&1 < /dev/null; }
order() { grep -oE "addresses create|cafe448-backup|instances (stop|start)|set-service-account" "$S/gcloud.log" | tr '\n' ','; }
touch "$S/hong-sao-luu"; link; ok "sao lưu hỏng thì dừng, không tắt máy" test $? -ne 0 -a "$(grep -c 'instances stop' "$S/gcloud.log")" = 0
rm "$S/hong-sao-luu" "$S/ip-co-dinh"; touch "$S/hong-gan"; link; ok "gắn robot hỏng thì báo lỗi" test $? -ne 0
ok "và máy chủ vẫn được bật lại, đúng một lần" is "$(grep -c 'instances start' "$S/gcloud.log")" 1
rm "$S/hong-gan" "$S/ip-co-dinh"; link; ok "chạy xong và in địa chỉ robot" has "$T/noi.log" "cafe448-lich-noi-dung@quan-cafe.iam.gserviceaccount.com"
ok "giữ IP, sao lưu, rồi mới tắt máy; gắn xong thì bật lại" is "$(order)" "addresses create,cafe448-backup,instances stop,set-service-account,instances start,"
ok "robot chỉ có quyền Google Sheets" has "$S/gcloud.log" "--scopes https://www.googleapis.com/auth/spreadsheets"
ok "không tạo khoá nào" hasnt "$S/gcloud.log" "keys create"
rm "$S/robot"; touch "$S/het-cho"; link; ok "Google tạm hết chỗ thì tự bật lại lần nữa" test $? -eq 0 -a "$(grep -c 'instances start' "$S/gcloud.log")" = 2
link; ok "chạy lại: không tắt máy nữa, vẫn in địa chỉ" is "$(order) $(grep -c 'cafe448-lich-noi-dung@quan-cafe' "$T/noi.log")" " 1"

for f in deploy/*.sh; do ok "$f đúng cú pháp" bash -n "$f"; done
echo; if [ "$FAILS" -eq 0 ]; then echo "Đạt tất cả."; else echo "$FAILS mục hỏng."; exit 1; fi
