# Đảo Gió Lành — Web game thế giới mở nhập vai (multiplayer)

Prototype game online: nhiều người chơi cùng đi lại trên một hòn đảo sinh ngẫu nhiên, nhập vai qua chat, thu thập tài nguyên, buôn bán và trang trí nhân vật.

## Chạy thử
```bash
npm install
npm start
```
Mở http://localhost:3000 (mở thêm tab khác để thử nhiều người chơi). Đổi cổng bằng biến `PORT`.

## Database
- Dữ liệu nằm trong **SQLite** tại `data/game.db` trên chính máy chạy server (bảng `players` và `accounts`). Dùng SQLite có sẵn trong Node ≥ 22.13, không cần cài thêm. Lần đầu chạy, dữ liệu cũ trong `players.json`/`accounts.json` được tự chuyển sang (file cũ vẫn giữ làm bản sao).
- Xem database: mở `http://localhost:3000/admin` **trên chính máy chạy server** (máy khác bị chặn). Muốn xem từ máy khác, đặt biến `ADMIN_KEY` (≥ 12 ký tự) rồi mở `http://<IP>:3000/admin?key=<ADMIN_KEY>`.
- `/api/stats` trả về số người online / nhân vật / tài khoản (hiện trên màn hình đăng nhập).
- Mở bằng công cụ khác (VD DB Browser for SQLite) được, nhưng nên tắt server trước khi sửa tay.

## Đăng nhập và chơi từ máy khác qua IP
- **Tài khoản**: màn hình đầu có 3 tab — *Chơi nhanh* (khách, nhớ bằng trình duyệt), *Đăng nhập*, *Đăng ký*. Đăng ký khi đang có nhân vật khách trên máy sẽ gắn nhân vật đó vào tài khoản. Mật khẩu chỉ lưu dạng băm scrypt; sai 10 lần/10 phút từ một IP thì bị khoá tạm.
- Đây là server Node.js (`npm start`), **không dùng extension Live Server** của VS Code (Live Server chỉ phục vụ file tĩnh, không có WebSocket nên game không chạy).
- Các bước:
  1. Trên máy chạy game: `npm start`. Cửa sổ sẽ in dòng `📡 Người cùng mạng Wi-Fi/LAN vào bằng: http://192.168.x.x:3000`.
  2. Máy kia (điện thoại, laptop) kết nối **cùng Wi-Fi/mạng LAN**, mở trình duyệt vào đúng địa chỉ đó.
  3. Không vào được thì là do tường lửa Windows. Mở PowerShell **Run as administrator** trên máy chạy game:
     ```powershell
     # cho phép cổng 3000 trong mạng riêng tư
     New-NetFirewallRule -DisplayName "Dao Gio Lanh 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
     # nếu mạng nhà đang bị Windows coi là Public (kiểm tra: Get-NetConnectionProfile)
     Set-NetConnectionProfile -InterfaceAlias "Ethernet" -NetworkCategory Private
     ```
  4. IP trong mạng nhà có thể đổi sau khi khởi động lại router; xem lại dòng 📡 mỗi lần chạy, hoặc đặt IP cố định (DHCP reservation) trong router.
- Đặt `HOST=127.0.0.1` nếu chỉ muốn chơi trên chính máy này. Muốn cho người ngoài Internet vào thì phải chuyển tiếp cổng trên router và nên đặt sau HTTPS, vì mật khẩu đi qua đường truyền.

## Tính năng
- Bản đồ 160×160 ô sinh theo thuật toán (biển, bãi cát, rừng, núi đá, hồ, cầu), thị trấn trung tâm với 8 ngôi nhà vào được bên trong (mỗi nhà có nội thất riêng), quảng trường, đèn đường.
- Tạo nhân vật: tên, tiểu sử, màu da/tóc/áo/quần. Tiến trình (vị trí, vàng, đồ, mũ) được lưu ở server theo token trong trình duyệt.
- Multiplayer thời gian thực qua WebSocket, server kiểm tra va chạm và tốc độ (chống dịch chuyển).
- Chat nhập vai: nói thường (người gần nghe), `/me`, `/s` (hét), `/n` (nói thầm), `/ooc`, `/pm`, `/roll`, `/status`, `/give`. Bong bóng chat trên đầu nhân vật.
- NPC đi lại, có lời thoại; Bà Tư là thương nhân mua nguyên liệu và bán mũ nón.
- Thu thập: chặt cây (gỗ), đập đá, câu cá, hái hoa — tài nguyên mọc lại theo thời gian.
- Chu kỳ ngày/đêm (10 phút/ngày) với ánh sáng đèn, cửa sổ.
- Bản đồ nhỏ, click nhân vật để xem hồ sơ.
- **Cafe 448** ☕ (phía tây bắc quảng trường): đứng trước cửa nhấn `E` hoặc nút E trên điện thoại để vào xem nội thất (quầy bar có máy espresso, kệ hạt, tủ bánh, bàn tròn, sofa, bảng menu phấn). Nhấn `E` ở quầy bar / bảng menu để mở **menu lấy từ bộ slide "Cafe 448 · Menu Đồ Uống"** (Canva): 7 nhóm đồ uống với tên, mô tả, giá; gọi món bằng vàng (10k = 1 🪙). Dữ liệu menu nằm ở hằng `CAFE` trong `server.js`; sửa slide thì cập nhật lại ở đó.
- **Trợ lý Linh + điện thoại trong game** 📱: phím `P` hoặc nút điện thoại mở giao diện nhắn tin. Linh trả lời theo tình trạng thật trong game (chỉ đường tới quán, giờ, túi đồ, gợi ý món, mẹo kiếm vàng) và nhận **đặt món giao tận nơi** (+1 🪙 phí). Lịch sử tin nhắn lưu theo nhân vật. Gặp Linh trực tiếp sau quầy bar của quán.
- Quán Cafe 448 và nội thất bên trong hiển thị đúng với camera 3D (nghiêng, xoay).
- **Nhảy, flash, tích lực** 🦘⚡: `Space` nhảy (đang giữ phím hướng thì bật xa theo hướng đó, có bóng đổ, nhún khi tiếp đất). Bấm **một phím hướng 2 lần thật nhanh** để flash 5 ô. **Giữ Space** để tích lực (vòng sáng dưới chân đầy dần): flash lúc đang giữ đi xa tới 11 ô, kèm sóng xung kích, vệt gió và rung màn hình; giữ tiếp thì tích lại cho cú sau. Server kiểm tra quãng đường theo thời gian thực sự đã giữ Space. `E` để tương tác.
- **Điện thoại, đa chạm**: cần điều khiển + nút **NHẢY** (chạm = nhảy, giữ = tích lực, viền nút đầy dần) + nút ⚡ flash; mỗi ngón tay điều khiển một nút riêng nên vừa đi vừa nhảy / tích lực / flash cùng lúc. Gạt cần điều khiển 2 lần cùng hướng cũng flash. Có rung phản hồi (Android), cần điều khiển bật về giữa có độ nảy.
- **Phiên truy cập (cookie)** 🍪: mỗi trình duyệt vào trang được cấp cookie `dgl_sid` (HttpOnly, SameSite=Lax, 1 năm) lưu trong bảng `sessions`. Phiên giữ nhân vật khách của trình duyệt đó, nên xoá dữ liệu trang vẫn vào lại đúng nhân vật; trình duyệt khác là phiên khác. `/api/session` cho biết phiên hiện tại (không lộ token).
- **Mọi người tụ ở quảng trường**: mỗi lần vào game (khách hay tài khoản) đều xuất hiện rải quanh quảng trường trung tâm, tránh đứng chồng lên người khác.
- Camera 3D: giữ chuột phải kéo lên/xuống để nghiêng, kéo trái/phải để xoay quanh nhân vật (hoặc `Q`/`X` xoay 45°, vặn hai ngón trên điện thoại, `C` hay nút la bàn để về hướng Bắc). Mặt đất, sườn đồi và nhà (tường + mái chóp) được dựng theo phép chiếu nên xoay hướng nào cũng đúng khối; xa camera có sương mờ tạo chiều sâu. Đứng khuất sau nhà thì nhà tự mờ đi.
- Góc nhìn thứ nhất (POV): nút 👁️ hoặc `V` tới kiểu cuối. Nhìn đảo qua mắt nhân vật: đồi bậc thang có vách đất, biển lấp lánh, nhà có cửa sổ (sáng đèn ban đêm), cây/đá/đèn dựng đứng, trời đổi màu theo giờ với mặt trời, mây, sao. Giữ chuột phải kéo (điện thoại: kéo một ngón) để nhìn quanh, giữ `Q`/`X` quay đầu, `R`/`F` ngẩng/cúi, cuộn chuột đổi độ mở ống kính. Flash có hiệu ứng loé viền và giãn ống kính. Vào nhà vẫn dùng được: tường giấy dán, đồ đạc thành khối, cửa mở ra ngoài. Ảnh được dựng bằng kỹ thuật "voxel space" (`public/pov.js`) ở độ phân giải thấp rồi phóng lên; độ phân giải tự chỉnh theo tốc độ máy.
- Tự tối ưu: khi máy vẽ chậm, độ nét canvas (chế độ nhìn từ trên) và độ phân giải POV tự hạ rồi nâng lại khi nhanh trở lại.
- Đến trước cửa nhà, phím `E` sáng lên kèm tên nhà; nhấn `E` để vào. Rê chuột lên cây, đá, nhà, NPC, đồ nội thất để xem chú thích.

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

## Chạy trên Google Cloud (Compute Engine)

Mở [Cloud Shell](https://shell.cloud.google.com) rồi chạy:

```bash
git clone https://github.com/giangbay/dao-gio-lanh.git && cd dao-gio-lanh
gcloud config set project <PROJECT_ID>
bash deploy/gce-deploy.sh
```

- Tạo máy ảo `e2-micro` (Debian 12) ở `us-central1-a`, thuộc gói miễn phí của Google Cloud, kèm IP tĩnh và tường lửa mở cổng 80.
- Máy ảo tự cài Node.js 22, chạy game bằng systemd (tự bật lại khi lỗi hoặc khởi động lại). Dữ liệu SQLite nằm ở `/var/lib/dao-gio-lanh` trên ổ đĩa của máy, không mất khi khởi động lại.
- Cập nhật code mới nhất từ GitHub: chạy lại `bash deploy/gce-deploy.sh`.
- Đổi vùng hoặc tên: `ZONE=asia-southeast1-b NAME=dao-gio-lanh bash deploy/gce-deploy.sh` (ngoài 3 vùng ở Mỹ thì máy ảo sẽ tính phí).
- Xem log: `gcloud compute ssh dao-gio-lanh --zone us-central1-a --command 'sudo journalctl -u dao-gio-lanh -n 50'`.
- Trang `/admin` chỉ mở từ chính máy chủ: `gcloud compute ssh dao-gio-lanh --zone us-central1-a -- -L 8080:localhost:80`, rồi mở `http://localhost:8080/admin`.
