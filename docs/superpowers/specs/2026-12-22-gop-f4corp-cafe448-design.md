# Gộp f4corp vào dao-gio-lanh thành cafe448.com

Giang duyệt thiết kế này trong cuộc trò chuyện ngày 22/12/2026, chọn "Làm, bật đặt món".

## Mục đích
Một website duy nhất cho quán ở cafe448.com: khách xem menu, đặt món, đọc blog, góp ý; quán quản lý đơn, menu, ca làm và bài viết ở một chỗ. Lấy `main` của f4corp làm nền (React, Express, MySQL), giữ bản gốc nhiều nhất có thể, ghép các việc dao-gio-lanh đang làm.

## Ràng buộc
- cafe448.com đang chạy thật và tự lấy `main` mỗi 5 phút. Đẩy lên `main` không được làm sập trang đang chạy.
- 16 địa chỉ Google đã biết phải giữ nguyên và có sẵn chữ trong HTML.
- Không đưa thông tin chưa xác nhận ra khách: giá, món, ảnh kho, điểm sao, wifi, chỗ ngồi ngoài trời.
- Đội nội dung vẫn viết bài ở `web/content/blog/`, vẫn đọc kết quả duyệt ở `/doi-noi-dung/duyet.json`.
- Repo công khai: không ghi bí mật vào repo hay metadata máy chủ.

## Các cách đã cân nhắc
1. **f4corp làm ứng dụng chính, đặt trong repo dao-gio-lanh (chọn).** Một menu, một nơi đăng nhập, máy chủ tự cập nhật như cũ. Đổi lại phải thêm phần dựng sẵn HTML và cài MySQL.
2. Chạy hai web song song sau Caddy. Nhanh hơn nhưng có hai menu, hai trang quản trị, dễ lệch nhau.
3. Thêm từng tính năng của f4corp vào máy chủ cũ. Trái yêu cầu lấy f4corp làm nền.

## Khách thấy gì
- Giao diện f4corp, tên hiển thị **Cafe 448**, ảnh thật của quán. Món chưa có ảnh dùng hình vẽ minh hoạ và có ghi rõ.
- Menu 32 món, giá lấy từ `cafe-data.json` lúc khởi tạo; sau đó sửa trong trang quản trị.
- Đặt món mang đi hoặc tại quán, trả tiền tại quán. Chỉ nhận đơn trong giờ mở cửa.
- Đánh giá món, bảng trò chuyện, 14 bài blog ở địa chỉ cũ, `/gop-y`.
- `/shop` ẩn khỏi menu và sitemap cho tới khi có sản phẩm thật.

## Quán thấy gì
- `/admin` gồm phần của f4corp (menu, đơn, doanh thu, ca làm, nhân viên, tài khoản, SEO, sức khoẻ, lượt xem) và phần của dao-gio-lanh (bài viết, duyệt bài, góp ý, lịch trình và kết nối, số liệu mạng xã hội). `/quan-tri` chuyển về đây.
- Đơn mới hiện ngay ở trang đơn hàng và gửi email. Có nút tạm ngừng nhận đơn và huỷ đơn.

## Không làm lần này
Giao hàng, thanh toán online, bật lại trò chơi (giữ nguyên mã, vẫn tắt).

## Kiểu thất bại phải tránh
Trang đang chạy bị sập, mất bài hay góp ý, khách đặt đơn mà quán không biết, giá sai.

## Tôi tự quyết
- Mã f4corp nằm ở `app/`. Máy chủ cũ (`server.js`) giữ nguyên; script triển khai mới chuyển sang `app/`, và quay lại được bằng một biến.
- MySQL 8.4 chạy bằng Docker trên cùng máy, chỉ nghe ở 127.0.0.1.
- Bài viết, góp ý, ảnh tải lên trong dữ liệu cũ được nhập một lần vào MySQL; dữ liệu cũ không bị xoá.
- Bản build được commit như cách repo đang làm, vì máy chủ nhỏ không nên tự build.
