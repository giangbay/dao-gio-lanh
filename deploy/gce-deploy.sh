#!/bin/bash
# Đưa Đảo Gió Lành lên Google Cloud (Compute Engine). Chạy trong Cloud Shell:
#   bash deploy/gce-deploy.sh            # tạo máy ảo lần đầu, hoặc cập nhật code mới nhất
# Tuỳ chọn: PROJECT=... ZONE=us-central1-a NAME=dao-gio-lanh MACHINE=e2-micro bash deploy/gce-deploy.sh
# e2-micro ở us-central1 / us-west1 / us-east1 nằm trong gói miễn phí (Free Tier) của Google Cloud.
set -euo pipefail
cd "$(dirname "$0")"
PROJECT="${PROJECT:-$(gcloud config get-value project 2>/dev/null)}"
ZONE="${ZONE:-us-central1-a}" NAME="${NAME:-dao-gio-lanh}" MACHINE="${MACHINE:-e2-micro}"
REPO="${REPO:-https://github.com/giangbay/dao-gio-lanh.git}" BRANCH="${BRANCH:-main}"
[ -n "$PROJECT" ] || { echo "Chưa chọn project: gcloud config set project <PROJECT_ID>"; exit 1; }
G="gcloud --project $PROJECT --quiet"

$G services enable compute.googleapis.com
$G compute firewall-rules describe allow-dao-gio-lanh-http >/dev/null 2>&1 || \
  $G compute firewall-rules create allow-dao-gio-lanh-http --allow tcp:80 --target-tags dao-gio-lanh --description "Web + WebSocket cho game"

if $G compute instances describe "$NAME" --zone "$ZONE" >/dev/null 2>&1; then
  echo "Máy ảo đã có: cập nhật code mới nhất và khởi động lại game..."
  $G compute instances add-metadata "$NAME" --zone "$ZONE" --metadata-from-file startup-script=startup.sh --metadata repo="$REPO",branch="$BRANCH"
  $G compute ssh "$NAME" --zone "$ZONE" --command 'sudo google_metadata_script_runner startup'
else
  $G compute addresses describe "$NAME-ip" --region "${ZONE%-*}" >/dev/null 2>&1 || $G compute addresses create "$NAME-ip" --region "${ZONE%-*}"
  IP=$($G compute addresses describe "$NAME-ip" --region "${ZONE%-*}" --format='value(address)')
  $G compute instances create "$NAME" --zone "$ZONE" --machine-type "$MACHINE" \
    --image-family debian-12 --image-project debian-cloud --boot-disk-size 30GB --boot-disk-type pd-standard \
    --address "$IP" --tags dao-gio-lanh \
    --metadata-from-file startup-script=startup.sh --metadata repo="$REPO",branch="$BRANCH"
  echo "Đang cài đặt trên máy ảo (khoảng 2-3 phút)..."
fi
IP=$($G compute instances describe "$NAME" --zone "$ZONE" --format='value(networkInterfaces[0].accessConfigs[0].natIP)')
for i in $(seq 1 60); do curl -fs -o /dev/null "http://$IP/" && break; sleep 5; done
curl -fs -o /dev/null "http://$IP/" && echo "✅ Game đang chạy: http://$IP" || echo "⏳ Chưa phản hồi. Xem log: gcloud compute ssh $NAME --zone $ZONE --command 'sudo journalctl -u dao-gio-lanh -u google-startup-scripts -n 50'"
