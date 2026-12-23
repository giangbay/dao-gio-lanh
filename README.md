# Cafe 448 (cafe448.com)

Website quán Cafe 448, 448 Tây Sơn, Đống Đa, Hà Nội.

| Thư mục | Nội dung |
|---|---|
| **`app/`** | **Website đang dùng**: trang khách, đặt món, blog, góp ý, quản trị, nhân viên. Xem `app/README.md` |
| `web/content/blog/` | Bài blog của đội nội dung. Xem `web/README.md` |
| `cafe-data.json` | Thông tin quán và menu gốc |
| `ops/` | Lịch trình và báo cáo của các đội |
| `deploy/` | Đưa lên Google Cloud |
| `server.js`, `cms.js`, `public/`, `web/src/`, `site/`, `ssr/` | Website cũ và game Đảo Gió Lành, giữ lại để quay về khi cần |

## Đưa lên mạng

Mở [Cloud Shell](https://shell.cloud.google.com) rồi chạy:

```bash
cd "$(mktemp -d)" && git clone -q --depth 1 https://github.com/giangbay/dao-gio-lanh.git . && DOMAIN=cafe448.com bash deploy/gce-deploy.sh
```

Lệnh tự tìm máy chủ đang có, cập nhật rồi in địa chỉ website và tài khoản quản trị ban đầu. Đổi mật khẩu: bấm "Quên mật khẩu?" ở trang đăng nhập, thư gửi về email quản trị.

- **Quay về website cũ:** chạy lại lệnh trên, thêm `SITE=legacy` trước chữ `bash`. Dùng lại website mới: `SITE=new`. Dữ liệu hai bên đều giữ nguyên, góp ý của khách dùng chung. Bài viết và số liệu của website cũ chỉ được chép sang website mới một lần, lúc chuyển lần đầu.
- **Tự cập nhật:** 5 phút một lần, máy chủ lấy bản mới trên nhánh `main`. Bài blog mới lên ngay, không khởi động lại. Khi website đổi, bản mới được chạy thử ở cổng phụ trước; chạy thử hỏng thì website đang có vẫn chạy và bản đó bị bỏ qua cho tới khi có bản sửa. Tắt: `AUTO_UPDATE=0`.
- **Sao lưu:** cơ sở dữ liệu mỗi đêm lúc 3:30 (giữ 7 bản) và trước mỗi lần cập nhật (giữ 5 bản), ở `/var/lib/cafe448/backups`. Ổ đĩa được chụp lại mỗi ngày, giữ 7 ngày.
- **Mật khẩu** được tạo ngay trên máy chủ, ở `/etc/cafe448` (chỉ root đọc được). Gmail gửi thư: `/var/lib/dao-gio-lanh/pos.env` với `GMAIL_USER`, `GMAIL_APP_PASSWORD`. Không đưa bí mật vào repo hay metadata.
- **Tạo máy mới** (có tính phí): `CREATE=1 DOMAIN=cafe448.com bash deploy/gce-deploy.sh`, rồi trỏ bản ghi A của tên miền về IP in ra.

Trên máy chủ (`gcloud compute ssh dao-gio-lanh`):

```bash
sudo cafe448-status              # website nào đang chạy, bản nào; thêm --login để xem tài khoản ban đầu
sudo journalctl -u cafe448 -n 50 # nhật ký website
sudo cafe448-backup              # sao lưu ngay
```

Khôi phục một bản sao lưu:

```bash
zcat /var/lib/cafe448/backups/<tên file>.sql.gz | sudo docker exec -i cafe448-mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u"$MYSQL_USER" "$MYSQL_DATABASE"'
```

Kiểm tra các script này: `npm run test:deploy`.

---

# Website cũ và game Đảo Gió Lành

Phần dưới đây là tài liệu của website cũ và game (đang tắt, bật lại bằng `GAME=1`).

## Đảo Gió Lành — Web game thế giới mở nhập vai (multiplayer)

Prototype game online: nhiều người chơi cùng đi lại trên một hòn đảo sinh ngẫu nhiên, nhập vai qua chat, thu thập tài nguyên, buôn bán và trang trí nhân vật.

## Website Cafe 448 (trang chủ)
- `/` là website quán Cafe 448 (`public/cafe.html`, `cafe.css`, `cafe.js`). Menu, địa chỉ, hotline lấy từ hằng `CAFE` trong `server.js` và được ghép vào trang lúc phục vụ (`cafe-site.js`), nên sửa menu ở một chỗ là cả game lẫn website đổi theo.
- Bài viết (trạng thái *published*, nền tảng *web*) và sản phẩm từ trang `/quan-tri` tự hiện ở mục "Tin mới từ quán" và "Mua mang về"; chưa có thì hai mục này ẩn.
- Game Đảo Gió Lành nằm ở `/dao-gio-lanh` (mở thẳng màn hình đăng nhập). Nút "Đăng nhập và chơi" ở mục Trò chơi của website dẫn tới đó; đăng xuất hoặc "Về trang chủ" quay lại website.
- Chỗ còn chờ thông tin thật (giờ mở cửa, ảnh quán, link mạng xã hội) được đánh dấu bằng ô gạch vàng `.todo` trong `cafe.html`.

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
- **Trại Gió Lành – ruộng đồng** 🌾: thửa ruộng 7×4 ô gần thị trấn (vị trí in ra khi server khởi động). Nói chuyện với **Bác Nông** để mua hạt lúa, cà rốt, dưa hấu. Đứng cạnh ô đất nhấn `E` để gieo (mỗi người tối đa 6 ô), nhấn tiếp để tưới (mỗi giai đoạn tưới một lần, cây lớn nhanh hơn 30%), chín thì thu hoạch đem bán cho Bà Tư. Cây chín quá 10 phút mà chủ chưa hái thì ai cũng hái được. Ruộng được lưu lại, hiển thị ở cả 2D, 3D, góc nhìn thứ nhất và bản đồ nhỏ.
- **Thú cưng** 🐾: mua mèo, cún, gà con hoặc thỏ ở chỗ Bác Nông (nút 🐾 trên thanh công cụ mở danh sách). Thú cưng đi theo chủ, người khác cũng thấy. Đứng gần nhấn `E` để vuốt ve, cho ăn đúng món nó thích (cá, cà rốt, lúa, quả mọng...) để tăng độ thân thiết; có thể đổi con dắt theo hoặc để ở nhà.

## 3D, tầng lầu, quản trị và bay lướt

- **Chế độ 3D** (mặc định, phím `G` để về 2D): `public/r3d.js` dựng cả đảo bằng three.js (đã chép sẵn `public/three.min.js` r128, không cần CDN): địa hình bậc thang, biển, cây/đá/bụi/hoa vẽ bằng instancing, nhà có mái, đèn đường sáng ban đêm, mây trôi, trời đổi màu theo giờ, nhân vật 3D lấy màu từ `look`. Canvas 2D cũ trở thành lớp phủ trong suốt (tên, bong bóng chat, hiệu ứng). Máy không có WebGL tự dùng bộ vẽ 2D như trước; độ nét 3D tự giảm khi máy chậm.
- **Cafe 448 hai tầng, dựng đúng bản vẽ** "Mặt bằng công năng tầng 1, 2" (KTS. Nguyễn Duy Tưởng), tỉ lệ 1 ô = 0,5 m: lòng nhà 3,5 × 8,5 m = 7 × 17 ô (phòng 9 × 19 kể cả tường).
  - Tầng 1: cầu thang chữ L trong cùng, vách ngăn, ghế tựa dọc tường trái với 3 bàn tròn, lối đi 1 m, quầy bar chữ U có 6 ghế quầy, tủ mát và quầy pha chế sát tường phải, bàn thờ góc trước phải, mặt tiền kính xiên.
  - Tầng 2: sofa dọc tường trái với 4 bàn vuông và ghế tròn, 2 bàn dài 4 ghế, cửa kính lùa ra ban công có quầy tựa 5 ghế.
  - Cầu thang là ô `T.STAIRS`; chạm hoặc nhấn `E` để lên/xuống (xem `link(...)` trong `server.js`).
- **Quản trị viên**: đặt biến môi trường `ADMIN_USERS=ten1,ten2` (tên đăng nhập, không phân biệt hoa thường), hoặc gõ `/admin <ADMIN_KEY>` trong game (cần `ADMIN_KEY` ≥ 12 ký tự). Admin bấm `B` để mở bảng xây dựng: cỏ, cát, nước, đường, gạch, sàn, cầu, tường, cây, đá, bụi, hoa, nấm. Server kiểm tra quyền, tốc độ (25 ô/giây), vùng hợp lệ (không sửa nền nhà), không xây đè lên người; chỉnh sửa lưu trong SQLite (bảng `edits`, hoặc `data/edits.json` nếu không có SQLite) và phát cho mọi người.
- **Va chạm**: người chơi và NPC đẩy nhau ra (bán kính ~0,28 ô), NPC không đi xuyên người chơi, nhảy lên thì vượt qua được; tường, đồ nội thất, cây, đá, nước vẫn chặn như cũ.
- **Bay lướt sóng đạp mây**: bấm `Space` 2 lần rồi giữ nhịp 3 (≥ 0,22 giây). Bay nhanh gấp ~2, băng qua mọi vật cản nhưng vẫn trong đảo, ván lướt + vệt mây, người khác cũng thấy. Giữ `Space` để lên cao, chạm `Space` 2 lần để hạ cánh. Server giới hạn 40 giây mỗi lần, hồi 2,5 giây, không bay trong nhà, vẫn kiểm tra tốc độ; hạ cánh trên nước/cây thì được dời tới ô đi được gần nhất.

## Kỹ sư xây dựng (NPC luôn chạy trong server)

**Kỹ sư Bảo** (mũ bảo hộ vàng) tự hoàn thiện bản đồ trong **8 tiếng** kể từ lần đầu server chạy:
1. Phố bắc và phố nam trước cửa hai dãy nhà;
2. Đường vành đai quanh thị trấn (bắc cầu khi gặp nước);
3. Đường nối cửa mọi ngôi nhà vào mạng đường;
4. Khu dân cư mới, 4 ngôi nhà: phát quang, đổ móng, xây tường từng hàng, lắp cửa, làm đường vào, rồi khánh thành. Nhà khánh thành có mái, tên và phòng bên trong như nhà sẵn có.

Kỹ sư đi tới từng ô, gõ búa rồi mới đặt ô, nên mọi người thấy công trình mọc lên dần. Kế hoạch lập từ bản đồ gốc nên lần nào cũng giống nhau. Các bước chia đều trong 8 tiếng, khoảng 1 phút một ô.

Tiến độ lưu trong SQLite (bảng `kv`, hoặc `data/builder.json`). Server tắt giữa chừng thì lúc bật lại kỹ sư làm bù phần đã quá hạn rồi làm tiếp.

Nói chuyện với kỹ sư (E) để xem đang làm hạng mục nào và còn bao lâu. `/api/stats` cũng trả về `builder`. Muốn đổi thời lượng thì đặt `BUILDER_HOURS`, ví dụ `BUILDER_HOURS=0.02` để thử nhanh.

Kỹ sư không xây đè lên người đang đứng. Admin vẫn sửa đè được các ô đường kỹ sư đã lát.

## Quản trị viên: báo cáo công việc & doanh thu trên điện thoại

- Tạo tài khoản trong game (tab **Đăng ký**), rồi đưa tên đăng nhập vào `ADMIN_USERS`.
  - Chạy tại máy: `ADMIN_USERS=quanly npm start`.
  - Google Cloud: `ADMIN_USERS=quanly bash deploy/gce-deploy.sh`.
- Admin mở điện thoại (phím `P`) sẽ thấy thêm tab **📊 Báo cáo**:
  - doanh thu và số đơn hôm nay, so với hôm qua, biểu đồ 7 ngày;
  - món bán chạy, doanh thu theo nhóm món;
  - người online, khách và tài khoản mới, tiến độ Kỹ sư Bảo.
- Mỗi đơn gọi món trong game được ghi vào bảng `sales`.
- **Số thật của quán Mộc Nhiên**: đặt `POS_MYSQL_URL=mysql://user:pass@host:3306/db` (tài khoản chỉ có quyền `SELECT`; trên Google Cloud để trong `/var/lib/dao-gio-lanh/pos.env`). Server đọc MySQL (cấu trúc migration 002) mỗi phút ở chế độ chỉ đọc, báo cáo có thêm doanh thu thật, kênh bán, thanh toán, món bán chạy và nguyên liệu sắp hết. Chi tiết: [`docs/ke-hoach-moc-nhien.md`](docs/ke-hoach-moc-nhien.md).
- SEO: đặt `PUBLIC_URL=https://ten-mien` (Google Cloud: `PUBLIC_URL=... bash deploy/gce-deploy.sh`) để trang chủ có `canonical`, `og:url` và ảnh chia sẻ đầy đủ. `robots.txt` và `sitemap.xml` do server tạo.

## Trang quản trị Cafe 448 (`/quan-tri`)

Mở `http://<địa chỉ server>/quan-tri` trên máy tính hoặc điện thoại. Đăng nhập bằng tài khoản game có tên trong `ADMIN_USERS`, hoặc bằng `ADMIN_KEY`. Giao diện Bootstrap 5, biểu đồ Chart.js có hiệu ứng (tải từ CDN, có kiểm tra toàn vẹn SRI), chế độ sáng/tối.

- **Tổng quan:** 4 thẻ số liệu đếm lên kèm biểu đồ nhỏ, vòng tiến độ mục tiêu tuần (bài viết, video, lượt xem), biểu đồ lượt xem và lượt nhấp 12 tuần, phễu bài viết theo trạng thái, bài của đội chờ duyệt, số bài theo nền tảng, lịch đăng 12 tuần dạng ô màu, bài sắp đăng (cả bài của đội đã lên lịch), hoạt động gần đây, chủ đề và hàng sắp hết. Khi bật game (`GAME=1`) có thêm số nhân vật và doanh thu Cafe 448 trong game.
- **Lịch trình & kết nối:** kế hoạch theo tuần, các đội tự động (lịch chạy, lần chạy gần nhất), tài khoản đã nối và báo cáo gần nhất, đọc từ `ops/status.json`.
- **Bài viết:** xem dạng bảng (sắp xếp theo cột, đổi trạng thái ngay trên dòng) hoặc kanban (kéo thẻ sang cột khác để đổi trạng thái). Lọc theo trạng thái, nền tảng, loại bài (bài viết, video, ảnh), chủ đề, có số đếm cạnh mỗi lựa chọn. Tìm kiếm không cần gõ dấu ("ca phe den" ra "Cà phê đen"). Chọn nhiều bài để đổi trạng thái, nền tảng, loại bài hoặc xoá cùng lúc.
  - **Trình soạn bài toàn màn hình** (`public/admin/editor.js`): tiêu đề lớn, chèn ảnh và video (kéo thả, dán, thư viện ảnh đã tải), YouTube, ảnh bìa, xem trước trên Google, nút Đăng bài. Ảnh được thu nhỏ và đổi sang WebP trước khi tải lên. Nội dung lưu dạng HTML, máy chủ lọc lại; bài Markdown cũ vẫn mở được.
  - **Bài của đội:** bài blog đội nội dung viết trong repo. Đọc bài, góp ý, bấm Duyệt hoặc Yêu cầu sửa. Bài chỉ lên web khi đã duyệt và đã đến ngày đăng (sớm nhất 7 ngày sau ngày duyệt); đến ngày mà chưa duyệt thì bài tự đăng, trừ khi đang có yêu cầu sửa.
- **Góp ý:** góp ý khách gửi ở `/gop-y` (tên, số điện thoại, nội dung, tối đa 2 ảnh), đánh dấu đã đọc, số góp ý chưa đọc hiện trên thanh bên.
- **Sản phẩm:** thẻ có thanh tồn kho, lọc hàng sắp hết (≤ 3), giá VND; giá bằng vàng trong game khi bật game.
- **Người dùng** (chỉ hiện khi bật game): tìm nhân vật/tài khoản, lọc theo vai trò và trạng thái (online, có tài khoản, bị khoá), đặt vai trò (Người chơi, Khách VIP, Nhân viên, DJ), danh hiệu, vàng, tiểu sử, khoá nhân vật. Người chơi gõ `/hoso tên` để xem hồ sơ và `/thich tên` để thả tim.
- **Số liệu:** nhập số liệu mỗi tuần cho từng nền tảng (cùng tuần và nền tảng sẽ ghi đè), biểu đồ cột chồng lượt xem và biểu đồ người theo dõi.
- **Phím tắt:** `Ctrl K` mở bảng lệnh (tìm bài, chuyển trang, tạo mới), `/` vào ô tìm, `n` tạo mới, `Ctrl Enter` lưu trong trình soạn.

### Tham số và database (`/quan-tri/object`, hoặc `/object`)

- **Tham số:** chỉnh bằng thanh trượt, công tắc, ô chọn, bảng màu; có xem trước ngay bên phải, chấm báo ô chưa lưu, nút về mặc định, thanh lưu (`Ctrl S`). Server kiểm tra từng giá trị, ô sai được tô đỏ kèm lý do.
  - Thương hiệu: tên quán, hotline, địa chỉ, màu nhấn (trả ra ở `/api/public/site` cho website).
  - Mục tiêu mỗi tuần: số bài viết, số video, lượt xem.
  - Game (áp dụng ngay, không cần khởi động lại): Cafe 448 mở cửa hay tạm nghỉ, số ly tối đa mỗi đơn, thời gian pha ly đầu, phí giao qua điện thoại, vàng khởi đầu của nhân vật mới, lời chào hiện cho người chơi khi vào game.
  - Giao diện: sáng/tối, bật/tắt hiệu ứng biểu đồ, thời lượng, kiểu chuyển động, độ cong đường, số dòng mỗi trang.
- **Database:** số bảng, số dòng, chỉ mục; biểu đồ số dòng mỗi bảng; từng bảng với cột, chỉ mục (kèm câu SQL và chỗ dùng chỉ mục đó trên giao diện), view và trigger.
- **JSON:** xem, chép, tải về, hoặc nhập lại bộ tham số.

### Thiết kế database (SQLite, `data/game.db`)

| Bảng | Nội dung | Chỉ mục |
|---|---|---|
| `cms_post` | bài viết, kịch bản; `media` là loại bài (bài viết, video, ảnh), `format` là cách viết (`html` từ trình soạn thảo, `md` bài cũ), `body_text` là chữ thuần để trích đoạn và tìm kiếm | `slug` (không trùng), `(status, publish_at)`, `(platform, media)`, `updated`, `publish_at` (chỉ bài đã có ngày) |
| `cms_post_fts` | tìm kiếm toàn văn FTS5 trên tiêu đề, từ khoá, `body_text`; bỏ dấu | 3 trigger giữ khớp với `cms_post` |
| `cms_review` | góp ý và quyết định duyệt cho bài của đội (khoá là đường dẫn bài), lịch sử góp ý dạng JSON | khoá chính |
| `cms_product` | sản phẩm (giá, tồn kho không âm) | `(status, category)`, `updated` |
| `cms_metric` | số liệu tuần, mỗi tuần + nền tảng một dòng | khoá `(week, platform)`, `(platform, week)` |
| `cms_object` | tham số, mỗi tham số một dòng JSON, ghi ai sửa lúc nào | khoá chính |
| `cms_audit` | nhật ký thao tác (giữ 5.000 dòng mới nhất) | `at` |
| `cms_meta` | phiên bản cấu trúc | |

View `cms_v_metric_week` (cộng số liệu theo tuần) và `cms_v_post_pipeline` (bài theo trạng thái và nền tảng). Máy không có SQLite thì dùng `data/cms.json` với cùng cách lọc, sắp xếp và tìm kiếm. Dữ liệu của bản trước (bảng `cms`) được tự chuyển sang các bảng mới ở lần chạy đầu, bảng cũ giữ lại tên `cms_v1_backup`. Bảng `cms_post` của bản 2 (cột `format` chứa loại bài) được thêm cột `media`, `body_text` và chỉ mục tìm kiếm được dựng lại.

- Ảnh, video tải lên nằm ở `DATA_DIR/uploads/<năm-tháng>/`, phục vụ ở `/uploads/...` (ảnh tối đa 10 MB, video 80 MB; máy chủ kiểm tra loại file theo nội dung).

- API công khai cho website: `/api/public/posts` (bài Web/Blog đã đăng), `/api/public/products`, `/api/public/site`, `/api/public/profile?name=...`.
- Phiên quản trị hết hạn sau 12 giờ, mọi thao tác ghi phải cùng nguồn và có header `X-CMS`. Kiểm thử: `npm run test:cms`.

## Cấu trúc
- `cms.js` + `public/quan-tri*.{html,js,css}` — trang quản trị Cafe 448 (`quan-tri-core.js` dùng chung, `quan-tri-object.*` là trang `/object`).
- `server.js` — server HTTP + WebSocket, sinh bản đồ, NPC, kinh tế, lưu dữ liệu vào `data/players.json`.
- `public/` — client (`r3d.js` + `three.min.js` là bộ vẽ 3D): giao diện Bootstrap 5 + CKEditor 5 (tải từ CDN, cần internet), đồ họa chibi/pastel vẽ bằng Canvas trong `art.js`, nhạc nền tự sinh trong `music.js`. Có cần điều khiển ảo cho điện thoại và manifest để thêm vào màn hình chính.

## Bảo mật
Mọi dữ liệu người chơi gửi lên đều được server kiểm tra lại, không tin vào trình duyệt:
- **Tên nhân vật**: chỉ chữ cái (gồm tiếng Việt), số, khoảng trắng và `_ . ' -`; xóa ký tự vô hình/đảo chiều; không trùng tên người khác, tên NPC hay tên dành riêng (admin, hệ thống...).
- **Chat, trạng thái**: xóa ký tự điều khiển/vô hình, chặn chữ chồng dấu, giới hạn độ dài; trình duyệt luôn hiển thị dưới dạng chữ thường (không chạy HTML).
- **Tiểu sử**: server chỉ giữ thẻ định dạng cơ bản không thuộc tính; trình duyệt dựng lại DOM theo danh sách cho phép (lớp bảo vệ thứ hai).
- **Chống gian lận**: kiểm tra quãng đường và đường đi (không dịch chuyển, không đi xuyên tường, không hack tốc độ); vật phẩm/mũ/số vàng đều được kiểm tra kiểu dữ liệu.
- **Chống spam / DoS**: gói tin tối đa 8 KB, giới hạn tốc độ gửi mỗi kết nối, giới hạn kết nối mỗi IP, giới hạn tạo nhân vật mới mỗi IP, giãn cách chat toàn server.
- **HTTP**: header CSP, `nosniff`, chống nhúng iframe; chặn đọc file ngoài `public/`; URL lỗi không làm sập server; WebSocket từ trang web lạ bị từ chối.
- **Tài khoản**: token của nhân vật thuộc tài khoản chỉ dùng được khi đăng nhập bằng mật khẩu; vào kiểu khách bằng token đó sẽ nhận nhân vật mới. Sau khi đăng ký, trình duyệt xoá token khách cũ.
- **Dò khoá quản trị**: sai mật khẩu, sai `/admin <khoá>` hay sai `/admin?key=` đều tính chung giới hạn theo IP (10 lần / 10 phút).
- **Thư viện CDN**: Bootstrap và Bootstrap Icons có kiểm tra toàn vẹn (SRI). CKEditor chưa có SRI; nên đặt `ADMIN_KEY` dài và tránh để link `/admin?key=` lọt vào lịch sử, log của proxy.

Biến môi trường liên quan:
- `TRUST_PROXY=1` — bật khi chạy sau reverse proxy (Nginx, Render, Railway...) để giới hạn theo đúng IP người chơi.
- `ALLOWED_ORIGINS=https://a.com,https://b.com` — cho phép thêm trang web khác kết nối WebSocket.
- `DATA_DIR` — thư mục lưu dữ liệu (mặc định `data/`).
- `MAX_CONNECTIONS` (mặc định 800), `MAX_CONN_PER_IP` (mặc định 40, đủ cho khách dùng chung Wi-Fi quán), `NEW_CHARS_PER_IP_HOUR` (mặc định 8) — giới hạn kết nối và tạo nhân vật.
- `VIEW_R` (mặc định 24 ô), `VIEW_NEAR_R` (12 ô), `VIEW_NEAR` (25 người) — tầm nhìn khi gửi vị trí: người trong `VIEW_NEAR_R` ô được cập nhật 10 lần/giây, xa hơn tới `VIEW_R` ô 1 lần/giây, ngoài đó không gửi.

Chạy bộ kiểm thử tấn công: `npm run test:security`

## Đưa lên mạng
Cần host hỗ trợ Node.js + WebSocket chạy liên tục (VPS, Render, Railway, Fly.io...). Chạy `npm start`; host thường tự cấp biến `PORT`. Nên đặt sau HTTPS (game tự dùng `wss://`).
