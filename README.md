# Website Cafe 448

Website của quán Cafe 448, 448 Tây Sơn, Đống Đa, Hà Nội: https://cafe448.com. Gồm trang khách, đặt món, blog, góp ý, trang quản trị và khu nhân viên.
React + Vite, Express, MySQL, Socket.IO. Phát triển từ dự án `f4corp` và xếp thư mục theo dự án đó.

## Chạy trên máy

Cần Node.js 22.13 trở lên và Docker.

```sh
cp .env.example .env     # điền hai mật khẩu MySQL, email và mật khẩu quản trị
npm install
npm run db:up            # MySQL 8.4
npm run dev              # mở http://localhost:5173
```

Lần chạy đầu tự tạo bảng, nhập menu từ `content/cafe-data.json` và bài viết, sản phẩm, số liệu của website cũ (nếu `DATA_DIR` có `game.db`).
`npm run db:down` tắt MySQL và giữ dữ liệu; thêm `--volumes` là xoá hết.

Sửa xong thì dựng lại và kiểm tra:

```sh
npm run build            # tạo lại build
npm test                 # cần MySQL thử ở cổng 3399, xem dưới
```

MySQL thử cho `npm test` (dữ liệu nằm trong bộ nhớ, tắt là mất):

```sh
docker run -d --name cafe448-test -p 127.0.0.1:3399:3306 -e MYSQL_ROOT_PASSWORD=testroot --tmpfs /var/lib/mysql mysql:8.4
```

## Thư mục

```text
index.html  styles.css  vite.config.js     khung HTML, bộ kiểu gốc, cấu hình dựng
package.json  docker-compose.yml  .env.example
src/                 giao diện (React)
  App.jsx  main.jsx  api.js  photos.js  menuCategories.js  menuSlug.js
  components/        mảnh dùng lại: layout, common, menu, blog, order, tour, auth
  context/           trạng thái dùng chung: đăng nhập, giỏ hàng, thông tin quán
  pages/             màn hình làm việc: admin, staff, counter, station, auth
  sections/          trang khách; house/ là các phòng của trang chủ
  routes/            địa chỉ nào mở trang nào
  hooks/             cuộn, dò phần đang xem, vuốt sang trang, buổi trong ngày
  data/              chữ và số liệu có sẵn: công thức, câu hay, ảnh minh hoạ, nhóm món
  utils/             hàm nhỏ không vẽ giao diện
  styles/            kiểu dáng; layout.css là khung chung của mọi trang
  tour/              mô hình 3D
server/              máy chủ (Express)
  index.js  auth.js  database.js
  routes/            API theo mảng: đơn tại quầy, blog, tổng quan, tài khoản, bàn
  services/          đơn hàng, góp ý, thư, thông báo, bàn, lượt khách
  content/           đọc bài viết, ảnh bìa, duyệt bài
  lib/               đường dẫn, giờ Việt Nam, dựng HTML, kho tệp giao diện
public/              ảnh, biểu tượng, sw.js: phát thẳng ra web
build/               bản dựng, phải commit cùng (máy chủ không tự dựng)
content/             bài viết của đội nội dung, thông tin quán (cafe-data.json), lịch trình (ops/)
deploy/              đưa lên Google Cloud
scripts/  test/      công cụ làm ảnh, dựng bản; kiểm thử với MySQL thật
docs/                hướng dẫn sửa giao diện, sơ đồ trang
legacy/              website cũ và game Đảo Gió Lành, giữ để quay về khi cần
```

- Sửa giao diện: `docs/giao-dien.md`. Sơ đồ trang và CSS: `docs/so-do-trang.md`. Viết bài: `content/README.md`.

## Dữ liệu nằm ở đâu

- **MySQL**: menu, đơn hàng, tài khoản, ca làm, bài viết soạn trong trang quản trị, số liệu.
- **`DATA_DIR`**: `uploads/` (ảnh, video), `feedback/` (góp ý). Dùng chung với website cũ. `web-assets/` là bản chép của `/assets` (`server/lib/assets.js`): lúc cập nhật, tệp trong `build` bị thay trước khi website khởi động lại, nhờ kho này trang không mất kiểu dáng. Tệp của bản cũ tự dọn sau 3 ngày; xoá cả thư mục cũng được, lần khởi động sau tự tạo lại.
- **`/healthz`**: `commit` là bản trên ổ đĩa, `running` là bản website đang chạy thật. Hai số khác nhau nghĩa là đang đổi bản, hoặc vừa lấy bài viết mới (không cần khởi động lại). `deploy` là số của script cập nhật trên máy chủ (`SCRIPT_VERSION` trong `deploy/startup.sh`).
- **Repo**, đọc lại khi file đổi, không cần khởi động lại:
  - `content/blog/*.md`: bài của đội nội dung. Cách viết và duyệt: `content/README.md`.
  - Lịch nội dung (`server/content/plan.js`): bảng `cms_items`, loại `plan`. Mỗi phút so với file Google Sheets theo mã bài; ô nào khác lần đồng bộ trước ở bên nào thì bên đó vừa sửa, cả hai cùng sửa một ô thì theo file.
  - `content/ops/status.json`: mục Lịch trình trong trang quản trị.
- `content/cafe-data.json`: thông tin quán, và menu cho lần chạy đầu. Sau đó sửa menu, giá ở `/admin/menu`.

Không bịa thông tin quán: giá, món, giờ mở cửa và khuyến mãi chỉ lấy từ `content/cafe-data.json` hoặc từ Giang.

## Quản trị và nhân viên

- `/admin`: việc cần làm hôm nay, đơn hàng, menu, doanh thu, bài viết, góp ý, nhân sự, tài khoản. `/quan-tri` cũ chuyển về đây.
- Tạm ngừng nhận đơn: công tắc ở trang đơn hàng. Ngoài giờ mở cửa website tự báo khách.
- Tài khoản nhân viên do quản trị viên tạo ở `/admin/staff`. Ở `/admin/accounts` quản trị viên cấp vai trò Nhân viên hoặc Khách hàng cho tài khoản có sẵn, có tác dụng ngay (`server/routes/accounts.js`, lưu ở bảng `account_changes`); không cấp hay thu quyền quản trị viên ở đây. Phòng ban (`src/data/departments.js`) chỉ là nhãn và đang tạm ẩn trên web, dữ liệu vẫn giữ. Nhân viên dùng `/orders` (đơn), `/orders/new` (tạo đơn tại quầy), `/shifts` (đăng ký ca), `/payroll` (bảng công).
- Lịch ca: hiện tuần trước, tuần này, tuần sau, 2 tuần nữa (`SCHEDULE_WEEKS` trong `src/data/shifts.js`, giao diện và máy chủ dùng chung). Nhân viên đăng ký từ hôm nay tới 2 tuần nữa, tuần trước chỉ xem; quản trị viên xếp được cả ca đã qua từ tuần trước.
- Ca đã qua mà không có giờ vào, giờ ra: quản trị viên bấm "Đã đi làm" là tính đủ ca (5 giờ), lưu ở cột `is_full_shift`; giờ vào, giờ ra vẫn để trống. "Bỏ xác nhận" thì ca trở lại như cũ.
- Chấm công (`/shifts#cham-cong`, `src/pages/staff/Attendance.jsx`, quy tắc ở `src/utils/attendance.js`): ca hôm nay và hai ngày tới. Nhân viên bấm Check-in từ giờ bắt đầu ca, nút tự đếm ngược trong 12 giờ trước đó; Check-out trong cùng ngày. Quản trị viên thấy ai đang làm, ai tới giờ mà chưa check-in.
- Bảng công: mọi ca đã vào làm mà chưa xác nhận đều nằm trong "Chờ bạn xác nhận", dù ở tháng nào (`UNCONFIRMED_SHIFTS`). Nhân viên quên bấm thì tự khai giờ (`claimed_in_at`, `claimed_out_at`), hoặc quản trị viên nhập giúp. Giờ khai chỉ thành giờ công khi quản trị viên bấm xác nhận.
- Lương tạm tính (`src/utils/payroll.js`): 20.000đ/giờ, giờ tăng ca 30.000đ/giờ. Tăng ca là giờ làm sau giờ kết thúc ca (kể cả hôm vào muộn) hoặc phần quá 5 giờ của một ca. Làm lố sang ca kế tiếp của chính mình thì phần đó cộng vào ca kế tiếp, giá thường, không mất phút nào. Ca xác nhận trước 28/12/2026 giữ cách cũ, chỉ tính phần quá 5 giờ (cột `uses_old_overtime`). Chỉ tính ca có đủ giờ vào, giờ ra và đã được quản trị viên xác nhận.
- Xếp ca: quản trị viên xếp ca thay nhân viên ở `/shifts`, ca được duyệt sẵn; cả ca đã qua trong tuần. Mọi thay đổi do người khác làm được báo ngay và lưu trong "Thay đổi gần đây".
- Bàn và mã QR (`/admin/tables`): mỗi bàn một mã ngẫu nhiên, địa chỉ `cafe448.com/ban/<mã>`. Khách quét mã thì không cần nhập tên, số điện thoại. Đổi tên bàn là tạo bàn mới, phải in lại mã.
- Màn hình gọi món (`/dat-mon`, mã ở `src/pages/station/`): nút Đặt món mở màn hình này ngay trên trang đang xem. Trên máy tính dùng chuột nó là cửa sổ nổi (điều kiện nằm ở cả `stationWidth.js` và `station.css`, sửa thì sửa cả hai); máy tính bảng và điện thoại thì chiếm trọn màn hình. Bố cục đổi theo bề rộng của khung (container query): từ 720px là ba cột, hẹp hơn thì nhóm món nằm ngang và đơn trượt từ dưới lên. Các nhóm món nối tiếp trong một khung cuộn tự nhiên; cột nhóm sáng theo chỗ đang xem (`useScrollSpy.js`). `src/hooks/stationPopup.js` giữ trang phía sau đứng yên và lo việc mở, đóng, nút Back. Khách tự gọi món; nhân viên đã đăng nhập thì thu tiền và in hoá đơn tại đây. Phần đơn dùng chung với giỏ hàng (`CustomerCart`) và trang Tạo đơn (`Ticket`, `useCounterOrder`).
- Hoá đơn (`src/components/order/Receipt.jsx`): in khổ 80mm hoặc 58mm bằng hộp thoại in của trình duyệt; đơn chưa trả tiền ghi "Phiếu tạm tính". Khách xem ở `/hoa-don/<khoá của đơn>`. Đây là phiếu của quán, không phải hoá đơn điện tử gửi cơ quan thuế.
- Thông báo về máy (web push): bật ở chuông trên đầu trang, từng máy một. iPhone phải thêm trang vào màn hình chính trước. Khoá gửi nằm trong bảng `settings` (`push-keys`); xoá khoá thì mọi máy phải bật lại. Không đưa tên hay số điện thoại khách vào thông báo.
- Trang Tạo đơn (`src/pages/counter/PickCard.jsx`): bấm + cạnh tên và giá để thêm món, bấm hoặc vuốt ảnh để xem ảnh khác, bấm tên để mở thông tin món. Trên điện thoại nút Xem đơn nằm sát trên thanh điều hướng.
- Sửa đơn chưa giao: `/orders/<số đơn>/edit`. Món đã gọi giữ giá lúc gọi. Ai sửa gì được lưu ở bảng `order_changes`.
- Đơn hàng đi qua: mới (`pending`), đang làm (`preparing`), xong chờ giao (`ready`), đã giao mà chưa thu đủ tiền (`served`), xong (`completed`). Khách trên web được mời ra lấy ở bước `ready`. Trong bảng, `ready` là đơn `preparing` đã có `ready_at`, `served` là đã có `served_at`.
- Thu tiền là một bước riêng: bấm "Xác nhận đã nhận" thì thêm một dòng vào `order_payments` (`POST /api/orders/:id/payment`), trả lại tiền là dòng số âm. Đơn chỉ `completed` khi đã thu đủ.
- Lượt khách (`server/services/visitors.js`, xem ở `/admin/analytics`): mỗi trình duyệt một mã ngẫu nhiên trong cookie `cafe448_khach`, máy chủ chỉ lưu mã đã băm, giữ 180 ngày. Khách quay lại là khách đã ghé từ một ngày trước đó. Không tính máy từng đăng nhập tài khoản của quán; tôn trọng tín hiệu không theo dõi của trình duyệt. Đổi cách đếm thì sửa cả mục Thông tin của bạn ở `/chinh-sach`.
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

Trả về `{ id, status, total, payment }`. Giá luôn lấy từ menu trên máy chủ. Đơn vào thẳng trạng thái `preparing` và có thể chuyển thẳng sang `completed`, không phụ thuộc giờ mở cửa hay công tắc nhận đơn trên web. Món hết thì trả lỗi 409 kèm `unavailable`. Sửa đơn bằng `PUT /api/staff/orders/:id` (xem `reviseOrder` trong `server/services/orders.js`). Đổi trạng thái bằng `PATCH /api/orders/:id/status`; máy khác nhận tin `orders:changed` qua Socket.IO.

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

### Nối Lịch nội dung với Google Sheets

Chạy một lần trong Cloud Shell, bằng tài khoản Google đang giữ máy chủ:

```bash
cd "$(mktemp -d)" && git clone -q --depth 1 https://github.com/giangbay/dao-gio-lanh.git . && bash deploy/noi-google-sheets.sh
```

Lệnh tạo một địa chỉ robot chỉ dùng cho việc này, gắn nó vào máy chủ rồi in địa chỉ đó. Không có khoá nào được tạo ra. Máy chủ phải khởi động lại một lần (website nghỉ khoảng 3 phút); trước đó lệnh sao lưu dữ liệu và giữ cố định địa chỉ IP. Chia sẻ file Google Sheets cho địa chỉ này với quyền Người chỉnh sửa, sau đó dán đường dẫn file ở trang quản trị, mục Lịch nội dung. Muốn ngắt: bỏ chia sẻ file.

### Ba bài mỗi ngày và trang Bài được ưa chuộng

- Bài trong Lịch nội dung lên web 7:00, 11:00, 17:00, xếp theo mã trong cùng ngày (`SLOTS` trong `server/content/plan.js`).
- `/admin/trends` gộp bằng chứng thị trường (`content/seo/bai-duoc-ua-chuong.json`), số liệu đội gửi về (`POST /doi-noi-dung/so-lieu`, khoá riêng của đội) và lựa chọn của chủ quán, rồi chia 21 bài mỗi tuần theo dạng (`server/content/trendMath.js`). Đội đọc kết quả ở phần `congThuc` của `duyet.json`.
- Hình vẽ cho mạng xã hội: nhân vật ở `src/social-art/`, khung và phim ở `scripts/social-art/`, dựng bằng `scripts/make-social-art.mjs`. Cách dùng: `content/seo/bai-mang-xa-hoi.md`.

### File "Số quán" cho app Văn phòng 448

Mỗi 5 phút, web ghi số tổng của quán vào một file Google Sheets riêng (`server/services/shopSheet.js`). Dùng chung địa chỉ robot ở trên. Dán đường dẫn file ở trang quản trị, mục Lịch trình, kết nối; mã file chỉ nằm trong bảng `settings`, không ghi vào repo.

- Tab `Số ngày`, cột A tới G: Ngày, Đơn, Doanh thu, Trung bình một đơn, Đơn huỷ, Khách vào web, Cập nhật lúc. Dòng 2 là 21/12/2026, mỗi ngày sau xuống một dòng. Mỗi lượt ghi đè 7 ngày gần nhất và điền bù ngày còn trống.
- Tab `Món bán chạy`, cột A tới D: Hạng, Món, Số phần, Cập nhật lúc. Dòng 2 tới 6 là 5 món của 30 ngày gần nhất.
- Số lấy từ `server/services/shopNumbers.js`, cùng chỗ với trang Tổng quan. Không ghi tên, số điện thoại, ghi chú hay mã đơn.
- Cột hay dòng bị xê dịch thì web dừng ghi và báo lỗi ở trang quản trị, không đè lên chỗ khác. Google Sheets hỏng không ảnh hưởng việc nhận đơn.

- Chạy đúng **một** tiến trình Node: giới hạn đăng nhập và Socket.IO nằm trong bộ nhớ.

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
