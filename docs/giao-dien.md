# Sửa giao diện

```sh
npm run build            # tạo lại build
npm test                 # cần MySQL thử ở cổng 3399, xem dưới
```

- **Khung chung của mọi trang** (`src/styles/layout.css`): bề ngang nội dung, lề, khoảng cách, lưới thẻ, trang có mục lục, và bảy mốc màn hình 374, 480, 640, 760, 1000, 1240, 1440. Trang nào cũng dùng các lớp ở đây (`container`, `with-index`, `card-grid`, `grid-fill`), không tự đặt bề ngang hay mốc riêng; `test/layout.test.js` sẽ báo.
- **Kiểu dáng**: `styles.css` là bộ kiểu gốc ở lớp dưới; bộ đang dùng nằm trong `src/styles`, nạp theo thứ tự ở `index.css`. Dùng chung: `base.css` (màu, chữ, nút), `layout.css` (khung), `scroll.css` (cuộn, mục lục, nút về đầu trang), `hover.css`, `lights.css`. Theo trang: `house.css`, `home.css`, `rooms.css`, `site.css`, `product.css`, `recipe.css`, `toon.css`, `blog.css`, `article.css`, `policy.css`, `tour.css`. Chỉ tải khi mở màn hình đó: `station.css`, `item-sheet.css`, `receipt.css` (gọi món), `work.css`, `shifts.css`, `counter.css`, `dish.css`, `tables.css`, `insight.css`, `profile.css` (quản trị, nhân viên). Sơ đồ trang nào dùng tệp nào: `docs/so-do-trang.md`.
- **Cuộn trang** (`src/hooks/scroll.js`, `src/styles/scroll.css`): trình duyệt tự cuộn theo tay, không chặn con lăn, không bắt dính từng màn hình (trên MacBook hai cách đó làm trang nhảy cóc). Hiệu ứng khi cuộn viết bằng `animation-timeline`, tự tắt khi máy không hỗ trợ hoặc bật giảm chuyển động.
- **Mục lục đánh dấu id** (`src/components/layout/SectionIndex.jsx`, `src/hooks/useScrollSpy.js`): mỗi phần của trang có một `id`, mục đang xem sáng lên và địa chỉ ghi `#id` để sao chép được. Dùng ở trang Bài viết, Menu, Chính sách, mục lục trong bài và cột nhóm món ở màn hình gọi món.
- **Khung trang**: khách dùng `SiteHeader`; quản trị và nhân viên dùng `WorkShell` (cột điều hướng, tìm nhanh Ctrl K, thanh dưới trên điện thoại). Danh sách trang làm việc ở `src/data/workNav.js`.
- **Dashboard**: `/admin`, số liệu từ `server/routes/dashboard.js`, biểu đồ ở `src/pages/admin/dashboard/charts.jsx`.
- **Tham số & database** (`/admin/object`, đường dẫn cũ `/object` tự chuyển tới): `src/pages/admin/AdminObjectPage.jsx`, máy chủ ở `server/routes/object.js`. Danh sách tham số ở `server/services/objectParams.js`; mỗi tham số phải có chỗ dùng thật (nhận đơn trên web, phút nhắc đơn chờ, mục tiêu bài blog mỗi tuần). Tab Database đọc cấu trúc từ `information_schema`, chỉ trả cấu trúc và số dòng, không trả dữ liệu. Chỉ mục mới thì thêm chú thích chỗ dùng vào `INDEX_USE`. Sơ đồ liên kết (`DatabaseMap.jsx`) lấy đường nối từ khoá ngoại thật; tên dễ hiểu và ví dụ từng bước ở `src/data/databaseStories.js`. Thêm bảng mới thì thêm tên vào `TABLE_GROUPS` và lời giải thích vào `TABLE_NOTE`, test sẽ báo nếu thiếu.
- **Trang nhóm món** (`/menu/ca-phe`, `/menu/nuoc-ep`, `/menu/sinh-to`, `/menu/tra`, `/menu/sua-chua`): đường dẫn ở `src/menuCategories.js`, chữ và câu hỏi hay gặp ở `src/data/menuGuides.js`, chuyện nguồn gốc nguyên liệu ở `src/data/menuStories.json` (kiến thức chung có nguồn; quán lấy hàng ở đâu thì chỉ ghi khi chủ quán đã kể). Liên kết cũ `/menu#nhom-tea` tự chuyển sang trang mới.
- **Trang món** (`ProductPage`, `ProductGallery`): câu giới thiệu, món tương ứng và phần "Về …" có sẵn ở `src/data/productGuides.json`; chữ nhập ở trang quản trị được dùng trước. Mỗi món tối đa `MAX_PHOTOS` (5) ảnh; ảnh minh hoạ thêm ghi ở `slides` trong `src/data/stockPhotos.json`.
- **Cột "Đọc về món này"**: bài trong `content/blog` có dòng `mon: nuoc-ep-cam, nuoc-ep-oi` ở đầu tệp (tên món trong đường dẫn) thì hiện cạnh các món đó. Mỗi món cần ít nhất 2 bài có `tag: Công dụng`; test sẽ báo nếu thiếu. Đề bài cho người viết: `docs/noi-dung/de-bai-bai-cong-dung.md`.
- **Trang sửa món** (`/admin/menu?edit=21`): `src/pages/admin/ProductEditor.jsx`, kiểu dáng ở `dish.css`.
- **Hình hoạt hoạ ở trang món** (`src/components/menu/Toon.jsx`, chuyển động ở `src/styles/toon.css`): mỗi đoạn trong `src/data/productGuides.json` ghi `[tiêu đề, chữ, cảnh]`, ví dụ `"taste sour sweet"`. Thêm món mới thì thêm ly của món vào `DRINKS`. Trong một trang không dùng một cảnh hai lần.
- **Ảnh trên thẻ món** chỉ để xem và đổi ảnh; tên và phần chữ mới mở trang món.
- **Phần 3D trên điện thoại** dùng một thanh nút cố định ở đáy (`TourBar` trong `src/components/tour/TourControls.jsx`). Đang ở trong 3D thì một ngón xoay mọi hướng, muốn cuộn trang thì bấm Thoát; bấm "Vào lại 3D" để điều khiển tiếp (`engaged` trong `ShopTour.jsx`).
- **Công thức định lượng** (`src/data/recipes.json`, tính toán ở `src/data/recipes.js`): lượng cho một ly (quán đang bán một cỡ), calo và đường theo bảng USDA SR Legacy, mỗi công thức ghi nguồn. Đây là công thức tham khảo, chưa phải công thức riêng của quán. Món mới trong menu phải có công thức, test sẽ báo.
- **Câu nói hay ở trang món** (`src/data/quotes.json`, `src/components/menu/QuoteCard.jsx`): 10 chủ đề, mỗi chủ đề 10 câu, câu nào cũng ghi người nói.
- **Ảnh tự căn vào điểm chính** (`src/utils/photoFocus.js`): ảnh có sẵn đã tính trước trong `src/data/photoFocus.json`; thêm ảnh minh hoạ thì chạy `python3 scripts/find-photo-focus.py` (cần numpy, Pillow). Ảnh quán tải lên thì trình duyệt tự tính.
- **Vuốt ngang để sang trang** (`src/hooks/useSwipePages.js`): chỉ trên màn hình cảm ứng, theo thứ tự `src/data/sitePages.js`. Vùng có cử chỉ riêng thì thêm `data-no-swipe`.
- **Trang chủ là căn nhà 448** (`src/sections/house`, kiểu dáng ở `src/styles/house.css`): vỉa hè với mặt tiền vẽ, tầng 1 (kệ và mặt quầy), cầu thang ba bậc, tầng 2 (ảnh phòng có chỗ ngồi bấm được, bài viết đóng khung), ban công. Trời theo giờ Hà Nội (`partOfDay` trong `src/utils/today.js`). Mỗi phòng có `data-floor`; `FloorRail.jsx` đọc các phòng này để vẽ thanh tầng, nên thêm phòng thì thêm một dòng trong `FLOORS`.
- **Ba trang giới thiệu cũng là phòng của căn nhà** (`src/styles/rooms.css`): Không gian là căn nhà cắt dọc (`house/Cutaway.jsx`, vùng từng chỗ ngồi ở `ZONES`), Về quán là tường gỗ với các con số trên biển men xanh, Ghé quán là cửa kính ghi địa chỉ, giờ mở cửa và bản đồ (`house/HoursDial.jsx` là đồng hồ 24 giờ).
- **Kệ "Hôm nay uống gì?"** ở trang chủ (`src/sections/house/DrinkShelf.jsx`, `src/components/menu/Vessel.jsx`): dựng theo kệ ô trắng ở quầy bar, năm chiếc ly vẽ tay chứa ảnh nguyên liệu và con lật đật. Ảnh (`src/data/shelfPhotos.js`) và món gợi ý đổi theo ngày ở Hà Nội (`src/utils/today.js`).
- **"Chọn nhanh vài món"** (`src/sections/house/PickTray.jsx`): bảng tên món và khay của món đang chọn, gồm bộ ảnh, giá, ly định lượng, năng lượng và ba đoạn kể. Chữ và số lấy từ `productGuides.json`, `recipes.json`.
- **Đèn chớp** (`src/styles/lights.css`): rê chuột vào nút, liên kết, thẻ thì chớp hai nhịp vàng rồi sáng hẳn; màn cảm ứng thì chớp khi chạm (`src/utils/lights.js`). Máy bật giảm chuyển động thì chỉ đổi màu.
- **Hiệu ứng rê chuột** nằm chung ở `src/styles/hover.css`; nút hay liên kết mới dùng lớp có sẵn (`button`, `icon-button`, `text-link`) là có hiệu ứng.
- **Thẻ câu hỏi** (`src/components/common/Faq.jsx`): mở một thẻ thì các thẻ cùng `name` tự đóng.
- **Trang Blog** (`src/sections/BlogPage.jsx`): mọi bài trên một trang. Bài mới nhất, rồi Dinh dưỡng xếp theo loại đồ uống, Bài đọc, Cộng đồng (`src/data/blogTopics.js`; nhãn cũ như "Công dụng" tự xếp vào đúng danh mục). Mỗi danh mục là một phần có id, ví dụ `/blog#dinh-duong`.
- **Trang đọc bài** (`src/sections/BlogPostPage.jsx`, `src/utils/article.js`): mục lục bên trái, bài trong khung cuộn, món và chỗ quảng cáo bên phải. Màn hình hẹp: cuộn qua khung mục lục thì mục lục thu thành nút ba gạch chạy theo bài (`ArticleTocMenu`). Mỗi bài có ít nhất ba ảnh: ảnh bìa `bia-<đường dẫn bài>`, ảnh đứng cạnh chữ `them-<đường dẫn bài>`, ảnh ngang `giua-<đường dẫn bài>` trong `src/data/stockPhotos.json`; ảnh thật cho bài về quán ở `SHOP_PHOTOS`.
- **Chỗ quảng cáo** 300×250 (`src/components/blog/AdSlot.jsx`): thêm vào `src/data/ads.json`. Còn trống thì hiện thẻ giới thiệu của quán. Quảng cáo của Google cần nới thêm Content-Security-Policy ở `server/index.js`.
- **Điện thoại ở trang Cách đặt món** (`src/components/order/OrderPhone.jsx`): chính là màn hình `/dat-mon` đặt trong khung máy, đơn gửi từ đó là đơn thật.
- **Chuyển trang** (`src/utils/pageMotion.js`): trang mới hiện ngay, ảnh có `data-morph` trên thẻ vừa bấm bay thành ảnh đầu trang (lớp `hero-photo`). Tắt khi máy bật giảm chuyển động.
- **Thẻ ảnh xoè** (`src/components/menu/FanPhotos.jsx`, kiểu dáng cuối `product.css`): ba ảnh nằm gọn trong khung ảnh của thẻ, rê chuột thì hai ảnh bên ló thêm một chút, thẻ không đổi chỗ hay đổi cỡ; dùng ở `/menu` và trang từng nhóm món (`isFan` của `DrinkCard`). Ảnh bên cạnh chỉ tải khi thẻ sắp vào màn hình.
- **Nguồn hàng của quán** (`sourcing` trong `src/data/menuStories.json`): chỉ ghi điều Giang đã kể trong `content/seo/chuyen-quan.md`.
- **Ảnh minh hoạ**: khai báo ở `src/data/stockPhotos.json`, tải về bằng `npm run stock-photos` (cần ImageMagick). Lấy từ nhiều kho cho dùng thương mại (Unsplash, Burst, freestocks, Foodiesfeed), không lấy ảnh do AI tạo. Không dùng một ảnh hai lần trên cùng trang; ảnh bìa chọn riêng cho một bài đặt tên `bia-<đường dẫn bài>`, bài không có thì tự nhận ảnh chưa bài nào dùng (`server/content/covers.js`). Mỗi ảnh phải có nguồn và liên kết; trang `/chinh-sach#nguon-anh` tự liệt kê. Món nào quán tải ảnh thật lên thì dùng ảnh thật.
- **Ảnh chia sẻ** Facebook, Zalo: `node scripts/make-og-image.mjs`.
- **Tham quan quán 3D** (`/space#tham-quan-3d`, `src/tour/`): cuộn gần tới thì tải, cuộn tới thì cửa mở và robot ra chào (`intro.js`, mỗi lần mở trình duyệt một lần), xong nhà tự mở.
  - `journey.js` phóng to: máy quay đi theo một đường qua 11 góc (ngoài phố, cửa, quầy bar, góc chụp ảnh, bàn cao, cầu thang, sofa, cây đào, ban công, giao thừa). Mỗi mốc ghi chỗ đặt máy, chỗ nhìn vào, góc nhìn và trời tối tới đâu; thêm hay đổi góc thì sửa `STOPS` và `MARKS`. Lăn xuống là đi tiếp, lăn lên là lùi; hết đường, nghỉ tay rồi lăn tiếp thì trang cuộn như thường.
  - `night.js` trời từ chiều sang nửa đêm, dãy phố đối diện và pháo hoa.
  - `party.js` đồ trang trí năm mới; `season.js` ghi ngày tự cất đi. Bàn ghế và lối đi nằm ở `building.js`, không phụ thuộc mùa. `test/walk.test.js` đo bề rộng lối đi, tính cả ghế.
  - `OPEN_FLOORS` trong `plan.js`: số tầng vào xem được. Tầng cao hơn chỉ hiện mờ; muốn mở lại thì tăng số này, sửa `closed` trong `floors.js` và thêm mốc vào `journey.js`.
  - `building.js` mô hình; `shell.js` ẩn hiện tầng, tường, mái; `floors.js` lời giới thiệu tầng và năm mặt; `furniture.js` sắp xếp đồ (bố trí chỉ lưu trên máy người xem, thêm hay bớt đồ thì đổi `STORAGE_KEY`).
  - `nav.js` lối đi, cầu thang và chỗ robot biết dẫn tới; `walker.js` đi lại; `robotTalk.js` hiểu câu hỏi và chọn lời, không dùng AI. Lời lấy từ menu, `productGuides.json`, `menuGuides.js`, `menuStories.json`; kiến thức pha chế ở `tour/barista.js` là cách làm phổ biến, không được viết như công thức của quán. Thêm câu trả lời thì thêm cả câu hỏi vào `test/robot.test.js`. Bấm "Gợi ý món" mở đúng màn hình gọi món của nút Đặt món (`useShowStation` trong `stationPopup.js`).
  - Sửa mô hình xong thì chụp lại ảnh tĩnh: `node scripts/make-tour-poster.mjs`. Giữ `three` ở bản 0.128: bản mới tính ánh sáng khác, màu sẽ lệch.

Hồ sơ riêng của mỗi tài khoản ở `/ho-so`: `pages/auth/ProfilePage.jsx`, máy chủ ở `server/routes/profile.js`. Máy chủ chỉ trả dữ liệu của người đang đăng nhập; món hay gọi tính từ đơn đặt lúc đã đăng nhập.

**Phải commit cả `build/`**: máy chủ không có bước build. `npm test` báo lỗi nếu quên build lại.

MySQL thử cho `npm test` (dữ liệu nằm trong bộ nhớ, tắt là mất):

```sh
docker run -d --name cafe448-test -p 127.0.0.1:3399:3306 -e MYSQL_ROOT_PASSWORD=testroot --tmpfs /var/lib/mysql mysql:8.4
```
