# Đề bài chung cho đội nội dung · Cafe 448

Bạn viết bài cho blog của Cafe 448, quán ở 448 Tây Sơn, Đống Đa, Hà Nội. Mỗi món trên web sẽ có một cột "Đọc về món này" cạnh ảnh món. Chủ quán yêu cầu: mỗi món có ít nhất 2 bài nói về **công dụng** của đồ uống đó.

Đọc trước khi viết (chỉ đọc):
- `web/content/seo/ke-hoach.md` (giọng văn, bài đã có), `web/content/seo/chuyen-quan.md`
- `cafe-data.json` (giá, địa chỉ, giờ mở cửa: nguồn duy nhất cho thông tin quán; giá trong đó tính bằng nghìn đồng)
- `web/content/blog/bac-xiu-la-gi.md` (mẫu về cách trình bày) và các bài đã có về nhóm món của bạn

## Được ghi gì, ở đâu
- Bài viết: tạo tệp mới `web/content/blog/<slug>.md`, đúng các slug được giao. Không sửa, xoá bài đã có.
- Phần chữ cho trang món và chuyện của nhóm: `app/src/productGuides.json` và `app/src/menuStories.json`.
- Ngoài hai chỗ đó không sửa gì khác. Không commit, không push, không build, không chạy máy chủ, không đăng mạng xã hội, không gọi thêm agent khác. Không đăng nhập hay gửi gì lên cafe448.com.

## Sự thật là quan trọng nhất
1. **Không nói chữa bệnh.** Không viết đồ uống "chữa", "trị", "phòng", "ngăn ngừa" bệnh, "thải độc", "giảm cân", "đốt mỡ", "làm đẹp da", "tăng sức đề kháng". Viết theo kiểu: có chất gì, chất đó cơ thể dùng vào việc gì, nghiên cứu cho thấy tới đâu và còn chưa chắc ở đâu.
2. **Mỗi con số, mỗi kết luận về sức khoẻ phải có nguồn bạn đã mở đọc**, không chỉ đọc đoạn trích trên trang tìm kiếm. Ưu tiên: NIH Office of Dietary Supplements, USDA FoodData Central, Harvard Nutrition Source, Mayo Clinic, WHO, EFSA, FDA, tổng quan trên PubMed, Viện Dinh dưỡng, Bộ Y tế. Không dùng trang bán hàng hay trang tin chép lại. Không tìm được nguồn chắc thì bỏ ý đó.
3. Gắn liên kết nguồn ngay tại câu dùng số liệu, và liệt kê 2–4 nguồn ở mục `## Nguồn tham khảo` cuối bài (tên bài hoặc trang + liên kết). Mọi liên kết phải mở được.
4. Phân biệt rõ **quả tươi** với **nước ép / sinh tố / trà**: ép bỏ bã mất phần lớn chất xơ; pha thêm đường thì nhiều đường hơn. Số liệu của quả tươi phải ghi là của quả tươi.
5. **Không biết công thức của quán.** Không viết quán dùng loại nào, bao nhiêu đường, mua ở đâu, pha ra sao. Dùng chữ "thường". Cần thì mời khách hỏi ở quầy hoặc dặn ít đường khi đặt.
6. Có một mục nói thẳng **ai nên uống ít hoặc hỏi bác sĩ trước** khi có căn cứ (ví dụ bưởi và một số thuốc, caffeine khi mang thai, kali với người bệnh thận, đường với người tiểu đường, dị ứng). Đúng món thì mới viết.
7. Không bịa đánh giá, khuyến mãi, số khách, tên người, câu chuyện của quán. Không so sánh với quán khác.

## Cách viết
- Tiếng Việt tự nhiên, xưng "bạn", câu ngắn, chữ dễ hiểu. Câu đầu trả lời thẳng: món này có gì tốt cho bạn.
- 600–900 từ, không kéo dài cho đủ chữ. Mỗi bài một góc riêng: **không dùng chung khuôn mục hay câu mở đầu, câu kết giữa các bài** (Google hạ hạng các trang na ná nhau). Đổi thứ tự, đổi kiểu trình bày: có bài dùng bảng, có bài hỏi đáp, có bài kể theo thời điểm trong ngày.
- Tránh sáo ngữ và chữ phóng đại ("tuyệt vời", "thần kỳ", "siêu thực phẩm", "không thể bỏ lỡ"). Không dùng emoji. Không dùng dấu gạch ngang dài để nối ý.
- Ít nhất 2 liên kết nội bộ, hợp ngữ cảnh: tới bài đã có `/blog/<slug>` hoặc trang nhóm `/menu/ca-phe`, `/menu/nuoc-ep`, `/menu/sinh-to`, `/menu/tra`, `/menu/sua-chua`. Chỉ liên kết tới bài đang có trong `web/content/blog/` hoặc bài chính bạn viết trong lượt này.
- Kết bài gọn, có giá món (từ cafe-data.json), địa chỉ 448 Tây Sơn, Đống Đa, Hà Nội, giờ mở cửa 7:00 – 22:00 và hotline 0348 211 711. Mỗi bài diễn đạt một kiểu.

## Khuôn front matter (giữ đúng tên trường)
```
---
title: <dưới 60 ký tự, có tên món và ý "công dụng / có tốt không / uống lúc nào">
description: <120–155 ký tự>
date: <ngày đăng, giờ Việt Nam>
tag: Công dụng
keywords: <3–5 cụm người Việt hay tìm>
mon: <slug món, cách nhau bằng dấu phẩy, ví dụ: nuoc-ep-cam, nuoc-ep-buoi>
trich: <một câu chép nguyên văn từ bài, 40 tới 120 ký tự, đứng một mình vẫn hiểu>
---
```
Không có `status`, `rev`, `cover`. Giá trị không chứa dấu hai chấm kèm khoảng trắng ở giữa (dễ hỏng khi đọc); cần thì dùng dấu phẩy.
`mon` chỉ ghi món mà bài **thật sự có một đoạn nói về công dụng của món đó**. Slug món là tên món viết thường không dấu, nối bằng gạch ngang (ví dụ `tra-dao-cam-sa`, `ca-phe-den`, `coldbrew`, `nuoc-dua`, `chanh-tuyet`, `huong-duong`).

## Tệp JSON kèm theo
```json
{
  "products": {
    "<slug món>": {
      "lead": "Một tới hai câu ngắn, dưới 130 ký tự: vị ra sao, hợp khi nào. Không nói công dụng sức khoẻ.",
      "similarTitle": "Dưới 24 ký tự, ví dụ: Cũng chua thanh",
      "similar": ["3 slug món cùng tinh thần, có thể khác nhóm"],
      "about": [["Tiêu đề ngắn", "1–2 câu"], ["...", "..."], ["...", "..."]]
    }
  },
  "stories": {
    "<mã nhóm: coffee | juice | smoothie | tea | yogurt>": {
      "title": "Tên chuyện, dưới 48 ký tự",
      "intro": "1 câu, dưới 140 ký tự",
      "origin": [["Mốc hoặc nơi chốn ngắn", "1–2 câu có thật về nguồn gốc nguyên liệu"], ["...", "..."], ["...", "..."]],
      "why": "2–3 câu: vì sao nhóm món này có mặt trong menu và vì sao gồm những món đó. Chỉ suy từ chính menu (khác nhau về vị, giá, hợp với ai, lúc nào). KHÔNG viết quán lấy hàng ở đâu hay lý do riêng của chủ quán.",
      "sources": [["Tên nguồn", "https://..."]]
    }
  }
}
```
Chỉ viết `stories` cho nhóm được giao. Phần `origin` phải có nguồn đã mở đọc như bài viết.

## Trước khi báo xong
Tự đọc lại từng bài một lượt như người biên tập: số liệu khớp nguồn chưa, có câu nào hứa hẹn quá không, có câu nào lặp y hệt ở bài khác không, front matter đủ chưa, JSON đọc được chưa (`python3 -m json.tool`).
Báo cáo cuối gồm: danh sách tệp đã viết, 3–5 điểm bạn thấy bằng chứng còn yếu hoặc đã cố ý bỏ, và liên kết nào cần mở lại. Không chép lại nội dung bài.
