# Đảo Gió Lành — Web game thế giới mở nhập vai (multiplayer)

Prototype game online: nhiều người chơi cùng đi lại trên một hòn đảo sinh ngẫu nhiên, nhập vai qua chat, thu thập tài nguyên, buôn bán và trang trí nhân vật.

## Chạy thử
```bash
npm install
npm start
```
Mở http://localhost:3000 (mở thêm tab khác để thử nhiều người chơi). Đổi cổng bằng biến `PORT`.

## Tính năng
- Bản đồ 160×160 ô sinh theo thuật toán (biển, bãi cát, rừng, núi đá, hồ, cầu), thị trấn trung tâm với 8 ngôi nhà, quảng trường, đèn đường.
- Tạo nhân vật: tên, tiểu sử, màu da/tóc/áo/quần. Tiến trình (vị trí, vàng, đồ, mũ) được lưu ở server theo token trong trình duyệt.
- Multiplayer thời gian thực qua WebSocket, server kiểm tra va chạm và tốc độ (chống dịch chuyển).
- Chat nhập vai: nói thường (người gần nghe), `/me`, `/s` (hét), `/n` (nói thầm), `/ooc`, `/pm`, `/roll`, `/status`, `/give`. Bong bóng chat trên đầu nhân vật.
- NPC đi lại, có lời thoại; Bà Tư là thương nhân mua nguyên liệu và bán mũ nón.
- Thu thập: chặt cây (gỗ), đập đá, câu cá, hái hoa — tài nguyên mọc lại theo thời gian.
- Chu kỳ ngày/đêm (10 phút/ngày) với ánh sáng đèn, cửa sổ.
- Bản đồ nhỏ, click nhân vật để xem hồ sơ.

## Cấu trúc
- `server.js` — server HTTP + WebSocket, sinh bản đồ, NPC, kinh tế, lưu dữ liệu vào `data/players.json`.
- `public/` — client: giao diện Bootstrap 5 + CKEditor 5 (tải từ CDN, cần internet), đồ họa chibi/pastel vẽ bằng Canvas trong `art.js`, nhạc nền tự sinh trong `music.js`. Có cần điều khiển ảo cho điện thoại và manifest để thêm vào màn hình chính.

## Bảo mật
Mọi dữ liệu người chơi gửi lên đều được server kiểm tra lại, không tin vào trình duyệt:
- **Tên nhân vật**: chỉ chữ cái (gồm tiếng Việt), số, khoảng trắng và `_ . ' -`; xóa ký tự vô hình/đảo chiều; không trùng tên người khác, tên NPC hay tên dành riêng (admin, hệ thống...).
- **Chat, trạng thái**: xóa ký tự điều khiển/vô hình, chặn chữ chồng dấu, giới hạn độ dài; trình duyệt luôn hiển thị dưới dạng chữ thường (không chạy HTML).
- **Tiểu sử**: server chỉ giữ thẻ định dạng cơ bản không thuộc tính; trình duyệt dựng lại DOM theo danh sách cho phép (lớp bảo vệ thứ hai).
- **Chống gian lận**: kiểm tra quãng đường và đường đi (không dịch chuyển, không đi xuyên tường, không hack tốc độ); vật phẩm/mũ/số vàng đều được kiểm tra kiểu dữ liệu.
- **Chống spam / DoS**: gói tin tối đa 8 KB, giới hạn tốc độ gửi mỗi kết nối, giới hạn kết nối mỗi IP, giới hạn tạo nhân vật mới mỗi IP, giãn cách chat toàn server.
- **HTTP**: header CSP, `nosniff`, chống nhúng iframe; chặn đọc file ngoài `public/`; URL lỗi không làm sập server; WebSocket từ trang web lạ bị từ chối.

Biến môi trường liên quan:
- `TRUST_PROXY=1` — bật khi chạy sau reverse proxy (Nginx, Render, Railway...) để giới hạn theo đúng IP người chơi.
- `ALLOWED_ORIGINS=https://a.com,https://b.com` — cho phép thêm trang web khác kết nối WebSocket.
- `DATA_DIR` — thư mục lưu dữ liệu (mặc định `data/`).

Chạy bộ kiểm thử tấn công: `npm run test:security`

## Đưa lên mạng
Cần host hỗ trợ Node.js + WebSocket chạy liên tục (VPS, Render, Railway, Fly.io...). Chạy `npm start`; host thường tự cấp biến `PORT`. Nên đặt sau HTTPS (game tự dùng `wss://`).
