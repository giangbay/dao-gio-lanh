# Kế hoạch: từ game Đảo Gió Lành thành web quản lý quán cafe Mộc Nhiên

## Đã có (trong repo này)

| Phần | Trạng thái |
|---|---|
| Tài khoản quản trị | Tài khoản có tên trong `ADMIN_USERS` (hoặc người gõ `/admin <ADMIN_KEY>`) là quản trị viên. Triển khai lên Google Cloud: `ADMIN_USERS=ten_cua_ban bash deploy/gce-deploy.sh`. |
| Sổ bán hàng | Mỗi đơn gọi món ghi vào bảng `sales` (SQLite): giờ, nguồn, món, nhóm món, giá (nghìn đồng), phí giao, giao/tại quán, người mua. Hiện chỉ có nguồn `game` (đơn gọi trong game). |
| Báo cáo trên điện thoại admin | Tab **📊 Báo cáo** trong điện thoại trong game (chỉ quản trị viên thấy, server từ chối người khác). Gồm:<br>• doanh thu, số đơn, trung bình mỗi đơn, đơn giao và giờ đông nhất hôm nay;<br>• so sánh với hôm qua;<br>• biểu đồ 7 ngày;<br>• món bán chạy và doanh thu theo nhóm món;<br>• công việc: người online, khách hôm nay, tài khoản mới, tiến độ Kỹ sư Bảo.<br>Tab tự làm mới khi có đơn mới. Mốc khánh thành công trình được gửi thành tin nhắn vào điện thoại admin. |
| SEO trang chủ | Có sẵn:<br>• thẻ `description`, Open Graph/Twitter và ảnh chia sẻ `og-image.png` (1200×630);<br>• dữ liệu có cấu trúc schema.org;<br>• `robots.txt` (chặn `/admin`, `/api/`) và `sitemap.xml`.<br>Đặt `PUBLIC_URL=https://ten-mien` thì có thêm `canonical`, `og:url` và ảnh chia sẻ dùng địa chỉ đầy đủ. |

| Đọc số thật từ MySQL của quán | **Đã làm** theo migration `002_orders_inventory.sql`. Đặt `POS_MYSQL_URL` thì server đọc MySQL mỗi phút, ở chế độ chỉ đọc (`SET SESSION TRANSACTION READ ONLY`). Báo cáo admin có thêm mục **🏪 Mộc Nhiên · số liệu thật**:<br>• doanh thu, số đơn, trung bình đơn hôm nay (chỉ tính đơn `completed`), đơn huỷ, đơn đang xử lý;<br>• so với hôm qua, biểu đồ 7 ngày;<br>• theo kênh (quầy, web, Ocha) và theo cách thanh toán (`payments` đã `paid`);<br>• món bán chạy, doanh thu theo danh mục;<br>• nguyên liệu sắp hết (`is_low_stock`), có tin báo vào điện thoại admin khi xuất hiện món mới sắp hết;<br>• lãi gộp khi đơn có `cost_total`.<br>Đã thử trên MariaDB 10.11 với migration 002 và dữ liệu mẫu. Số trong game vẫn hiện riêng ở mục **🎮 Trong game**. |

Khi chưa đặt `POS_MYSQL_URL`, báo cáo chỉ có đơn gọi trong game theo giá menu, không phải tiền thật, và có ghi rõ điều này.

## Cách nối MySQL của quán

1. Tạo một tài khoản **chỉ đọc** trên MySQL của quán (thay IP bằng IP máy chủ game):

   ```sql
   CREATE USER 'baocao'@'IP_MAY_CHU_GAME' IDENTIFIED BY 'mat-khau-dai';
   GRANT SELECT ON mocnhien.* TO 'baocao'@'IP_MAY_CHU_GAME';
   ```

2. Trên máy ảo Google Cloud, tạo tệp bí mật (không đưa mật khẩu vào metadata, repo hay khung chat):

   ```bash
   sudo install -m 600 -o game -g game /dev/null /var/lib/dao-gio-lanh/pos.env
   sudo nano /var/lib/dao-gio-lanh/pos.env   # một dòng: POS_MYSQL_URL=mysql://baocao:mat-khau-dai@dia-chi-mysql:3306/mocnhien
   sudo systemctl restart dao-gio-lanh
   ```

   Nếu MySQL bắt buộc TLS, thêm dòng `POS_MYSQL_SSL=1`. Chạy tại máy thì đặt biến môi trường: `POS_MYSQL_URL=... npm start`.

3. Mở tab **📊 Báo cáo** bằng tài khoản admin. Nếu không kết nối được, báo cáo hiện thẻ cảnh báo kèm mã lỗi (ví dụ `ECONNREFUSED`, `ER_ACCESS_DENIED_ERROR`); log server chỉ ghi mã lỗi, không ghi địa chỉ hay mật khẩu.

## Còn cần từ phía quán

1. **Thông tin kết nối thật**: địa chỉ MySQL, tên database, tài khoản chỉ đọc. Bạn tự đặt vào `pos.env` như trên, không cần gửi cho tôi.
2. **Mạng.** Máy chủ game (Google Cloud) phải kết nối tới được MySQL đó, ví dụ cùng mạng VPC hoặc mở cổng 3306 cho đúng IP máy chủ. Không mở MySQL ra toàn Internet.
3. **Thông tin quán cho SEO**, để khai báo `CafeOrCoffeeShop` thật thay cho dữ liệu game:
   - tên chính thức, địa chỉ, toạ độ, giờ mở cửa, số điện thoại;
   - menu và giá thật, ảnh quán;
   - tên miền.

   Tôi không tự điền những thông tin này để tránh sai lệch.

## Lộ trình đề xuất

1. ~~Nối dữ liệu thật, chỉ đọc~~ và ~~báo kho sắp hết~~: đã làm (xem trên). Chỉ còn chờ thông tin kết nối thật.
2. **Kho (ghi).** Nhập/xuất kho, kiểm kê ngay trên điện thoại admin. Cần một tài khoản MySQL riêng có quyền ghi vào đúng các bảng kho, làm sau khi bản chỉ đọc chạy ổn.
3. **Web cho khách.**
   - Tách trang chủ quán Mộc Nhiên (giới thiệu, menu, giờ mở, bản đồ) khỏi trang game. Nội dung phải nằm sẵn trong HTML để công cụ tìm kiếm đọc được, không chờ JavaScript.
   - Mỗi nhóm món một trang riêng (`/menu/ca-phe`...), đưa vào sitemap.
4. **Quảng bá.**
   - Google Business Profile, Zalo OA/Facebook; ảnh chia sẻ đã sẵn sàng.
   - Theo dõi lượt xem bằng Google Analytics hoặc Search Console, nếu bạn đồng ý gắn mã.
5. **Đặt món online (tuỳ chọn).** Đơn khách đặt trên web ghi vào cùng sổ với nguồn `web`. Thanh toán online chỉ làm sau khi chọn được cổng thanh toán và quán đồng ý.

## Ghi chú kỹ thuật

- Câu đọc MySQL nằm ở `posPoll()` trong `server.js`; giờ trong MySQL coi là UTC (`time_zone = +00:00`), mốc ngày theo `REPORT_TZ_MIN`. Cần gói `mysql2` (đã có trong `package.json`), chỉ được nạp khi có `POS_MYSQL_URL`.
- Đơn trong game được lưu ở bảng `sales`: `id, at (ms), source, item, cat, price_k, fee_k, delivery, buyer`. Mốc "hôm nay" tính theo giờ Việt Nam; đổi bằng `REPORT_TZ_MIN` (số phút lệch so với UTC, mặc định 420).
- Báo cáo do server tính và chỉ gửi qua WebSocket cho người có quyền admin. Trình duyệt hiển thị mọi tên món bằng `textContent`, không chèn HTML.
- Trong game quán tên **Cafe 448**. Khi chuyển sang Mộc Nhiên, đổi tên trong `CAFE` (server.js) và các chữ trên trang.
