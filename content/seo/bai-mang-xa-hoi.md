# Bài mạng xã hội: ba bài mỗi ngày, vui, có tương tác, hình không trùng

Yêu cầu của Giang ngày 29/12/2026, nguyên văn: "Tôi muốn 3 bài ở tất cả các nền tảng." và "Khuyến khích sáng tạo những icon, hoạt hoạ 2D hoặc tranh vẽ, sử dụng thêm meme thì càng tốt. Bài đăng mạng xã hội nên có tính tương tác hơn, hài hước hoặc những câu nói, câu đố vui vẻ, nhưng vẫn nên ngắn gọn."

File làm việc của đội nội dung, không lên web. Chỗ nào khác `cach-viet.md` về nhịp đăng thì theo file này.

## Mỗi ngày

| Buổi | Web | Google và Facebook |
|---|---|---|
| Sáng | 7:00, tự lên | đăng ngay trong lượt 7:37 |
| Trưa | 11:00, tự lên | hẹn 11:30 trên Buffer |
| Chiều | 17:00, tự lên | hẹn 17:30 trên Buffer |

- **Web:** ba bài cùng ngày trong Lịch nội dung lên lần lượt theo mã. Một bài đầy đủ 700 đến 1.200 từ, hai bài ngắn 350 đến 600 từ: câu đố có lời giải, một câu hỏi trả lời gọn, bản hình vẽ của một công thức. Bài ngắn vẫn cần từ khoá riêng, không trùng ý bài cũ. Không đủ ý thật thì đăng hai bài và nói rõ trong báo cáo, đừng viết cho đủ số.
- **Facebook:** làm đúng dạng bài mà website xếp cho từng buổi: phần `congThuc.tuan` trong bản `duyet.json`. Giang chọn dạng nào nhiều hay ít ở trang quản trị, mục Bài được ưa chuộng.
- **Lưu chữ:** mỗi bài trong lịch đi với một cặp Google và Facebook cùng buổi, ghi ở `content/gbp/<mã bài>.md` với hai mục `## Google`, `## Facebook` như cũ, kể cả khi bài Facebook không nói về bài blog đó. Nhờ vậy thanh tiến độ ở trang Bài viết đếm đủ. Hình ghi ở `content/gbp/<mã bài>-facebook.json` và `-google.json`.
- **Google:** cùng buổi, bài khác, hình khác. Người đọc đang tìm quán, nên bài Google có ít nhất một thông tin dùng được ngay: món, giá, chỗ ngồi, giờ mở cửa.

## Công thức rút từ bài được ưa chuộng

Số liệu và nguồn ở `bai-duoc-ua-chuong.json`.

1. **Đọc hai giây là hiểu.** Phần lớn bài Facebook dưới 200 ký tự. Highlands: bài chữ ngắn được 386 tương tác, bài ảnh 138,5.
2. **Người lạ cũng phải cười được.** Meme cần biết chuyện của quán mới hiểu thì bỏ.
3. **Mỗi bài một việc để làm:** đoán, chọn A hay B, đếm số ô, kể một chuyện. Chỉ một câu hỏi, đặt ở dòng riêng, hỏi điều người ta từng trải qua. Không hỏi cho có.
4. **Không dán link** ở bài đố, meme, bình chọn. Link dành cho bài sáng theo blog.
5. **Đáp án câu đố** nằm ở bài đố kế tiếp, hoặc trong ảnh thứ hai.
6. **Không bao giờ để trống phần chữ**, kể cả khi hình đã đủ ý.
7. Không hứa quà khi Giang chưa cho.

Giọng: cô Lật là người bạn hơi lười, thật thà, hay ngã nhưng luôn đứng dậy. Đùa về mình, không đùa về khách, ngoại hình, vùng miền, chính trị, bệnh tật, rượu bia khi lái xe.

## Hình vẽ

Nhân vật vẽ sẵn: `coLat` (cô lật đật trên kệ quầy bar), `ly`, `coc`, `phin`, `caTim`, `loMuoi`, `thoiBac`, `baoThuc`, `toLich`, `mayTinh`. Mặt: `mat` là mo, nham, x, lim, tron, sao, luom, tim; `mieng` là cuoi, ha, o, meu, ngang, run, luoi. Cô Lật có `nghieng`, `khan`, `moHoi`, `nuocMat`.

Khung: `haiKhung` (meme trước, sau), `doVui` (đuổi hình bắt chữ), `binhChon`, `motCau`, `bingo`. Mẫu đủ các loại trong `content/gbp/mau-hinh/`.

Màu chữ: nền tối thì chữ tự sang trắng; muốn khác thì đặt `mau` cho từng khung.

Phim (chữ nào cũng đổi được trong `phim`): `thuHai` (lịch rơi trúng đầu; đổi thứ bằng `thu` và `so`, ví dụ `"thu": "Thứ Sáu", "so": "8"`), `dayMuon` (hứa dậy sớm, chuông reo ba lần; `chu`, `gio`, `chot`, `loi`), `canhPhin` (đếm tới giọt 448; `mo`, `chu`, `cuoi`, `loi`). Một phim dùng lại phải đổi chữ và cách nhau ít nhất hai tuần.

```
node scripts/make-social-art.mjs content/gbp/mau-hinh/do-vui-bac-xiu.json --ra /tmp/anh         # dựng thử, mở xem bằng mắt
node scripts/make-social-art.mjs content/gbp/mau-hinh/do-vui-bac-xiu.json --ra /tmp/anh --ghi   # đăng xong thì ghi vào sổ
```

- **Không trùng:** công cụ so với `content/gbp/so-hinh.json` và báo TRÙNG khi lặp câu chữ trong 120 ngày, lặp ảnh thật trong 30 ngày, hoặc hình nhìn giống hệt. Báo trùng thì đổi ý, không đổi màu cho qua. Facebook và Google không dùng chung hình.
- **Vẽ thêm:** trong `canh` cho `{ "ve": "<path …/>", "x": 0, "y": 0 }`. Nét viền `#14213d` dày 9 đến 11, đầu nét tròn, tô phẳng. Mỗi tuần thêm ít nhất hai đồ vật hoặc nhân vật mới; cần nhân vật, khung hay phim dùng lâu dài thì ghi vào báo cáo để phiên website thêm.
- **Xen ảnh thật:** mỗi tuần 1 đến 2 bài dùng ảnh thật của quán, tăng lên 4 bài khi Giang gửi ảnh mới (kho hiện chỉ có 5 ảnh). Cắt ảnh cũng làm bằng công cụ này để được ghi sổ: `"hinh": [{ "anh": "public/photos/quay-pha-che.jpg", "kho": "doc", "cat": [trái, trên, rộng, cao] }]`, bỏ `cat` thì lấy giữa ảnh. Cùng một ảnh, dù cắt khác, cách nhau ít nhất 30 ngày. Mẫu: `anh-that-quay-bar.json`.
- Không dùng ảnh AI, ảnh hay nhân vật của người khác, ảnh chụp từ phim, logo thương hiệu khác. Meme thì lấy tình huống, vẽ lại bằng nhân vật của quán.
- Ảnh và phim tải thẳng lên Buffer, không đưa vào repo. Chỉ lưu tệp JSON.

## Gửi số liệu về web

Đầu mỗi lượt, đọc số liệu bài 14 ngày gần nhất trên Buffer rồi gửi về web, cùng khoá với `duyet.json`:

```
curl -s -X POST -H "Content-Type: application/json" --data @so.json "https://cafe448.com/doi-noi-dung/so-lieu?t=<khoá>"
```

`so.json`: `{ "bai": [{ "id": "<mã bài Buffer>", "kenh": "facebook", "ngay": "2026-12-30", "gio": "07:38", "buoi": "sang", "dang": "meme", "chu": "<câu đầu>", "thay": 12, "camXuc": 1, "binhLuan": 0, "chiaSe": 0, "bam": 1 }] }`. `dang` là mã trong `bai-duoc-ua-chuong.json`. Gửi lại bài cũ thì web cập nhật số. Không lưu tệp này vào repo.

## Mỗi thứ Hai

Tìm thêm 3 đến 5 bài đồ uống được nhiều người thích ở Việt Nam, có nguồn mở được và có số. Thêm vào `mau` trong `bai-duoc-ua-chuong.json`: trang, chữ, số, vì sao được thích, quán mình làm thế nào. Không có số thì không thêm. Bài Giang gửi (`congThuc.chuQuanGui`) thì học trước.
