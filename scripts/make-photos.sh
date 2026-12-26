#!/usr/bin/env bash
# Cắt và thu nhỏ ảnh thật của quán (public/photos/*.jpg) thành các cỡ WebP dùng trên web.
# Cần ImageMagick. Chạy lại khi thay ảnh gốc: npm run photos
set -euo pipefail
cd "$(dirname "$0")/../public/photos"
mkdir -p web
# tên  ảnh-gốc  vùng-cắt (rộng x cao + trái + trên)
while read -r name source crop; do
  full=${crop%%x*}
  for width in 480 800 1200; do
    # Không phóng to quá cỡ thật của vùng cắt.
    [ "$width" -gt 480 ] && [ "$width" -gt $((full + full / 4)) ] && continue
    convert "$source" -crop "$crop" +repage -resize "${width}x" -strip -quality 78 -define webp:method=6 "web/$name-$width.webp"
  done
done <<'LIST'
mat-tien mat-tien-448-tay-son.jpg 900x1160+140+420
bien-hieu mat-tien-448-tay-son.jpg 860x600+140+600
tang-1 quan-tang-1.jpg 1120x1400+80+180
quay-pha-che quay-pha-che.jpg 1200x1200+0+340
may-xay quay-pha-che.jpg 640x800+480+640
tang-2 tang-2-sofa-ban-cong.jpg 1200x1340+0+220
tang-2-ngang tang-2-sofa-ban-cong.jpg 1200x772+0+480
hoa-dao tang-2-sofa-ban-cong.jpg 700x860+300+330
sofa tang-2-sofa-ban-cong.jpg 760x700+60+760
lat-dat quay-bar-goc-nghieng.jpg 560x480+529+660
quay-bar quay-bar-goc-nghieng.jpg 1089x1100+0+480
LIST
