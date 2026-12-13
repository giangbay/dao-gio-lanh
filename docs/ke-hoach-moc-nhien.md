# Kế hoạch: từ game Đảo Gió Lành thành web quản lý quán cafe Mộc Nhiên

## Đã có (trong repo này)

| Phần | Trạng thái |
|---|---|
| Tài khoản quản trị | Tài khoản có tên trong `ADMIN_USERS` (hoặc người gõ `/admin <ADMIN_KEY>`) là quản trị viên. Triển khai lên Google Cloud: `ADMIN_USERS=ten_cua_ban bash deploy/gce-deploy.sh`. |
| Sổ bán hàng | Mỗi đơn gọi món ghi vào bảng `sales` (SQLite): giờ, nguồn, món, nhóm món, giá (nghìn đồng), phí giao, giao/tại quán, người mua. Hiện chỉ có nguồn `game` (đơn gọi trong game). |
| Báo cáo trên điện thoại admin | Tab **📊 Báo cáo** trong điện thoại trong game (chỉ quản trị viên thấy, server từ chối người khác). Gồm:<br>• doanh thu, số đơn, trung bình mỗi đơn, đơn giao và giờ đông nhất hôm nay;<br>• so sánh với hôm qua;<br>• biểu đồ 7 ngày;<br>• món bán chạy và doanh thu theo nhóm món;<br>• công việc: người online, khách hôm nay, tài khoản mới, tiến độ Kỹ sư Bảo.<br>Tab tự làm mới khi có đơn mới. Mốc khánh thành công trình được gửi thành tin nhắn vào điện thoại admin. |
| SEO trang chủ | Có sẵn:<br>• thẻ `description`, Open Graph/Twitter và ảnh chia sẻ `og-image.png` (1200×630);<br>• dữ liệu có cấu trúc schema.org;<br>• `robots.txt` (chặn `/admin`, `/api/`) và `sitemap.xml`.<br>Đặt `PUBLIC_URL=https://ten-mien` thì có thêm `canonical`, `og:url` và ảnh chia sẻ dùng địa chỉ đầy đủ. |

Số liệu doanh thu hiện là **đơn gọi trong game, tính theo giá menu**, không phải tiền thật của quán. Báo cáo ghi rõ điều này và tách riêng từng nguồn, để sau này số thật không bị lẫn với số trong game.

## Còn cần để có doanh thu thật

1. **File migration `002_orders_inventory.sql`.** Đây là file mô tả cấu trúc các bảng đơn, món, size, kho. Có nó mới viết được câu lệnh đọc đúng tên bảng và cột.
2. **Nguồn dữ liệu thật của quán.** Cần biết quán đang ghi đơn ở đâu:
   - MySQL của chính quán (theo migration 002): cần địa chỉ máy chủ, tên database và **một tài khoản chỉ có quyền đọc**;
   - hoặc phần mềm bán hàng có API (KiotViet, Sapo, iPOS...): cần tên phần mềm và khoá API;
   - hoặc chưa có hệ thống nào: dùng chính web này làm máy bán hàng (xem giai đoạn 3).
3. **Mạng.** Máy chủ game (Google Cloud) phải kết nối tới được MySQL đó, ví dụ cùng mạng VPC hoặc mở cổng cho đúng IP máy chủ. Không mở MySQL ra toàn Internet.
4. **Thông tin quán cho SEO**, để khai báo `CafeOrCoffeeShop` thật thay cho dữ liệu game:
   - tên chính thức, địa chỉ, toạ độ, giờ mở cửa, số điện thoại;
   - menu và giá thật, ảnh quán;
   - tên miền.

   Tôi không tự điền những thông tin này để tránh sai lệch.

## Lộ trình đề xuất

1. **Nối dữ liệu thật, chỉ đọc.**
   - Thêm `SALES_SOURCE=mysql` cùng thông tin kết nối qua biến môi trường. Mật khẩu để trong biến môi trường, không ghi vào code.
   - Thêm bộ đọc định kỳ (1 phút) từ bảng đơn của migration 002 sang cùng định dạng báo cáo, với nguồn ghi là `pos`.
   - Báo cáo admin hiển thị số thật; số trong game tách thành mục riêng.
2. **Kho.** Đọc tồn kho từ bảng kho của migration 002 và báo hàng sắp hết vào điện thoại admin.
3. **Web cho khách.**
   - Tách trang chủ quán Mộc Nhiên (giới thiệu, menu, giờ mở, bản đồ) khỏi trang game. Nội dung phải nằm sẵn trong HTML để công cụ tìm kiếm đọc được, không chờ JavaScript.
   - Mỗi nhóm món một trang riêng (`/menu/ca-phe`...), đưa vào sitemap.
4. **Quảng bá.**
   - Google Business Profile, Zalo OA/Facebook; ảnh chia sẻ đã sẵn sàng.
   - Theo dõi lượt xem bằng Google Analytics hoặc Search Console, nếu bạn đồng ý gắn mã.
5. **Đặt món online (tuỳ chọn).** Đơn khách đặt trên web ghi vào cùng sổ với nguồn `web`. Thanh toán online chỉ làm sau khi chọn được cổng thanh toán và quán đồng ý.

## Ghi chú kỹ thuật

- Đơn được lưu ở bảng `sales`: `id, at (ms), source, item, cat, price_k, fee_k, delivery, buyer`. Mốc "hôm nay" tính theo giờ Việt Nam; đổi bằng `REPORT_TZ_MIN` (số phút lệch so với UTC, mặc định 420).
- Báo cáo do server tính và chỉ gửi qua WebSocket cho người có quyền admin. Trình duyệt hiển thị mọi tên món bằng `textContent`, không chèn HTML.
- Trong game quán tên **Cafe 448**. Khi chuyển sang Mộc Nhiên, đổi tên trong `CAFE` (server.js) và các chữ trên trang.
