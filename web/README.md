# Website Cafe 448 (React)

Vite + React. Mỗi trang được xuất sẵn thành HTML đầy đủ trong `../site/`, nên Google đọc được ngay. Máy chủ (`server.js`) phục vụ thẳng thư mục `site/`. Máy chủ không có bước build, vì vậy **phải commit cả `site/`** sau mỗi lần build.

```bash
cd web && npm ci && npm run build   # xuất lại ../site
cd .. && npm run test:cms           # kiểm tra trước khi đẩy lên main
```

## Thông tin quán

Thông tin quán nằm ở `../cafe-data.json`, dùng chung cho máy chủ và website: tên, menu, giá, hotline, địa chỉ. Các trường `openingHours`, `social.facebook`, `social.tiktok`, `photos` đang để trống. Trường nào trống thì website tự ẩn mục đó. Chỉ điền khi Giang cung cấp.

`photos` là mảng `{ "key": "tang-1" | "tang-2" | "ban-cong", "src": "/photos/ten-anh.webp", "alt": "...", "width": 1200, "height": 900 }`. Ảnh đặt trong `web/public/photos/`.

## Viết bài blog

Mỗi bài là một file `content/blog/<slug>.md`. Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang.

```markdown
---
title: Tiêu đề (dưới 65 ký tự, có từ khoá chính)
description: Mô tả 120–160 ký tự, hiện trên Google
date: 2026-12-21
tag: Đồ uống
keywords: từ khoá 1, từ khoá 2
---
Nội dung Markdown. Dùng ## cho đề mục. Liên kết nội bộ dạng [Menu và bảng giá](/blog/menu-bang-gia-cafe-448).
```

- Bài có `draft: true` không được đăng. Bài có `date` ở tương lai sẽ lên khi build lại sau ngày đó.
- Không bịa thông tin quán: giá, món, giờ mở cửa và khuyến mãi chỉ lấy từ `cafe-data.json` hoặc từ Giang.
- Build sẽ tự tạo lại `sitemap.xml`, `robots.txt` và `blog/rss.xml`.

## Game

Game Đảo Gió Lành đang tạm tắt. Muốn bật lại, đặt biến môi trường `GAME=1` cho máy chủ. Code game vẫn nằm trong `public/`.
