# Website Cafe 448 (bản cũ)

> **Website đang dùng nằm ở `../app/`.** Sửa giao diện, menu, tính năng ở đó.
> Thư mục này còn được dùng cho **bài blog** (`content/blog/`): cách viết và quy trình duyệt dưới đây vẫn đúng. Bài mới không cần build. Trang `/quan-tri` trong tài liệu này nay là `/admin`.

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
- **File Markdown trong repo** (đội nội dung SEO dùng cách này, **phải qua duyệt**, xem mục Duyệt bài):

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
`tag` ghi một trong ba danh mục: `Bài đọc` (món, cách pha, giá), `Dinh dưỡng` (công dụng, có nguồn tham khảo) hoặc `Cộng đồng` (chuyện ở quán, đi nhóm, sự kiện).

Hai dòng không bắt buộc, giúp bài đẹp hơn:

- `mon: tra-gung, tra-hoa-cuc`: món bài nói tới (tên món trong đường dẫn). Món hiện ở cột bên phải để khách gọi luôn, và bài hiện cạnh món đó ở trang món. Bài về đúng một món có khuôn riêng, ảnh lớn cạnh tiêu đề.
- `trich: Buổi sáng là giờ của cà phê.`: câu trích in lớn trong bài. Chép đúng nguyên văn **một câu có trong bài**, dài 40 tới 120 ký tự, đứng một mình vẫn hiểu.

Nên có một đoạn mở đầu trước đề mục đầu tiên: chữ cái đầu của đoạn này nằm trong biển số nhà xanh. Đề mục "Nguồn tham khảo" tự chuyển xuống cuối với chữ nhỏ.

Nội dung Markdown. Dùng ## cho đề mục. Liên kết nội bộ dạng [Menu và bảng giá](/blog/menu-bang-gia-cafe-448).
```

- Bài có `draft: true` không được đăng.
- Bài mới của đội luôn có `status: review` và `rev: 1` (xem mục Duyệt bài). Bài cũ không có `status` thì đăng theo `date`.
- Không bịa thông tin quán: giá, món, giờ mở cửa và khuyến mãi chỉ lấy từ `cafe-data.json` hoặc từ Giang.
- Build sẽ tự tạo lại `sitemap.xml`, `robots.txt` và `blog/rss.xml`.

## Game

Game Đảo Gió Lành đang tạm tắt. Muốn bật lại, đặt biến môi trường `GAME=1` cho máy chủ. Code game vẫn nằm trong `public/`.

## Lịch trình & kết nối (`/quan-tri`)

Đọc từ `../ops/status.json`. Các đội cập nhật file này sau mỗi lượt chạy: kế hoạch (`plan`), lần chạy (`teams[].lastRun`, `lastResult`), kết nối (`connections`), Lighthouse, và thêm một dòng vào đầu `reports` (giữ tối đa 20 dòng). Không ghi link đăng nhập hay bí mật vào file này, vì repo đang công khai.

## Hình minh hoạ

`src/components/Illustrations.jsx` gồm các hình SVG tự vẽ: món theo nhóm menu, ba tầng của quán, ảnh bìa theo chủ đề. Đây là hình minh hoạ, không phải ảnh thật. Khi có ảnh thật của quán, thêm vào `photos` trong `cafe-data.json`. Chuyển động dùng CSS và tự tắt khi người xem bật giảm chuyển động.

## Duyệt bài (bài của đội nội dung)

> **Từ 23/12/2026 Giang bỏ bước duyệt.** Đội viết xong là đăng ngay: bài mới không có `status`, `date` là ngày viết. Phần dưới đây chỉ còn áp dụng cho bài cũ đang có `status: review` hoặc `scheduled`.

Bài blog phải được Giang duyệt trước ngày đăng ít nhất 1 tuần.

1. Đội viết bài với `status: review`, `rev: 1` và `date` là ngày đăng dự kiến, cách hôm nay ít nhất 9–10 ngày. Bài chưa lên web.
2. Giang mở `/quan-tri` → Tổng quan, mục Chờ bạn duyệt, hoặc mục Bài viết. Đọc bài, viết góp ý, rồi bấm một trong ba nút:
   - **Gửi góp ý**: chỉ ghi chú, chưa quyết.
   - **Yêu cầu sửa**: đội sửa theo góp ý, tăng `rev` lên 1, giữ `status: review`, rồi chờ duyệt lại.
   - **Duyệt**: nếu có góp ý, đội sửa theo góp ý trước, rồi đổi sang `status: scheduled`. Không có góp ý thì đổi luôn.
3. Bài đã duyệt: máy chủ đăng khi `status: scheduled` và hôm nay ≥ max(`date`, ngày duyệt + 7).
4. Bài chưa được duyệt: đến `date` thì **tự đăng** (trạng thái "Tự đăng (chưa duyệt)"), trừ khi đang có yêu cầu sửa chưa xử lý. Bài có yêu cầu sửa chỉ lên sau khi đội sửa xong (tăng `rev`). Đội không cần lùi `date` nữa.
5. Hạn duyệt = `date` − 7 ngày, nên đội vẫn gửi bài sớm ít nhất 7 ngày để Giang kịp xem.

Đội đọc kết quả duyệt ở `https://cafe448.com/doi-noi-dung/duyet.json?t=<khoá>` (không đặt dưới /api/ vì robots.txt chặn). Khoá thật nằm trong lời dặn của đội. Repo chỉ lưu mã băm của khoá, ở `content/ops/review-token.sha256`.

## Góp ý của khách (/gop-y)

- Trang `/gop-y` (nút "Góp ý" trên đầu trang): tên, số điện thoại, nội dung, tối đa 2 ảnh (thu nhỏ trên máy khách).
- Máy chủ (`feedback.js`) lưu mỗi góp ý ở `DATA_DIR/feedback/<id>/`, trang `/quan-tri` mục Góp ý đọc lại.
- Gửi mail tới `FEEDBACK_TO` (mặc định toidencafe@gmail.com) khi `DATA_DIR/pos.env` có `GMAIL_USER` và `GMAIL_APP_PASSWORD` (mật khẩu ứng dụng Gmail, không phải mật khẩu đăng nhập). Không có thì chỉ lưu.
- Chống spam: cùng nguồn, ô bẫy cho bot, 5 lần/giờ mỗi IP, ảnh kiểm tra theo byte đầu (JPG, PNG, WEBP, tối đa 3 MB).
