#!/bin/bash
# Đưa website Cafe 448 lên Google Cloud (Compute Engine). Chạy trong Cloud Shell:
#   bash deploy/gce-deploy.sh                # tự tìm máy ảo đang có rồi cập nhật
#   CREATE=1 bash deploy/gce-deploy.sh       # chưa có máy ảo: tạo máy mới (có tính phí)
#   SITE=legacy bash deploy/gce-deploy.sh    # quay về website cũ (SITE=new để dùng lại website mới)
# Tuỳ chọn (không đặt thì giữ giá trị đã lưu trên máy ảo):
#   DOMAIN=cafe448.com        bật HTTPS (Caddy + Let's Encrypt). Trỏ bản ghi A của tên miền về IP in ra ở cuối.
#   ADMIN_EMAIL=...           email của tài khoản quản trị đầu tiên (chỉ có tác dụng ở lần cài đầu)
#   AUTO_UPDATE=0             tắt tự cập nhật từ GitHub (mặc định bật, 5 phút/lần)
#   PROJECT=... ZONE=... NAME=dao-gio-lanh MACHINE=e2-small NET_TIER=STANDARD   dùng khi tạo máy mới
#   ADMIN_USERS=ten1,ten2     chỉ website cũ dùng
# Ổ đĩa máy ảo được chụp lại (snapshot) mỗi ngày, giữ 7 ngày. Cơ sở dữ liệu còn được sao lưu riêng mỗi đêm trên máy.
set -euo pipefail
cd "$(dirname "$0")"
NAME="${NAME:-dao-gio-lanh}"
REPO="${REPO:-https://github.com/giangbay/dao-gio-lanh.git}" BRANCH="${BRANCH:-main}"
DOMAIN="${DOMAIN:-}" SITE="${SITE:-}"
case "$SITE" in ""|new|legacy) ;; *) echo "SITE chỉ nhận new hoặc legacy."; exit 1;; esac

# ---- Tìm máy ảo đang có ----
zone_in() { gcloud --quiet --project "$1" compute instances list --filter="name=$NAME" --format='value(zone.basename())' 2>/dev/null </dev/null | head -n 1; }
PROJECT="${PROJECT:-$(gcloud config get-value project 2>/dev/null || true)}"
[ "$PROJECT" = "(unset)" ] && PROJECT=""
FOUND=""
[ -n "$PROJECT" ] && FOUND="$(zone_in "$PROJECT" || true)"
if [ -z "$FOUND" ] && [ -z "${ZONE:-}" ] && [ "${CREATE:-}" != 1 ]; then
  for candidate in $(gcloud projects list --format='value(projectId)' 2>/dev/null || true); do
    FOUND="$(zone_in "$candidate" || true)"
    if [ -n "$FOUND" ]; then PROJECT="$candidate"; break; fi
  done
fi
[ -n "$PROJECT" ] || { echo "Chưa chọn project. Chạy: gcloud config set project <PROJECT_ID>"; exit 1; }
ZONE="${ZONE:-${FOUND:-asia-southeast1-b}}" MACHINE="${MACHINE:-e2-small}" NET_TIER="${NET_TIER:-STANDARD}"
REGION="${ZONE%-*}"
G="gcloud --project $PROJECT --quiet"
if [ -z "$FOUND" ] && ! $G compute instances describe "$NAME" --zone "$ZONE" >/dev/null 2>&1 && [ "${CREATE:-}" != 1 ]; then
  echo "Không thấy máy ảo $NAME. Kiểm tra đã đăng nhập đúng tài khoản Google chưa, hoặc thêm CREATE=1 để tạo máy mới (có tính phí)."
  exit 1
fi
echo "Project: $PROJECT, máy ảo: $NAME, vùng: $ZONE"

META="^|^repo=$REPO|branch=$BRANCH" # dấu | thay cho dấu phẩy, để ADMIN_USERS ghi được nhiều tên
[ -n "$SITE" ] && META="$META|site=$SITE"
[ -n "$DOMAIN" ] && META="$META|domain=$DOMAIN"
[ -n "${ADMIN_EMAIL:-}" ] && META="$META|admin-email=$ADMIN_EMAIL"
[ -n "${ADMIN_USERS:-}" ] && META="$META|admin-users=$ADMIN_USERS"
[ -n "${PUBLIC_URL:-}" ] && META="$META|public-url=$PUBLIC_URL"
[ -n "${AUTO_UPDATE:-}" ] && META="$META|auto-update=$AUTO_UPDATE"

$G services enable compute.googleapis.com
for rule in http:80 https:443; do
  $G compute firewall-rules describe "allow-dao-gio-lanh-${rule%:*}" >/dev/null 2>&1 || \
    $G compute firewall-rules create "allow-dao-gio-lanh-${rule%:*}" --allow "tcp:${rule#*:}" --target-tags dao-gio-lanh --description "Website Cafe 448"
done

if [ -n "$FOUND" ] || $G compute instances describe "$NAME" --zone "$ZONE" >/dev/null 2>&1; then
  echo "Đang cập nhật máy ảo. Lần đầu chuyển sang website mới mất khoảng 5 phút, website đang có vẫn chạy trong lúc đó."
  $G compute instances add-metadata "$NAME" --zone "$ZONE" --metadata-from-file startup-script=startup.sh --metadata "$META"
  # Chạy lại bằng tay nghĩa là muốn thử lại cả bản từng bị lỗi.
  $G compute ssh "$NAME" --zone "$ZONE" --command 'sudo rm -f /var/lib/cafe448/bad-commit; sudo google_metadata_script_runner startup' || true
else
  $G compute addresses describe "$NAME-ip" --region "$REGION" >/dev/null 2>&1 || $G compute addresses create "$NAME-ip" --region "$REGION" --network-tier "$NET_TIER"
  IP=$($G compute addresses describe "$NAME-ip" --region "$REGION" --format='value(address)')
  $G compute instances create "$NAME" --zone "$ZONE" --machine-type "$MACHINE" \
    --image-family debian-12 --image-project debian-cloud --boot-disk-size 30GB --boot-disk-type pd-standard \
    --address "$IP" --network-tier "$NET_TIER" --tags dao-gio-lanh \
    --metadata-from-file startup-script=startup.sh --metadata "$META"
  echo "Đang cài đặt trên máy ảo mới (khoảng 5 phút)..."
  for _ in $(seq 1 60); do curl -fs -m 5 -o /dev/null "http://$IP/" && break; sleep 10; done
fi

# Sao lưu: snapshot ổ đĩa mỗi ngày lúc 19:00 UTC (2 giờ sáng giờ Việt Nam), giữ 7 ngày
$G compute resource-policies describe "$NAME-daily" --region "$REGION" >/dev/null 2>&1 || \
  $G compute resource-policies create snapshot-schedule "$NAME-daily" --region "$REGION" --daily-schedule --start-time 19:00 --max-retention-days 7 --on-source-disk-delete keep-auto-snapshots
$G compute disks describe "$NAME" --zone "$ZONE" --format='value(resourcePolicies)' | grep -q "$NAME-daily" || \
  $G compute disks add-resource-policies "$NAME" --zone "$ZONE" --resource-policies "$NAME-daily"

# ---- Kết quả ----
IP=$($G compute instances describe "$NAME" --zone "$ZONE" --format='value(networkInterfaces[0].accessConfigs[0].natIP)')
# Tên miền có thể đã được lưu trên máy từ lần trước.
[ -n "$DOMAIN" ] || DOMAIN="$($G compute instances describe "$NAME" --zone "$ZONE" --flatten='metadata.items[]' --format='value(metadata.items.key,metadata.items.value)' 2>/dev/null | awk '$1 == "domain" {print $2}')"
URL="http://$IP/"; [ -n "$DOMAIN" ] && URL="https://$DOMAIN/"
echo
$G compute ssh "$NAME" --zone "$ZONE" --command 'sudo cafe448-status --login' || true
if curl -fs -m 15 -o /dev/null "$URL"; then
  echo "✅ Website đang chạy: $URL"
elif [ -n "$DOMAIN" ]; then
  echo "⏳ Chưa vào được $URL. Bản ghi A của $DOMAIN phải trỏ về $IP; chứng chỉ HTTPS mất vài phút. Sau đó chạy lại lệnh này."
else
  echo "⏳ Chưa phản hồi. Xem log: gcloud compute ssh $NAME --zone $ZONE --command 'sudo journalctl -u cafe448 -u google-startup-scripts -n 50'"
fi
