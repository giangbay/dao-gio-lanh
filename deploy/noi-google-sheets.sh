#!/bin/bash
# Cho website đọc và ghi file Google Sheets "Lịch nội dung". Chạy trong Cloud Shell:
#   bash deploy/noi-google-sheets.sh
# Tạo một địa chỉ robot rồi gắn vào máy chủ. Không tạo khoá: máy chủ tự xin thẻ ra vào ngắn hạn từ Google.
# Robot không có quyền gì trong Google Cloud, chỉ mở được những file được chia sẻ cho địa chỉ của nó.
# Google chỉ cho đổi robot khi máy tắt, nên website nghỉ khoảng 3 phút. Đã gắn rồi thì chạy lại không tắt máy nữa.
set -euo pipefail
NAME="${NAME:-dao-gio-lanh}" ROBOT=cafe448-lich-noi-dung
SCOPE=https://www.googleapis.com/auth/spreadsheets

zone_in() { gcloud --quiet --project "$1" compute instances list --filter="name=$NAME" --format='value(zone.basename())' 2>/dev/null </dev/null | head -n 1; }
PROJECT="${PROJECT:-$(gcloud config get-value project 2>/dev/null || true)}"
[ "$PROJECT" = "(unset)" ] && PROJECT=""
ZONE=""
[ -n "$PROJECT" ] && ZONE="$(zone_in "$PROJECT" || true)"
if [ -z "$ZONE" ]; then
  for candidate in $(gcloud projects list --format='value(projectId)' 2>/dev/null || true); do
    ZONE="$(zone_in "$candidate" || true)"
    if [ -n "$ZONE" ]; then PROJECT="$candidate"; break; fi
  done
fi
[ -n "$ZONE" ] || { echo "Không thấy máy chủ $NAME. Kiểm tra đã đăng nhập đúng tài khoản Google chưa."; exit 1; }
echo "Project: $PROJECT, máy chủ: $NAME, vùng: $ZONE"
G="gcloud --project $PROJECT --quiet"
EMAIL="$ROBOT@$PROJECT.iam.gserviceaccount.com"
server() { $G compute instances describe "$NAME" --zone "$ZONE" --format="value($1)"; }

echo "1/4 Bật Google Sheets cho dự án"
$G services enable sheets.googleapis.com iam.googleapis.com
echo "2/4 Địa chỉ robot"
$G iam service-accounts describe "$EMAIL" >/dev/null 2>&1 || {
  $G iam service-accounts create "$ROBOT" --display-name "Cafe 448: lich noi dung"
  # Google cần vài giây để nơi nào cũng thấy tài khoản mới.
  for _ in $(seq 1 15); do $G iam service-accounts describe "$EMAIL" >/dev/null 2>&1 && break; sleep 2; done
}

if [ "$(server 'serviceAccounts[0].email')" = "$EMAIL" ] && [[ "$(server 'serviceAccounts[0].scopes')" == *"$SCOPE"* ]]; then
  echo "3/4 Máy chủ đã có robot, không cần khởi động lại"
else
  echo "3/4 Chuẩn bị: sao lưu dữ liệu và giữ cố định địa chỉ IP"
  IP="$(server 'networkInterfaces[0].accessConfigs[0].natIP')"
  [ -n "$IP" ] || { echo "Không đọc được địa chỉ IP của máy chủ. Chưa thay đổi gì."; exit 1; }
  # Địa chỉ IP tạm thời sẽ đổi khi tắt máy, làm tên miền trỏ sai chỗ. Giữ lại trước đã.
  if [ -z "$($G compute addresses list --filter="address=$IP" --format='value(name)')" ]; then
    $G compute addresses create "$NAME-ip-$(date +%Y%m%d%H%M)" --addresses "$IP" --region "${ZONE%-*}" \
      --network-tier "$(server 'networkInterfaces[0].accessConfigs[0].networkTier')" || { echo "Chưa giữ được địa chỉ IP nên dừng ở đây. Website không bị ảnh hưởng."; exit 1; }
  fi
  $G compute ssh "$NAME" --zone "$ZONE" --command 'sudo cafe448-backup truoc-noi-sheets 3' </dev/null || { echo "Chưa sao lưu được nên dừng ở đây. Website không bị ảnh hưởng."; exit 1; }

  echo
  echo "4/4 Khởi động lại máy chủ. Website sẽ nghỉ khoảng 3 phút."
  if [ -t 0 ]; then read -r -p "Bấm Enter để làm ngay, hoặc Ctrl+C để dừng và chạy lại lúc vắng khách: "; fi
  # Dù bước nào hỏng hay bị ngắt giữa chừng, máy chủ luôn được bật lại.
  STOPPED=1
  turn_on() {
    [ -n "$STOPPED" ] || return 0
    STOPPED=""
    # Vùng máy của Google có lúc hết chỗ tạm thời, nên thử lại vài lần.
    for _ in $(seq 1 15); do
      echo "Đang bật lại máy chủ..."
      if $G compute instances start "$NAME" --zone "$ZONE"; then return 0; fi
      sleep 20
    done
    echo "❌ Chưa bật lại được máy chủ. Bạn chạy lệnh này, chưa được thì vài phút sau chạy lại:"
    echo "   gcloud --project $PROJECT compute instances start $NAME --zone $ZONE"
    return 1
  }
  trap turn_on EXIT
  trap 'exit 130' INT TERM HUP
  $G compute instances stop "$NAME" --zone "$ZONE"
  $G compute instances set-service-account "$NAME" --zone "$ZONE" --service-account "$EMAIL" --scopes "$SCOPE" || {
    turn_on; echo "Chưa gắn được robot. Website đã được bật lại như cũ. Chụp màn hình này gửi lại cho tôi."; exit 1
  }
  turn_on

  DOMAIN="$($G compute instances describe "$NAME" --zone "$ZONE" --flatten='metadata.items[]' --format='value(metadata.items.key,metadata.items.value)' 2>/dev/null | awk '$1 == "domain" {print $2}')"
  URL="http://$IP"; [ -n "$DOMAIN" ] && URL="https://$DOMAIN"
  echo "Đang chờ website trả lời: $URL"
  UP=""
  for _ in $(seq 1 60); do if curl -fs -m 8 -o /dev/null "$URL/healthz"; then UP=1; break; fi; sleep 5; done
  if [ -n "$UP" ]; then echo "✅ Website đã chạy lại."; else echo "⏳ Website chưa trả lời sau 5 phút. Chụp màn hình này gửi lại cho tôi."; fi
fi

echo
echo "✅ Địa chỉ robot của website:"
echo
echo "   $EMAIL"
echo
echo "Việc còn lại: mở file Google Sheets, bấm Chia sẻ, thêm địa chỉ trên với quyền Người chỉnh sửa."
echo "Sau đó vào trang quản trị, mục Lịch nội dung, dán đường dẫn file rồi bấm Nối file."
