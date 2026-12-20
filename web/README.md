# Website Cafe 448 (React)

Vite + React. `npm run build` tạo bốn thứ, và **phải commit cả bốn** vì máy chủ không có bước build:
- `../site/`: HTML xuất sẵn cho từng trang, assets, sitemap, RSS (dự phòng khi máy chủ chưa nạp xong `ssr/`).
- `../ssr/`: `render.mjs` (React đã gói sẵn), `template.html`, `head.html`, `posts.json`. Máy chủ dùng để dựng trang chủ, `/blog`, từng bài, sitemap và RSS lúc chạy, ghép bài trong repo với bài đăng ở `/quan-tri`.
- `../public/admin/editor.js`, `editor.css`: trình soạn bài (TipTap) của `/quan-tri`.

```bash
cd web && npm ci && npm run build   # xuất lại ../site
cd .. && npm run test:cms           # kiểm tra trước khi đẩy lên main
```

## Thông tin quán

Thông tin quán nằm ở `../cafe-data.json`, dùng chung cho máy chủ và website: tên, menu, giá, hotline, địa chỉ. Các trường `openingHours`, `social.facebook`, `social.tiktok`, `photos` đang để trống. Trường nào trống thì website tự ẩn mục đó. Chỉ điền khi Giang cung cấp.

`photos` là mảng `{ "key": "tang-1" | "tang-2" | "ban-cong", "src": "/photos/ten-anh.webp", "alt": "...", "width": 1200, "height": 900 }`. Ảnh đặt trong `web/public/photos/`.

## Viết bài blog

Có hai cách, cùng lên `/blog`:
- **Trong `/quan-tri` → Bài viết**: trình soạn thảo có ảnh (tự nén WebP), video MP4/WebM, YouTube, ảnh bìa, xem trước trên Google. Chọn nền tảng Web / Blog và bấm Đăng bài là lên ngay, không cần build. Ảnh, video lưu trên máy chủ ở `DATA_DIR/uploads/`.
- **File Markdown trong repo** (đội nội dung SEO dùng cách này):

Mỗi bài là một file `content/blog/<slug>.md`. Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang.

```markdown
---
title: Tiêu đề (dưới 65 ký tự, có từ khoá chính)
description: Mô tả 120–160 ký tự, hiện trên Google
date: 2026-12-21
tag: Đồ uống
keywords: từ khoá 1, từ khoá 2
cover: /uploads/2026-12/... (không bắt buộc; không có thì dùng hình minh hoạ theo tag)
---
Nội dung Markdown. Dùng ## cho đề mục. Liên kết nội bộ dạng [Menu và bảng giá](/blog/menu-bang-gia-cafe-448).
```

- Bài có `draft: true` không được đăng. Bài có `date` ở tương lai sẽ lên khi build lại sau ngày đó.
- Không bịa thông tin quán: giá, món, giờ mở cửa và khuyến mãi chỉ lấy từ `cafe-data.json` hoặc từ Giang.
- Build sẽ tự tạo lại `sitemap.xml`, `robots.txt` và `blog/rss.xml`.

## Game

Game Đảo Gió Lành đang tạm tắt. Muốn bật lại, đặt biến môi trường `GAME=1` cho máy chủ. Code game vẫn nằm trong `public/`.

## Lịch trình & kết nối (`/quan-tri`)

Đọc từ `../ops/status.json`. Các đội cập nhật file này sau mỗi lượt chạy: kế hoạch (`plan`), lần chạy (`teams[].lastRun`, `lastResult`), kết nối (`connections`), Lighthouse, và thêm một dòng vào đầu `reports` (giữ tối đa 20 dòng). Không ghi link đăng nhập hay bí mật vào file này, vì repo đang công khai.

## Hình minh hoạ

`src/components/Illustrations.jsx` gồm các hình SVG tự vẽ: món theo nhóm menu, ba tầng của quán, ảnh bìa theo chủ đề. Đây là hình minh hoạ, không phải ảnh thật. Khi có ảnh thật của quán, thêm vào `photos` trong `cafe-data.json`. Chuyển động dùng CSS và tự tắt khi người xem bật giảm chuyển động.
