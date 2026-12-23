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
- ~~Không có chức năng dời, khoá, xoá đồ ở trang khách.~~ Đổi theo yêu cầu cùng ngày, xem cuối trang.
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

## Bổ sung cùng ngày: giống ứng dụng Windows
Giang chọn "Match the Windows app". Nguồn: bản mới nhất của trang Claude "Cafe Anh Giang – Tham quan 3D"; mô hình không đổi so với bản đã dùng.

- Khung trong trang giữ gọn như cũ, thêm nút **Toàn màn hình**. Bản toàn màn hình có đủ menu của ứng dụng: chọn tầng, điều hướng giữ để lặp, tự động xoay, hiện hoặc ẩn tường trái và mái, chế độ sắp xếp đồ (dời, xoay, đổi tầng, khoá, xoá, khôi phục, đặt lại), phím tắt.
- Bố trí của khách chỉ lưu trên máy của họ. Đóng toàn màn hình thì tắt chế độ sắp xếp và ẩn lại tường, mái.
- Tên và biển vẫn là Cafe 448, đúng biển thật.
- Phủ kín cửa sổ bằng CSS thay vì Fullscreen API, vì iPhone không hỗ trợ API đó cho khung trong trang.

## Bổ sung cùng ngày: tự mở khi cuộn tới, năm mặt, đi dạo và robot
Giang yêu cầu: cuộn tới mục 3D thì tự zoom vào nhà, ẩn hiện từng tầng, nhìn được năm mặt (trừ mặt đất), không phải bấm toàn màn hình, tường biến mất mượt hơn; có nhân vật để điều khiển và gọi robot ra nói chuyện.

- Khung nở kín cửa sổ và đứng yên một đoạn cuộn. Máy quay tự tiến vào, mái nhấc lên, tường che tầm nhìn lún xuống. Cuộn ngược lên thì khép lại. Bỏ nút Toàn màn hình; chế độ sắp xếp đồ mở ngay trong khung.
- Bảng tầng: bấm tên để vào một tầng (các tầng trên tự nhấc đi), bấm mắt để ẩn, hiện riêng từng tầng.
- Năm mặt: Trước, Phải, Sau, Trái, Trên. Tường: Tự ẩn, Hiện đủ, Ẩn hết.
- Đi dạo: phím W A S D hoặc mũi tên, bấm xuống sàn, hoặc cần điều khiển trên điện thoại. Không đi xuyên đồ; ghế thì lách qua được, vì lối đi thật khá hẹp.
- Robot trả lời bằng quy tắc viết sẵn từ menu và thông tin thật của quán, thêm món vào giỏ được, dẫn khách tới chỗ ngồi được. Không dùng AI: không tốn phí theo lượt hỏi và không bịa thông tin. Điều quán chưa công bố (wifi, chỗ để xe) thì nói chưa có thông tin và đưa số điện thoại.
- Máy bật tiết kiệm dữ liệu thì phải bấm "Xem 3D" mới tải.
