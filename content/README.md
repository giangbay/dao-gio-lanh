# Nội dung của website

| Đường dẫn | Nội dung |
|---|---|
| `blog/*.md` | Bài viết. Bài có `ma` lên web theo ngày trong Lịch nội dung |
| `gbp/` | Bài đăng Google Business Profile và Facebook |
| `seo/ke-hoach.md`, `seo/chuyen-quan.md`, `seo/cach-viet.md` | Kế hoạch từ khoá; chuyện chủ quán đã kể; cách viết cho đa dạng |
| `cafe-data.json` | Thông tin quán và menu gốc. Trường trống thì website tự ẩn. Chỉ điền khi Giang cung cấp |
| `ops/status.json` | Lịch trình và báo cáo của các đội, hiện ở `/admin/ops`. Không ghi link đăng nhập hay bí mật, vì repo công khai |

## Viết bài blog

**Trước khi viết, đọc [`seo/cach-viet.md`](seo/cach-viet.md)**: Giang yêu cầu ngày 27/12/2026 là nội dung và cách viết phải đa dạng hơn. File đó có luật xoay vòng khuôn bài, kiểu mở, kiểu kết, các dạng bài Google, Facebook và kho chủ đề mới.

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
- Từ 25/12/2026 bài mới đi theo **Lịch nội dung** (trang Bài viết `/admin/posts`, nối hai chiều với file Google Sheets của Giang). Thêm vào phần đầu bài: `ma: C448-009` (mã trong lịch), `status: review`, `rev: 1`, `date` là ngày dự kiến. Bài tự lên web lúc 7:00 của ngày trong lịch, không cần duyệt (Giang chọn ngày 25/12/2026; bật lại bước duyệt bằng công tắc ở `/admin/posts`). Dòng ghi "Đang viết nháp" hoặc "Ý tưởng" thì bài được giữ lại. Ngày đăng và tiêu đề lấy theo lịch, không theo `date`, `title` trong tệp.
- Bài không có `ma` và không có `status`: đẩy lên là đăng ngay, như các bài trước 25/12.
- Bài Google và Facebook đi kèm nằm ở `gbp/<mã bài>.md`: phần đầu có `ma` và `anh: /photos/...` (ảnh thật của quán), rồi hai mục `## Google` và `## Facebook`. Giang đọc được cùng lúc với bản nháp. Đăng xong thì ghi nhật ký ở cuối tệp, sau một dòng `---`: mỗi nền tảng một dòng bắt đầu bằng `- Google` hoặc `- Facebook`, có giờ và chữ "đã gửi". Biểu đồ tiến độ ở `/admin/posts` đếm theo các dòng này, chưa đăng được thì ghi "chưa đăng".
- Mỗi bài có ít nhất ba ảnh: ảnh đầu bài, `giua-<slug>` và `them-<slug>` trong `src/data/stockPhotos.json`. Xem mục Ảnh minh hoạ ở `docs/giao-dien.md`.
- Không bịa thông tin quán: giá, món, giờ mở cửa và khuyến mãi chỉ lấy từ `cafe-data.json` hoặc từ Giang.
