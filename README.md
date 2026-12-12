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

## Đưa lên mạng
Cần host hỗ trợ Node.js + WebSocket chạy liên tục (VPS, Render, Railway, Fly.io...). Chạy `npm start`; host thường tự cấp biến `PORT`. Nên đặt sau HTTPS (game tự dùng `wss://`).
