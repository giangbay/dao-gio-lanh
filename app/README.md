# Website Cafe 448

Website của quán ở https://cafe448.com: trang khách, đặt món, blog, góp ý, trang quản trị và khu nhân viên.
React + Vite, Express, MySQL, Socket.IO. Phát triển từ dự án `f4corp`.

## Chạy trên máy

Cần Node.js 22.13 trở lên và Docker.

```sh
cp .env.example .env     # điền hai mật khẩu MySQL, email và mật khẩu quản trị
npm install
npm run db:up            # MySQL 8.4
npm run dev              # mở http://localhost:5173
```

Lần chạy đầu tự tạo bảng, nhập menu từ `../cafe-data.json` và bài viết, sản phẩm, số liệu của website cũ (nếu `DATA_DIR` có `game.db`).
`npm run db:down` tắt MySQL và giữ dữ liệu; thêm `--volumes` là xoá hết.

## Sửa giao diện

```sh
npm run build            # tạo lại app/build
npm test                 # cần MySQL thử ở cổng 3399, xem dưới
```

- **Kiểu dáng**: `src/styles/base.css` (màu, chữ, nút, chuyển động dùng chung), `site.css` (trang khách), `work.css` (quản trị, nhân viên; khách không tải), `shifts.css` (lịch ca), `counter.css` (tạo đơn tại quầy), `station.css` (gọi món trên máy tính bảng), `item-sheet.css` (cửa sổ xem một món, dùng ở màn hình gọi món và trang Tạo đơn), `receipt.css` (hoá đơn), `tables.css` (bàn và mã QR), `policy.css` (trang Chính sách), `product.css` (trang món), `dish.css` (trang sửa món), `recipe.css` (công thức, câu nói hay), `insight.css` (tài khoản, lượt khách, sơ đồ database). `styles.css` và `cafe.css` là bộ kiểu gốc, nằm ở lớp dưới nên kiểu mới luôn thắng.
- **Khung trang**: khách dùng `SiteHeader`; quản trị và nhân viên dùng `WorkShell` (cột điều hướng, tìm nhanh Ctrl K, thanh dưới trên điện thoại). Danh sách trang làm việc ở `src/workNav.js`.
- **Dashboard**: `/admin`, số liệu từ `server/routes/dashboard.js`, biểu đồ ở `src/pages/admin/dashboard/charts.jsx`.
- **Tham số & database** (`/admin/object`, đường dẫn cũ `/object` tự chuyển tới): `src/pages/admin/AdminObjectPage.jsx`, máy chủ ở `server/routes/object.js`. Danh sách tham số ở `server/objectParams.js`; mỗi tham số phải có chỗ dùng thật (nhận đơn trên web, phút nhắc đơn chờ, mục tiêu bài blog mỗi tuần). Tab Database đọc cấu trúc từ `information_schema`, chỉ trả cấu trúc và số dòng, không trả dữ liệu. Chỉ mục mới thì thêm chú thích chỗ dùng vào `INDEX_USE`. Sơ đồ liên kết (`DatabaseMap.jsx`) lấy đường nối từ khoá ngoại thật; tên dễ hiểu và ví dụ từng bước ở `src/databaseStories.js`. Thêm bảng mới thì thêm tên vào `TABLE_GROUPS` và lời giải thích vào `TABLE_NOTE`, test sẽ báo nếu thiếu.
- **Trang nhóm món** (`/menu/ca-phe`, `/menu/nuoc-ep`, `/menu/sinh-to`, `/menu/tra`, `/menu/sua-chua`): đường dẫn ở `src/menuCategories.js`, chữ và câu hỏi hay gặp ở `src/menuGuides.js`, chuyện nguồn gốc nguyên liệu ở `src/menuStories.json` (kiến thức chung có nguồn; quán lấy hàng ở đâu thì chỉ ghi khi chủ quán đã kể). Liên kết cũ `/menu#nhom-tea` tự chuyển sang trang mới.
- **Trang món** (`ProductPage`, `ProductGallery`): câu giới thiệu, món tương ứng và phần "Về …" có sẵn ở `src/productGuides.json`; chữ nhập ở trang quản trị được dùng trước. Mỗi món tối đa `MAX_PHOTOS` (5) ảnh; ảnh minh hoạ thêm ghi ở `slides` trong `src/stockPhotos.json`.
- **Cột "Đọc về món này"**: bài trong `web/content/blog` có dòng `mon: nuoc-ep-cam, nuoc-ep-oi` ở đầu tệp (tên món trong đường dẫn) thì hiện cạnh các món đó. Mỗi món cần ít nhất 2 bài có `tag: Công dụng`; test sẽ báo nếu thiếu. Đề bài cho người viết: `docs/noi-dung/de-bai-bai-cong-dung.md`.
- **Trang sửa món** (`/admin/menu?edit=21`): `src/pages/admin/ProductEditor.jsx`, kiểu dáng ở `dish.css`.
- **Trang chia theo màn hình** (`src/usePanels.js`, `src/styles/panels.css`): phần nào ghi `data-panel` thì cao đúng một màn hình, lăn chuột là lướt sang phần kế. Khung có `data-scroll-box` chỉ cuộn khi trỏ chuột nằm trong khung; trỏ ở ngoài thì sang phần kế ngay. Tên ghi trong `data-panel` hiện trên thanh nút lên/xuống/đầu trang (`src/components/PageDock.jsx`). Thanh nút tự ẩn khi khung 3D chiếm đáy màn hình. Màn hình hẹp hoặc thấp thì cuộn như trang thường.
- **Hình hoạt hoạ ở trang món** (`src/components/Toon.jsx`, chuyển động ở `src/styles/toon.css`): mỗi đoạn trong `src/productGuides.json` ghi `[tiêu đề, chữ, cảnh]`, ví dụ `"taste sour sweet"`. Thêm món mới thì thêm ly của món vào `DRINKS`. Trong một trang không dùng một cảnh hai lần.
- **Ảnh trên thẻ món** chỉ để xem và đổi ảnh; tên và phần chữ mới mở trang món.
- **Phần 3D trên điện thoại** dùng một thanh nút cố định ở đáy (`TourBar` trong `src/components/TourControls.jsx`). Đang ở trong 3D thì một ngón xoay mọi hướng, muốn cuộn trang thì bấm Thoát; bấm "Vào lại 3D" để điều khiển tiếp (`engaged` trong `ShopTour.jsx`).
- **Công thức định lượng** (`src/recipes.json`, tính toán ở `src/recipes.js`): lượng cho một ly (quán đang bán một cỡ), calo và đường theo bảng USDA SR Legacy, mỗi công thức ghi nguồn. Đây là công thức tham khảo, chưa phải công thức riêng của quán. Món mới trong menu phải có công thức, test sẽ báo.
- **Câu nói hay ở trang món** (`src/quotes.json`, `src/components/QuoteCard.jsx`): 10 chủ đề, mỗi chủ đề 10 câu, câu nào cũng ghi người nói.
- **Ảnh tự căn vào điểm chính** (`src/photoFocus.js`): ảnh có sẵn đã tính trước trong `src/photoFocus.json`; thêm ảnh minh hoạ thì chạy `python3 scripts/find-photo-focus.py` (cần numpy, Pillow). Ảnh quán tải lên thì trình duyệt tự tính.
- **Vuốt ngang để sang trang** (`src/useSwipePages.js`): chỉ trên màn hình cảm ứng, theo thứ tự `src/sitePages.js`. Vùng có cử chỉ riêng thì thêm `data-no-swipe`.
- **Trang chủ là căn nhà 448** (`src/sections/house`, kiểu dáng ở `src/styles/house.css`): vỉa hè với mặt tiền vẽ, tầng 1 (kệ và mặt quầy), cầu thang ba bậc, tầng 2 (ảnh phòng có chỗ ngồi bấm được, bài viết đóng khung), ban công. Trời theo giờ Hà Nội (`partOfDay` trong `src/today.js`). Mỗi phòng có `data-floor`; `FloorRail.jsx` đọc các phòng này để vẽ thanh tầng, nên thêm phòng thì thêm một dòng trong `FLOORS`.
- **Ba trang giới thiệu cũng là phòng của căn nhà** (`src/styles/rooms.css`): Không gian là căn nhà cắt dọc (`house/Cutaway.jsx`, vùng từng chỗ ngồi ở `ZONES`), Về quán là tường gỗ với các con số trên biển men xanh, Ghé quán là cửa kính ghi địa chỉ, giờ mở cửa và bản đồ (`house/HoursDial.jsx` là đồng hồ 24 giờ).
- **Kệ "Hôm nay uống gì?"** ở trang chủ (`src/sections/DrinkShelf.jsx`, `src/components/Vessel.jsx`): dựng theo kệ ô trắng ở quầy bar, năm chiếc ly vẽ tay chứa ảnh nguyên liệu và con lật đật. Ảnh (`src/shelfPhotos.js`) và món gợi ý đổi theo ngày ở Hà Nội (`src/today.js`).
- **"Chọn nhanh vài món"** (`src/sections/PickTray.jsx`): bảng tên món và khay của món đang chọn, gồm bộ ảnh, giá, ly định lượng, năng lượng và ba đoạn kể. Chữ và số lấy từ `productGuides.json`, `recipes.json`.
- **Đèn chớp** (`src/styles/lights.css`): rê chuột vào nút, liên kết, thẻ thì chớp hai nhịp vàng rồi sáng hẳn; màn cảm ứng thì chớp khi chạm (`src/lights.js`). Máy bật giảm chuyển động thì chỉ đổi màu.
- **Hiệu ứng rê chuột** nằm chung ở `src/styles/hover.css`; nút hay liên kết mới dùng lớp có sẵn (`button`, `icon-button`, `text-link`) là có hiệu ứng.
- **Thẻ câu hỏi** (`src/components/Faq.jsx`): mở một thẻ thì các thẻ cùng `name` tự đóng.
- **Trang Blog** (`src/sections/BlogPage.jsx`): ba danh mục Bài đọc, Dinh dưỡng, Cộng đồng (`src/blogTopics.js`, nhãn cũ như "Công dụng" tự xếp vào đúng danh mục). `/blog?chu-de=dinh-duong` mở một danh mục.
- **Trang đọc bài** (`src/sections/BlogPostPage.jsx`, `src/article.js`): mục lục bên trái, bài trong khung cuộn, món và chỗ quảng cáo bên phải. Màn hình hẹp: cuộn qua khung mục lục thì mục lục thu thành nút ba gạch chạy theo bài (`ArticleTocMenu`). Mỗi bài có ít nhất ba ảnh: ảnh bìa `bia-<đường dẫn bài>`, ảnh đứng cạnh chữ `them-<đường dẫn bài>`, ảnh ngang `giua-<đường dẫn bài>` trong `src/stockPhotos.json`; ảnh thật cho bài về quán ở `SHOP_PHOTOS`.
- **Chỗ quảng cáo** 300×250 (`src/components/AdSlot.jsx`): thêm vào `src/ads.json`. Còn trống thì hiện thẻ giới thiệu của quán. Quảng cáo của Google cần nới thêm Content-Security-Policy ở `server/index.js`.
- **Điện thoại ở trang Cách đặt món** (`src/components/OrderPhone.jsx`): chính là màn hình `/dat-mon` đặt trong khung máy, đơn gửi từ đó là đơn thật.
- **Chuyển trang** (`src/pageMotion.js`): trang mới hiện ngay, ảnh có `data-morph` trên thẻ vừa bấm bay thành ảnh đầu trang (lớp `hero-photo`). Tắt khi máy bật giảm chuyển động.
- **Thẻ ảnh xoè** (`src/components/FanPhotos.jsx`, kiểu dáng cuối `product.css`): ba ảnh nằm gọn trong khung ảnh của thẻ, rê chuột thì hai ảnh bên ló thêm một chút, thẻ không đổi chỗ hay đổi cỡ; dùng ở `/menu` và trang từng nhóm món (`isFan` của `DrinkCard`). Ảnh bên cạnh chỉ tải khi thẻ sắp vào màn hình.
- **Nguồn hàng của quán** (`sourcing` trong `src/menuStories.json`): chỉ ghi điều Giang đã kể trong `../web/content/seo/chuyen-quan.md`.
- **Ảnh minh hoạ**: khai báo ở `src/stockPhotos.json`, tải về bằng `npm run stock-photos` (cần ImageMagick). Lấy từ nhiều kho cho dùng thương mại (Unsplash, Burst, freestocks, Foodiesfeed), không lấy ảnh do AI tạo. Không dùng một ảnh hai lần trên cùng trang; ảnh bìa chọn riêng cho một bài đặt tên `bia-<đường dẫn bài>`, bài không có thì tự nhận ảnh chưa bài nào dùng (`server/content/covers.js`). Mỗi ảnh phải có nguồn và liên kết; trang `/chinh-sach#nguon-anh` tự liệt kê. Món nào quán tải ảnh thật lên thì dùng ảnh thật.
- **Ảnh chia sẻ** Facebook, Zalo: `node scripts/make-og-image.mjs`.
- **Tham quan quán 3D** (`/space#tham-quan-3d`, `src/tour/`): cuộn gần tới thì tải, cuộn tới thì cửa mở và robot ra chào (`intro.js`, mỗi lần mở trình duyệt một lần), xong nhà tự mở.
  - `dive.js` phóng to: bay thẳng từ trên xuống, tầng 4 tới tầng 2 tan dần. Con lăn chuột phóng khi khách đang ở trong 3D; lùi hết cỡ rồi lăn tiếp thì trang cuộn.
  - `building.js` mô hình; `shell.js` ẩn hiện tầng, tường, mái; `floors.js` lời giới thiệu tầng và năm mặt; `furniture.js` sắp xếp đồ (bố trí chỉ lưu trên máy người xem, thêm hay bớt đồ thì đổi `STORAGE_KEY`).
  - `nav.js` lối đi, cầu thang và chỗ robot biết dẫn tới; `walker.js` đi lại; `robotTalk.js` hiểu câu hỏi và chọn lời, không dùng AI. Lời lấy từ menu, `productGuides.json`, `menuGuides.js`, `menuStories.json`; kiến thức pha chế ở `tour/barista.js` là cách làm phổ biến, không được viết như công thức của quán. Thêm câu trả lời thì thêm cả câu hỏi vào `test/robot.test.js`. Bấm "Gợi ý món" mở đúng màn hình gọi món của nút Đặt món (`useShowStation` trong `stationPopup.js`).
  - Sửa mô hình xong thì chụp lại ảnh tĩnh: `node scripts/make-tour-poster.mjs`. Giữ `three` ở bản 0.128: bản mới tính ánh sáng khác, màu sẽ lệch.

Hồ sơ riêng của mỗi tài khoản ở `/ho-so`: `pages/auth/ProfilePage.jsx`, máy chủ ở `server/routes/profile.js`. Máy chủ chỉ trả dữ liệu của người đang đăng nhập; món hay gọi tính từ đơn đặt lúc đã đăng nhập.

**Phải commit cả `build/`**: máy chủ không có bước build. `npm test` báo lỗi nếu quên build lại.

MySQL thử cho `npm test` (dữ liệu nằm trong bộ nhớ, tắt là mất):

```sh
docker run -d --name cafe448-test -p 127.0.0.1:3399:3306 -e MYSQL_ROOT_PASSWORD=testroot --tmpfs /var/lib/mysql mysql:8.4
```

## Thư mục

| Đường dẫn | Nội dung |
|---|---|
| `src/pages/` | Trang khách; `admin/` là quản trị, `admin/content/` là bài viết, duyệt bài, góp ý, số liệu, lịch trình |
| `src/cafe.js` | Tên, địa chỉ, hotline, liên hệ (đọc từ `../cafe-data.json`) |
| `server/index.js` | API tài khoản, menu, đơn hàng, ca làm, bảng tin |
| `server/orders.js`, `server/routes/counter.js` | Tính giá và lưu đơn (dùng chung cho web và quầy), API tạo đơn tại quầy |
| `server/push.js`, `server/reminders.js`, `public/sw.js` | Thông báo về máy của nhân viên, nhắc đơn chờ quá 3 phút |
| `server/tables.js` | Bàn và mã QR |
| `server/routes/content.js`, `server/content/` | Blog, duyệt bài, nhập dữ liệu cũ |
| `server/pages.js`, `server/routes/seo.js` | Chữ và thẻ có sẵn trong HTML, sitemap, RSS, robots, đường dẫn cũ |
| `server/feedback.js`, `media.js`, `mailer.js` | Góp ý, ảnh và video tải lên, gửi thư |
| `test/` | Kiểm thử chạy máy chủ thật với MySQL thật |

## Dữ liệu nằm ở đâu

- **MySQL**: menu, đơn hàng, tài khoản, ca làm, bài viết soạn trong trang quản trị, số liệu.
- **`DATA_DIR`**: `uploads/` (ảnh, video), `feedback/` (góp ý). Dùng chung với website cũ. `web-assets/` là bản chép của `/assets` (`server/assets.js`): lúc cập nhật, tệp trong `app/build` bị thay trước khi website khởi động lại, nhờ kho này trang không mất kiểu dáng. Tệp của bản cũ tự dọn sau 3 ngày; xoá cả thư mục cũng được, lần khởi động sau tự tạo lại.
- **`/healthz`**: `commit` là bản trên ổ đĩa, `running` là bản website đang chạy thật. Hai số khác nhau nghĩa là đang đổi bản, hoặc vừa lấy bài viết mới (không cần khởi động lại).
- **Repo**, đọc lại khi file đổi, không cần khởi động lại:
  - `../web/content/blog/*.md`: bài của đội nội dung. Cách viết và duyệt: `../web/README.md`.
  - `../ops/status.json`: mục Lịch trình trong trang quản trị.
- `../cafe-data.json`: thông tin quán, và menu cho lần chạy đầu. Sau đó sửa menu, giá ở `/admin/menu`.

Không bịa thông tin quán: giá, món, giờ mở cửa và khuyến mãi chỉ lấy từ `cafe-data.json` hoặc từ Giang.

## Quản trị và nhân viên

- `/admin`: việc cần làm hôm nay, đơn hàng, menu, doanh thu, bài viết, góp ý, nhân sự, tài khoản. `/quan-tri` cũ chuyển về đây.
- Tạm ngừng nhận đơn: công tắc ở trang đơn hàng. Ngoài giờ mở cửa website tự báo khách.
- Tài khoản nhân viên do quản trị viên tạo ở `/admin/staff`. Ở `/admin/accounts` quản trị viên cấp vai trò Nhân viên hoặc Khách hàng cho tài khoản có sẵn, có tác dụng ngay (`server/routes/accounts.js`, lưu ở bảng `account_changes`); không cấp hay thu quyền quản trị viên ở đây. Phòng ban (`src/departments.js`) hiện chỉ là nhãn. Nhân viên dùng `/orders` (đơn), `/orders/new` (tạo đơn tại quầy), `/shifts` (đăng ký ca), `/payroll` (bảng công).
- Lịch ca: đăng ký được tuần này và tuần sau (`getScheduleRange` trong `server/index.js`).
- Bảng công: mọi ca đã vào làm mà chưa xác nhận đều nằm trong "Chờ bạn xác nhận", dù ở tháng nào (`UNCONFIRMED_SHIFTS`). Nhân viên quên bấm thì tự khai giờ (`claimed_in_at`, `claimed_out_at`), hoặc quản trị viên nhập giúp. Giờ khai chỉ thành giờ công khi quản trị viên bấm xác nhận.
- Lương tạm tính (`src/payroll.js`): 20.000đ/giờ cho 5 giờ đầu của ca, 30.000đ/giờ cho phần vượt. Chỉ tính ca có đủ giờ vào, giờ ra và đã được quản trị viên xác nhận.
- Xếp ca: quản trị viên xếp ca thay nhân viên ở `/shifts`, ca được duyệt sẵn; cả ca đã qua trong tuần. Mọi thay đổi do người khác làm được báo ngay và lưu trong "Thay đổi gần đây".
- Bàn và mã QR (`/admin/tables`): mỗi bàn một mã ngẫu nhiên, địa chỉ `cafe448.com/ban/<mã>`. Khách quét mã thì không cần nhập tên, số điện thoại. Đổi tên bàn là tạo bàn mới, phải in lại mã.
- Màn hình gọi món (`/dat-mon`, mã ở `src/pages/station/`): nút Đặt món mở màn hình này ngay trên trang đang xem. Trên máy tính dùng chuột nó là cửa sổ nổi (điều kiện nằm ở cả `stationWidth.js` và `station.css`, sửa thì sửa cả hai); máy tính bảng và điện thoại thì chiếm trọn màn hình. Bố cục đổi theo bề rộng của khung (container query): từ 720px là ba cột, hẹp hơn thì nhóm món nằm ngang và đơn trượt từ dưới lên. Mỗi nhóm món là một trang bắt dính khi cuộn; `usePagedWheel.js` lo con lăn và bàn di. `src/stationPopup.js` giữ trang phía sau đứng yên và lo việc mở, đóng, nút Back. Khách tự gọi món; nhân viên đã đăng nhập thì thu tiền và in hoá đơn tại đây. Phần đơn dùng chung với giỏ hàng (`CustomerCart`) và trang Tạo đơn (`Ticket`, `useCounterOrder`).
- Hoá đơn (`src/components/Receipt.jsx`): in khổ 80mm hoặc 58mm bằng hộp thoại in của trình duyệt; đơn chưa trả tiền ghi "Phiếu tạm tính". Khách xem ở `/hoa-don/<khoá của đơn>`. Đây là phiếu của quán, không phải hoá đơn điện tử gửi cơ quan thuế.
- Thông báo về máy (web push): bật ở chuông trên đầu trang, từng máy một. iPhone phải thêm trang vào màn hình chính trước. Khoá gửi nằm trong bảng `settings` (`push-keys`); xoá khoá thì mọi máy phải bật lại. Không đưa tên hay số điện thoại khách vào thông báo.
- Trang Tạo đơn (`src/pages/counter/PickCard.jsx`): bấm + cạnh tên và giá để thêm món, bấm hoặc vuốt ảnh để xem ảnh khác, bấm tên để mở thông tin món. Trên điện thoại nút Xem đơn nằm sát trên thanh điều hướng.
- Sửa đơn chưa giao: `/orders/<số đơn>/edit`. Món đã gọi giữ giá lúc gọi. Ai sửa gì được lưu ở bảng `order_changes`.
- Đơn hàng đi qua: mới (`pending`), đang làm (`preparing`), xong chờ giao (`ready`), đã giao mà chưa thu đủ tiền (`served`), xong (`completed`). Khách trên web được mời ra lấy ở bước `ready`. Trong bảng, `ready` là đơn `preparing` đã có `ready_at`, `served` là đã có `served_at`.
- Thu tiền là một bước riêng: bấm "Xác nhận đã nhận" thì thêm một dòng vào `order_payments` (`POST /api/orders/:id/payment`), trả lại tiền là dòng số âm. Đơn chỉ `completed` khi đã thu đủ.
- Lượt khách (`server/visitors.js`, xem ở `/admin/analytics`): mỗi trình duyệt một mã ngẫu nhiên trong cookie `cafe448_khach`, máy chủ chỉ lưu mã đã băm, giữ 180 ngày. Khách quay lại là khách đã ghé từ một ngày trước đó. Không tính máy từng đăng nhập tài khoản của quán; tôn trọng tín hiệu không theo dõi của trình duyệt. Đổi cách đếm thì sửa cả mục Thông tin của bạn ở `/chinh-sach`.
- Doanh thu chỉ tính đơn đã hoàn tất, gồm đơn trên web (`channel = web`) và đơn tạo tại quầy (`channel = counter`).
- `/shop` ẩn cho tới khi có sản phẩm thật đang bán.

## API tạo đơn tại quầy

Màn hình `/orders/new` và phần mềm bán hàng trên máy POS sau này dùng chung `POST /api/staff/orders`. Cần đăng nhập bằng tài khoản nhân viên hoặc quản trị viên (cookie phiên) và gửi kèm header `X-Requested-With: XMLHttpRequest`.

```json
{
  "clientKey": "UUID mới cho mỗi đơn; gửi lại cùng khoá thì vẫn chỉ có một đơn",
  "items": [{ "menuItemId": 4, "quantity": 2 }],
  "toppings": 1,
  "fulfillment": "dine_in hoặc takeaway",
  "payment": "cash, transfer hoặc null khi chưa thu tiền",
  "tableNumber": "4", "customerName": "", "customerPhone": "", "note": ""
}
```

Trả về `{ id, status, total, payment }`. Giá luôn lấy từ menu trên máy chủ. Đơn vào thẳng trạng thái `preparing` và có thể chuyển thẳng sang `completed`, không phụ thuộc giờ mở cửa hay công tắc nhận đơn trên web. Món hết thì trả lỗi 409 kèm `unavailable`. Sửa đơn bằng `PUT /api/staff/orders/:id` (xem `reviseOrder` trong `server/orders.js`). Đổi trạng thái bằng `PATCH /api/orders/:id/status`; máy khác nhận tin `orders:changed` qua Socket.IO.

## Đưa lên mạng

Xem mục "Đưa lên mạng" trong `../README.md`. Chạy đúng **một** tiến trình Node: giới hạn đăng nhập và Socket.IO nằm trong bộ nhớ.
