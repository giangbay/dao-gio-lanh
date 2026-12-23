# Đưa bản tham quan 3D vào cafe448.com

Giang duyệt thiết kế này trong cuộc trò chuyện ngày 23/12/2026 và chọn hiện **cả bốn tầng**.

## Mục đích
Giang có ứng dụng Windows riêng "Cafe Anh Giang – Tham quan 3D" (một trang Claude). Khách không mở được trang đó. Đưa mô hình vào trang Không gian để khách xem quán trước khi ghé.

## Khách thấy gì
- Trang `/space`, ngay dưới phần giới thiệu, có mục **Tham quan quán 3D**: ảnh tĩnh của mô hình và nút **Xem 3D**. Chưa bấm thì chưa tải gì của phần 3D.
- Bấm vào thì mô hình chạy tại chỗ: kéo để xoay, nút phóng to, thu nhỏ, và nút **Toàn cảnh, Tầng 1, Tầng 2, Tầng 3, Tầng 4**. Bên dưới có **Xem menu, đặt món**.
- Trang chủ, mục Không gian, có liên kết tới đây.
- Biển trong mô hình đổi từ "Anh Giang" thành "Café 448 Tây Sơn", đúng biển thật.
- Có dòng giải thích: khách ngồi ở tầng 1 và tầng 2; tầng 3 và tầng 4 là khu riêng của quán.
- Ghi rõ đây là hình minh hoạ.

## Không làm
- Không có chức năng dời, khoá, xoá đồ ở trang khách.
- Không sửa ứng dụng Windows hay trang Claude của Giang.
- Không đụng tới màn hình gọi món và hoá đơn đang chờ duyệt ở nhánh `claude/sleepy-cerf-7bsy46`.

## Kiểu thất bại phải tránh
Trang Không gian chậm đi với khách không xem 3D; điện thoại bị kẹt, không cuộn qua được khung 3D; máy nóng vì vẽ liên tục; máy không có WebGL thấy khung trống.

## Các cách đã cân nhắc
1. **Dựng lại mô hình thành một phần của website, tải khi bấm (chọn).** Nhanh, dùng chung giao diện, không phải nới quy tắc bảo mật.
2. Nhúng nguyên trang cũ bằng khung (iframe). Ít việc hơn nhưng khung giữ cử chỉ cuộn trên điện thoại, giao diện lạc tông, và phải cho phép mã nội tuyến.
3. Dẫn liên kết sang trang Claude. Trang đó chỉ mình Giang mở được.

## Tôi tự quyết
- Dùng `three` 0.128, đúng bản mà mô hình đang dùng, để màu và ánh sáng không đổi.
- Lăn chuột trong khung vẫn cuộn trang; phóng to bằng nút, chụm hai ngón hoặc Ctrl + lăn.
- Tiêu đề trang chủ "Một căn nhà nhỏ hai tầng" đổi thành "Hai tầng cà phê trong một căn nhà nhỏ", vì mô hình cho thấy căn nhà có bốn tầng.
- Lời mô tả tầng 3 (khu riêng) và tầng 4 (kho) lấy từ chính mô hình của Giang; Giang xác nhận trước khi lên mạng.
