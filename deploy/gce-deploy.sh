#!/bin/bash
# Đưa Đảo Gió Lành lên Google Cloud (Compute Engine). Chạy trong Cloud Shell:
#   bash deploy/gce-deploy.sh            # tạo máy ảo lần đầu, hoặc cập nhật code mới nhất
# Tuỳ chọn: PROJECT=... ZONE=us-central1-a NAME=dao-gio-lanh MACHINE=e2-micro bash deploy/gce-deploy.sh
#   ADMIN_USERS=ten1,ten2   tài khoản trong game được làm quản trị viên (xem báo cáo trên điện thoại, xây dựng)
#   DOMAIN=game.ten-mien.vn  bật HTTPS (Caddy + Let's Encrypt). Trỏ bản ghi A của tên miền về IP tĩnh in ra ở cuối.
#   PUBLIC_URL=https://...  địa chỉ chính thức của web (cho SEO; mặc định https://DOMAIN khi có DOMAIN)
# Ổ đĩa máy ảo được chụp lại (snapshot) mỗi ngày, giữ 7 ngày, để không mất tài khoản và dữ liệu người chơi.
# e2-micro ở us-central1 / us-west1 / us-east1 nằm trong gói miễn phí (Free Tier) của Google Cloud.
# Bắt đầu nhỏ, khoảng 20 người (máy ở Singapore, khoảng 20 USD/tháng gồm IP và ổ đĩa):
#   ZONE=asia-southeast1-b MACHINE=e2-small NET_TIER=STANDARD bash deploy/gce-deploy.sh
#   Nâng cấp sau: dừng máy, đổi loại máy, bật lại (giữ dữ liệu và IP):
#   gcloud compute instances stop dao-gio-lanh --zone asia-southeast1-b
#   gcloud compute instances set-machine-type dao-gio-lanh --zone asia-southeast1-b --machine-type e2-standard-2
#   gcloud compute instances start dao-gio-lanh --zone asia-southeast1-b
# Ra mắt cho 300-400 người (máy gần Việt Nam, có tính phí, trừ vào tín dụng):
#   ZONE=asia-southeast1-b MACHINE=e2-standard-2 NET_TIER=STANDARD DOMAIN=game.ten-mien.vn bash deploy/gce-deploy.sh
#   NET_TIER=STANDARD: băng thông ra ngoài rẻ hơn gói Premium mặc định (200 GB đầu mỗi tháng miễn phí).
#   Đổi ZONE là tạo máy mới ở vùng mới; dữ liệu người chơi trên máy cũ phải chép sang (thư mục /var/lib/dao-gio-lanh).
set -euo pipefail
cd "$(dirname "$0")"
PROJECT="${PROJECT:-$(gcloud config get-value project 2>/dev/null)}"
ZONE="${ZONE:-us-central1-a}" NAME="${NAME:-dao-gio-lanh}" MACHINE="${MACHINE:-e2-micro}"
REPO="${REPO:-https://github.com/giangbay/dao-gio-lanh.git}" BRANCH="${BRANCH:-main}"
ADMIN_USERS="${ADMIN_USERS:-}" PUBLIC_URL="${PUBLIC_URL:-}" DOMAIN="${DOMAIN:-}"
NET_TIER="${NET_TIER:-PREMIUM}" # PREMIUM (mặc định của Google) hoặc STANDARD
META="^|^repo=$REPO|branch=$BRANCH" # dấu | thay cho dấu phẩy, để ADMIN_USERS ghi được nhiều tên
[ -n "$ADMIN_USERS" ] && META="$META|admin-users=$ADMIN_USERS" # không đặt thì giữ nguyên giá trị đã lưu trên máy ảo
[ -n "$PUBLIC_URL" ] && META="$META|public-url=$PUBLIC_URL"
[ -n "$DOMAIN" ] && META="$META|domain=$DOMAIN"
[ -n "${AUTO_UPDATE:-}" ] && META="$META|auto-update=$AUTO_UPDATE" # 0 = tắt tự cập nhật từ GitHub (mặc định bật, 5 phút/lần)
[ -n "$PROJECT" ] || { echo "Chưa chọn project: gcloud config set project <PROJECT_ID>"; exit 1; }
G="gcloud --project $PROJECT --quiet"

$G services enable compute.googleapis.com
$G compute firewall-rules describe allow-dao-gio-lanh-http >/dev/null 2>&1 || \
  $G compute firewall-rules create allow-dao-gio-lanh-http --allow tcp:80 --target-tags dao-gio-lanh --description "Web + WebSocket cho game"
$G compute firewall-rules describe allow-dao-gio-lanh-https >/dev/null 2>&1 || \
  $G compute firewall-rules create allow-dao-gio-lanh-https --allow tcp:443 --target-tags dao-gio-lanh --description "HTTPS (Caddy) cho game"

if $G compute instances describe "$NAME" --zone "$ZONE" >/dev/null 2>&1; then
  echo "Máy ảo đã có: cập nhật code mới nhất và khởi động lại game..."
  $G compute instances add-metadata "$NAME" --zone "$ZONE" --metadata-from-file startup-script=startup.sh --metadata "$META"
  $G compute ssh "$NAME" --zone "$ZONE" --command 'sudo google_metadata_script_runner startup'
else
  $G compute addresses describe "$NAME-ip" --region "${ZONE%-*}" >/dev/null 2>&1 || $G compute addresses create "$NAME-ip" --region "${ZONE%-*}" --network-tier "$NET_TIER"
  IP=$($G compute addresses describe "$NAME-ip" --region "${ZONE%-*}" --format='value(address)')
  $G compute instances create "$NAME" --zone "$ZONE" --machine-type "$MACHINE" \
    --image-family debian-12 --image-project debian-cloud --boot-disk-size 30GB --boot-disk-type pd-standard \
    --address "$IP" --network-tier "$NET_TIER" --tags dao-gio-lanh \
    --metadata-from-file startup-script=startup.sh --metadata "$META"
  echo "Đang cài đặt trên máy ảo (khoảng 2-3 phút)..."
fi
# sao lưu: snapshot ổ đĩa mỗi ngày lúc 19:00 UTC (2 giờ sáng giờ Việt Nam), giữ 7 ngày
$G compute resource-policies describe "$NAME-daily" --region "${ZONE%-*}" >/dev/null 2>&1 || \
  $G compute resource-policies create snapshot-schedule "$NAME-daily" --region "${ZONE%-*}" --daily-schedule --start-time 19:00 --max-retention-days 7 --on-source-disk-delete keep-auto-snapshots
$G compute disks describe "$NAME" --zone "$ZONE" --format='value(resourcePolicies)' | grep -q "$NAME-daily" || \
  $G compute disks add-resource-policies "$NAME" --zone "$ZONE" --resource-policies "$NAME-daily"
IP=$($G compute instances describe "$NAME" --zone "$ZONE" --format='value(networkInterfaces[0].accessConfigs[0].natIP)')
URL="http://$IP/"; [ -n "$DOMAIN" ] && URL="https://$DOMAIN/"
for i in $(seq 1 60); do curl -fs -o /dev/null "$URL" && break; sleep 5; done
if [ -n "$DOMAIN" ]; then
  echo "🌐 Trỏ bản ghi A của $DOMAIN về $IP. Khi tên miền đã trỏ đúng, Caddy tự lấy chứng chỉ (vài phút)."
  curl -fs -o /dev/null "https://$DOMAIN/" && echo "✅ Game đang chạy: https://$DOMAIN" || echo "⏳ Chưa vào được https://$DOMAIN: kiểm tra bản ghi DNS, rồi chạy lại lệnh này."
else
  curl -fs -o /dev/null "http://$IP/" && echo "✅ Game đang chạy (HTTP, chỉ để thử): http://$IP" || echo "⏳ Chưa phản hồi. Xem log: gcloud compute ssh $NAME --zone $ZONE --command 'sudo journalctl -u dao-gio-lanh -u google-startup-scripts -n 50'"
fi
