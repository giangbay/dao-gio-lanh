# Nội dung của website

| Đường dẫn | Nội dung |
|---|---|
| `blog/*.md` | Bài viết. Đẩy lên `main` là lên web trong 5 phút |
| `gbp/` | Bài đăng Google Business Profile và Facebook |
| `seo/ke-hoach.md`, `seo/chuyen-quan.md` | Kế hoạch từ khoá; chuyện chủ quán đã kể |
| `cafe-data.json` | Thông tin quán và menu gốc. Trường trống thì website tự ẩn. Chỉ điền khi Giang cung cấp |
| `ops/status.json` | Lịch trình và báo cáo của các đội, hiện ở `/admin/ops`. Không ghi link đăng nhập hay bí mật, vì repo công khai |

## Viết bài blog

Mỗi bài là một file `blog/<slug>.md`. Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang.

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
- Bài mới không có `status`, `date` là ngày viết: đẩy lên là đăng (Giang bỏ bước duyệt từ 23/12/2026). Bài cũ còn `status: review` hoặc `scheduled` thì máy chủ xử lý như trước.
- Mỗi bài có ít nhất ba ảnh: ảnh đầu bài, `giua-<slug>` và `them-<slug>` trong `src/data/stockPhotos.json`. Xem mục Ảnh minh hoạ ở `docs/giao-dien.md`.
- Không bịa thông tin quán: giá, món, giờ mở cửa và khuyến mãi chỉ lấy từ `cafe-data.json` hoặc từ Giang.
