# Website Cafe 448

Website của quán ở https://cafe448.com: trang khách, đặt món, blog, góp ý, trang quản trị và khu nhân viên.
React + Vite, Express, MySQL, Socket.IO. Phát triển từ dự án `f4corp`.

## Chạy trên máy

Cần Node.js 22.13 trở lên và Docker.

```sh
cp .env.example .env     # điền hai mật khẩu MySQL, email và mật khẩu quản trị
npm install
npm run db:up            # MySQL 8.4
npm run dev              # mở http://localhost:5173
```

Lần chạy đầu tự tạo bảng, nhập menu từ `../cafe-data.json` và bài viết, sản phẩm, số liệu của website cũ (nếu `DATA_DIR` có `game.db`).
`npm run db:down` tắt MySQL và giữ dữ liệu; thêm `--volumes` là xoá hết.

## Sửa giao diện

```sh
npm run build            # tạo lại app/build
npm test                 # cần MySQL thử ở cổng 3399, xem dưới
```

**Phải commit cả `build/`**: máy chủ không có bước build. `npm test` báo lỗi nếu quên build lại.

MySQL thử cho `npm test` (dữ liệu nằm trong bộ nhớ, tắt là mất):

```sh
docker run -d --name cafe448-test -p 127.0.0.1:3399:3306 -e MYSQL_ROOT_PASSWORD=testroot --tmpfs /var/lib/mysql mysql:8.4
```

## Thư mục

| Đường dẫn | Nội dung |
|---|---|
| `src/pages/` | Trang khách; `admin/` là quản trị, `admin/content/` là bài viết, duyệt bài, góp ý, số liệu, lịch trình |
| `src/cafe.js` | Tên, địa chỉ, hotline, liên hệ (đọc từ `../cafe-data.json`) |
| `server/index.js` | API tài khoản, menu, đơn hàng, ca làm, bảng tin |
| `server/routes/content.js`, `server/content/` | Blog, duyệt bài, nhập dữ liệu cũ |
| `server/pages.js`, `server/routes/seo.js` | Chữ và thẻ có sẵn trong HTML, sitemap, RSS, robots, đường dẫn cũ |
| `server/feedback.js`, `media.js`, `mailer.js` | Góp ý, ảnh và video tải lên, gửi thư |
| `test/` | Kiểm thử chạy máy chủ thật với MySQL thật |

## Dữ liệu nằm ở đâu

- **MySQL**: menu, đơn hàng, tài khoản, ca làm, bài viết soạn trong trang quản trị, số liệu.
- **`DATA_DIR`**: `uploads/` (ảnh, video), `feedback/` (góp ý). Dùng chung với website cũ.
- **Repo**, đọc lại khi file đổi, không cần khởi động lại:
  - `../web/content/blog/*.md`: bài của đội nội dung. Cách viết và duyệt: `../web/README.md`.
  - `../ops/status.json`: mục Lịch trình trong trang quản trị.
- `../cafe-data.json`: thông tin quán, và menu cho lần chạy đầu. Sau đó sửa menu, giá ở `/admin/menu`.

Không bịa thông tin quán: giá, món, giờ mở cửa và khuyến mãi chỉ lấy từ `cafe-data.json` hoặc từ Giang.

## Quản trị và nhân viên

- `/admin`: việc cần làm hôm nay, đơn hàng, menu, doanh thu, bài viết, góp ý, nhân sự, tài khoản. `/quan-tri` cũ chuyển về đây.
- Tạm ngừng nhận đơn: công tắc ở trang đơn hàng. Ngoài giờ mở cửa website tự báo khách.
- Tài khoản nhân viên do quản trị viên tạo ở `/admin/staff`. Nhân viên dùng `/orders` (đơn), `/shifts` (đăng ký ca), `/payroll` (bảng công).
- Lương tạm tính: 20.000đ/giờ cho 5 giờ đầu của ca, 30.000đ/giờ cho phần vượt. Chỉ tính ca có đủ giờ vào, giờ ra và đã được quản trị viên xác nhận.
- Doanh thu chỉ tính đơn đã hoàn tất.
- `/shop` ẩn cho tới khi có sản phẩm thật đang bán.

## Đưa lên mạng

Xem mục "Đưa lên mạng" trong `../README.md`. Chạy đúng **một** tiến trình Node: giới hạn đăng nhập và Socket.IO nằm trong bộ nhớ.
