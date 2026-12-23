# Kế hoạch nội dung SEO · Cafe 448

File làm việc của đội nội dung SEO. Không được build thành trang web.

## (a) Kho chủ đề

Mỗi bài giữ một từ khoá chính riêng để các bài không tranh nhau trên Google.

### Đã viết

| Bài | Từ khoá chính | Từ khoá phụ |
|---|---|---|
| /blog/menu-bang-gia-cafe-448 | menu cafe 448 | giá cafe tây sơn, quán cafe đống đa |
| /blog/ca-phe-muoi-bac-xiu-ca-phe-nau | cà phê muối tây sơn | bạc xỉu đống đa, cà phê nâu hà nội, coldbrew hà nội |
| /blog/khong-gian-cafe-448-tay-son | quán cafe tây sơn có ban công | quán cafe đống đa ngồi nhóm, cafe quầy bar hà nội |
| /blog/tra-dao-cam-sa-tra-thai-tay-son | trà đào cam sả tây sơn | quán trà đống đa, trà thái xanh hà nội, trà thái đỏ, trà gừng, trà hoa cúc |
| /blog/ca-phe-muoi-la-gi | cà phê muối là gì | cách uống cà phê muối, nguồn gốc cà phê muối, cà phê muối huế |
| /blog/bac-xiu-la-gi | bạc xỉu là gì | nguồn gốc bạc xỉu, bạc xỉu khác cà phê sữa, bạc tẩy xỉu, bạc xỉu hà nội |

### Chờ viết (ưu tiên từ trên xuống)

| Chủ đề | Từ khoá chính | Từ khoá phụ | Ghi chú |
|---|---|---|---|
| Nước ép trái cây ở Tây Sơn | nước ép tây sơn | nước ép đống đa, nước ép lựu, nước ép ổi, nước dừa | 12 món, 20k–40k |
| Sinh tố đồng giá 40k | sinh tố đống đa | sinh tố bơ hà nội, sinh tố việt quất, chanh tuyết | |
| Quán cafe ngồi học, làm việc ở Tây Sơn | quán cafe ngồi học tây sơn | cafe làm việc đống đa, cafe gần ngã tư sở | Cần Giang xác nhận wifi, ổ cắm, giờ mở cửa trước khi viết |
| Đường tới quán từ Ngã Tư Sở, Thái Hà, Chùa Bộc | cafe gần ngã tư sở | cafe gần thái hà | Cần kiểm chứng vị trí số 448 bằng nguồn uy tín hoặc từ Giang |
| Hẹn nhóm, sinh nhật nhỏ ở tầng 2 | quán cafe đống đa đi nhóm | cafe họp nhóm tây sơn | Không trùng ý với bài không gian: tập trung vào gọi món cho nhóm |
| Đồ uống không cà phê, ít caffeine | đồ uống không caffeine hà nội | trà hoa cúc, nước ép | Phải khác góc bài trà |
| Coldbrew khác cà phê pha phin thế nào | coldbrew là gì | coldbrew hà nội | |

Thông tin trang đứng đầu (21/12/2026): tìm "quán cafe Tây Sơn", "cafe ngồi học Ngã Tư Sở", "cafe Đống Đa" chủ yếu ra bài danh sách của toplist.vn, greensm.com, vinwonders.com, vietcetera.com và trang quán trên foody.vn. Khoảng trống: trang của chính một quán, có giá thật và mô tả món rõ ràng.

## Rà soát tuần

### 21/12/2026 (thứ Hai)
- 4 bài blog, mỗi bài có 1 thẻ h1, canonical, BlogPosting + BreadcrumbList; sitemap 6 URL; robots.txt chặn /quan-tri, /api.
- Title trên trang (đã cộng " · Cafe 448") quá dài, Google dễ cắt: bài không gian 88 ký tự, bài so sánh cà phê 71. Nên rút title trong front matter còn khoảng 50 ký tự.
- Trang /blog: description 92 ký tự, hơi ngắn.
- Tuần tới: nước ép, sinh tố (chỉ dùng dữ kiện menu).

### Nguồn số liệu (Supermetrics, nối ngày 21/12)

- Search Console: ds_id `GW`, tài khoản `sc-domain:cafe448.com`. Dùng cho từ khoá và trang có lượt hiển thị thật khi chọn chủ đề.
- Google Business Profile: ds_id `GMB`, report_type `Performance`, **chỉ** địa điểm `115756157659674106250_5007729924047133258` (Cafe 448). Tài khoản này còn thấy 3 doanh nghiệp khác của chủ (Sửa bàn DJ Hà Nội, Cà phê Ánh, Thuê Bàn DJ Hà Nội): không đọc, không nhắc, không đụng tới.
- Mốc 28 ngày đến 21/12 của hồ sơ Cafe 448: 182 lượt xem (156 Maps, 26 Search), 17 lượt hỏi đường, 4 lượt vào website, 0 cuộc gọi. Mỗi thứ Hai so với mốc này.
- Giờ mở cửa 7:00–22:00 mỗi ngày đã có trong cafe-data.json (lấy từ hồ sơ Google của quán), được phép dùng trong bài.

## (b) Giọng văn của quán

- Thân thiện, xưng "bạn", câu ngắn.
- Nói thật: giá, món, hotline, địa chỉ chỉ lấy từ cafe-data.json.
- Không phóng đại: không "ngon nhất", "đông khách nhất", "ai cũng mê".
- Giờ mở cửa chỉ lấy từ cafe-data.json. Không tự đặt ra wifi, chỗ đậu xe, khuyến mãi, đánh giá, số khách, tên nhân viên.
- Kiến thức chung về đồ uống viết với chữ "thường". Cách quán pha cụ thể thì mời khách hỏi ở quầy hoặc gọi hotline.
- Kết bài luôn có địa chỉ 448 Tây Sơn, Đống Đa, Hà Nội và hotline 0348 211 711.

## (c) Nhật ký (giữ khoảng 30 dòng gần nhất)

| Ngày | Bài | Từ khoá chính |
|---|---|---|
| 2026-12-23 | bac-xiu-la-gi (lượt tối, đăng ngay; + link từ bài so sánh cà phê; GBP 2026-12-23-toi) | bạc xỉu là gì |
| 2026-12-23 | ca-phe-muoi-la-gi (đăng ngay 23/12 theo yêu cầu của Giang: bỏ duyệt, viết xong là đăng; + link từ bài so sánh cà phê) | cà phê muối là gì |
| 2026-12-21 | 10 bài Claude đăng thẳng theo yêu cầu của Giang: nuoc-ep-trai-cay-tay-son, sinh-to-tay-son-cafe-448, cold-brew-cafe-448, tra-gung-tra-hoa-cuc-ngay-lanh, do-uong-it-caffeine-buoi-toi, do-uong-tu-30k-tro-xuong-dong-da, sua-chua-huong-duong-nham-nhi, cafe-tay-son-uong-gi-theo-gio, goi-mon-cho-nhom-4-nguoi-tay-son, cafe-448-tay-son-o-dau | nước ép tây sơn, sinh tố tây sơn, cold brew tây sơn, trà gừng tây sơn, đi cafe buổi tối uống gì, đồ uống giá rẻ đống đa, sữa chua tây sơn, cafe mở 7h đống đa, cafe nhóm tây sơn, cafe 448 ở đâu |
| 2026-12-21 | tra-dao-cam-sa-tra-thai-tay-son (+ link từ bài cà phê và bài menu; GBP 2026-12-21) | trà đào cam sả tây sơn |
| 2026-12-21 | menu-bang-gia-cafe-448, ca-phe-muoi-bac-xiu-ca-phe-nau, khong-gian-cafe-448-tay-son (bài khởi đầu, đội Web) | xem bảng trên |
