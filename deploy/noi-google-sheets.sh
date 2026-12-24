#!/bin/bash
# Cho website đọc và ghi file Google Sheets "Lịch nội dung". Chạy một lần trong Cloud Shell:
#   bash deploy/noi-google-sheets.sh           # máy chủ đã có khoá thì chỉ in lại địa chỉ robot
#   MOI=1 bash deploy/noi-google-sheets.sh     # tạo khoá mới thay khoá cũ
# Robot không có quyền gì trong Google Cloud. Nó chỉ mở được những file được chia sẻ cho địa chỉ của nó.
# Khoá đi thẳng từ Google lên máy chủ, không in ra màn hình, không vào repo.
set -euo pipefail
umask 077
NAME="${NAME:-dao-gio-lanh}" ROBOT=cafe448-lich-noi-dung
KEY=/var/lib/dao-gio-lanh/google-sheets.json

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
on_server() { $G compute ssh "$NAME" --zone "$ZONE" --command "$1"; }

echo "1/3 Bật Google Sheets cho dự án"
$G services enable sheets.googleapis.com iam.googleapis.com

EMAIL="$(on_server "sudo sed -n 's/.*\"client_email\": *\"\\([^\"]*\\)\".*/\\1/p' $KEY 2>/dev/null || true" </dev/null | tr -d '\r' | tail -n 1)"
if [ -n "$EMAIL" ] && [ "${MOI:-}" != 1 ]; then
  echo "2/3 Máy chủ đã có khoá, giữ nguyên"
else
  EMAIL="$ROBOT@$PROJECT.iam.gserviceaccount.com"
  echo "2/3 Tạo địa chỉ robot"
  $G iam service-accounts describe "$EMAIL" >/dev/null 2>&1 || {
    $G iam service-accounts create "$ROBOT" --display-name "Cafe 448: lich noi dung"
    # Google cần vài giây để nơi nào cũng thấy tài khoản mới.
    for _ in $(seq 1 15); do $G iam service-accounts describe "$EMAIL" >/dev/null 2>&1 && break; sleep 2; done
  }
  FILE="$(mktemp)"; trap 'rm -f "$FILE"' EXIT
  $G iam service-accounts keys create "$FILE" --iam-account "$EMAIL" >/dev/null 2>&1 || {
    echo "Google không cho tạo khoá. Chụp màn hình này gửi lại cho tôi:"; $G iam service-accounts keys create "$FILE" --iam-account "$EMAIL" || exit 1
  }
  echo "3/3 Đặt khoá lên máy chủ"
  on_server "sudo sh -c 'umask 077; cat > $KEY.moi && chown game:game $KEY.moi && mv $KEY.moi $KEY'" < "$FILE"
fi

echo
echo "✅ Xong. Địa chỉ robot của website:"
echo
echo "   $EMAIL"
echo
echo "Việc còn lại: mở file Google Sheets, bấm Chia sẻ, thêm địa chỉ trên với quyền Người chỉnh sửa."
echo "Sau đó vào trang quản trị, mục Lịch nội dung, dán đường dẫn file rồi bấm Nối file."
