# Sơ đồ các trang

Trang nào dẫn tới trang nào, và dùng tệp CSS nào. Lập bằng cách mở từng trang trên website thử ngày 24/12/2026. Địa chỉ khai báo ở `src/routes/AppRoutes.jsx`.

```mermaid
flowchart LR
  home[Trang chủ] --> menu[Menu] --> nhom[Nhóm món] --> mon[Một món]
  home --> space[Không gian]
  home --> blog[Bài viết] --> bai[Đọc bài] --> mon
  story[Về quán] --> space
  story --> visit[Ghé quán] --> chinhsach[Cách đặt và nhận món]
  visit --> gopy[Góp ý]
  menu & mon & home --> datmon[Đặt món] --> hoadon[Hoá đơn]
  login[Đăng nhập] --> hoso[Hồ sơ] --> ad[Quản trị]
  datmon -. đơn mới .-> donhang[Đơn hàng] --> taodon[Tạo đơn]
```

**Mọi trang dùng chung**: `styles.css` (bộ kiểu gốc mang từ f4corp, nằm lớp dưới cùng), `base.css` (màu, chữ, nút, bóng đổ), `layout.css` (khung: bề ngang, lề, lưới, mốc màn hình), `scroll.css` (cuộn, mục lục, nút về đầu trang), `hover.css` (hiệu ứng rê chuột), `lights.css` (đèn sáng dần khi rê và chạm).

Trên mọi trang khách, thanh đầu trang dẫn tới Menu, Không gian, Bài viết, Về quán, Ghé quán, Đặt món, Đăng nhập; chân trang có thêm Cách đặt và nhận món, Góp ý.

## Trang khách

Khung: `SiteHeader`, `SiteFooter`, `PageDock`.

| Trang | Địa chỉ | Tệp | Dẫn tới | CSS riêng |
|---|---|---|---|---|
| Trang chủ | `/` | `src/sections/HomePage.jsx` | Menu, Một món, Nhóm món, Không gian, Đọc bài, Bài viết, Góp ý, Đặt món | `site.css`, `house.css`, `home.css`, `blog.css`, `toon.css`, `recipe.css` |
| Menu | `/menu` | `src/sections/MenuPage.jsx` | Nhóm món, Một món, Không gian, Đặt món | `site.css`, `product.css` |
| Nhóm món | `/menu/ca-phe, /menu/tra…` | `src/sections/MenuGroupPage.jsx` | Menu, Một món, Bài viết, Đọc bài, Đặt món | `site.css`, `product.css` |
| Một món | `/menu/tra-gung-…` | `src/sections/ProductPage.jsx` | Menu, Nhóm món, Đọc bài, Đăng nhập, Đặt món | `site.css`, `product.css`, `recipe.css`, `toon.css`, `article.css` |
| Không gian | `/space` | `src/sections/SpacePage.jsx` | Menu, Ghé quán, Đăng nhập, Đặt món | `site.css`, `rooms.css`, `house.css`, `home.css`, `tour.css` |
| Về quán | `/story` | `src/sections/StoryPage.jsx` | Ghé quán, Không gian, Nhóm món, Menu, Đặt món | `site.css`, `rooms.css`, `house.css`, `home.css` |
| Ghé quán | `/visit` | `src/sections/VisitPage.jsx` | Góp ý, Menu, Cách đặt và nhận món, Đặt món | `site.css`, `rooms.css`, `house.css` |
| Bài viết | `/blog` | `src/sections/BlogPage.jsx` | Đọc bài, Góp ý, Đặt món | `site.css`, `blog.css` |
| Đọc bài | `/blog/tên-bài` | `src/sections/BlogPostPage.jsx` | Bài viết, Một món, Menu, Đặt món | `site.css`, `article.css`, `blog.css` |
| Cách đặt và nhận món | `/chinh-sach` | `src/sections/ShopPoliciesPage.jsx` | Trang chủ, Ghé quán, Đặt món | `site.css`, `policy.css`, `station.css`, `counter.css` |
| Góp ý | `/gop-y` | `src/sections/FeedbackPage.jsx` | Đặt món | `site.css` |

## Đặt món và tài khoản

Khung: màn hình gọi món và hoá đơn có khung riêng; đăng nhập, hồ sơ dùng khung trang khách.

| Trang | Địa chỉ | Tệp | Dẫn tới | CSS riêng |
|---|---|---|---|---|
| Đặt món | `/dat-mon` | `src/pages/station/OrderStation.jsx` | Đăng nhập | `station.css`, `counter.css`, `item-sheet.css`, `receipt.css` |
| Thực đơn tại bàn (mở từ mã QR trên bàn) | `/tai-ban` | `src/pages/table/TableMenuPage.jsx` | Menu | `table-menu.css` |
| Hoá đơn | `/hoa-don/mã-đơn` | `src/pages/station/ReceiptPage.jsx` | Menu | `receipt.css` |
| Đăng nhập | `/login` | `src/pages/auth/LoginPage.jsx` | Trang chủ | `site.css` |
| Hồ sơ của tôi | `/ho-so` | `src/pages/auth/ProfilePage.jsx` | Menu, Tổng quan, Quản lý đơn, Sản phẩm, Chấm công, lịch ca và bảng công | `site.css`, `profile.css` |

## Nhân viên

Khung: `WorkShell`, thêm `work-skin.css` cho mọi trang.

| Trang | Địa chỉ | Tệp | Dẫn tới | CSS riêng |
|---|---|---|---|---|
| Đơn hàng | `/orders` | `src/pages/OrdersPage.jsx` | Tạo đơn tại quầy | `work.css`, `counter.css` |
| Tạo đơn tại quầy | `/orders/new` | `src/pages/counter/CounterPage.jsx` | — | `work.css`, `counter.css`, `item-sheet.css`, `receipt.css` |
| Chấm công, lịch ca và bảng công | `/shifts` | `src/pages/staff/StaffSchedulePage.jsx`, chấm công ở `Attendance.jsx` | — | `work.css`, `shifts.css` |
| Cộng đồng | `/chat` | `src/pages/ChatPage.jsx` | — | `work.css` |

## Quản trị

Khung: `WorkShell`, thêm `work-skin.css` cho mọi trang.

| Trang | Địa chỉ | Tệp | Dẫn tới | CSS riêng |
|---|---|---|---|---|
| Tổng quan | `/admin` | `src/pages/admin/AdminDashboardPage.jsx` | Tạo đơn tại quầy, Sản phẩm, Chấm công, lịch ca và bảng công, Doanh thu, Quản lý đơn, Lượt truy cập | `work.css`, `shop-floor.css` |
| Quản lý đơn | `/admin/orders` | `src/pages/admin/OrderManagementSection.jsx` | Tạo đơn tại quầy | `work.css`, `counter.css` |
| Sản phẩm | `/admin/menu` | `src/pages/admin/AdminMenuSection.jsx` | Một món | `work.css`, `dish.css` |
| Doanh thu | `/admin/revenue` | `src/pages/admin/AdminRevenuePage.jsx` | — | `work.css` |
| Bàn và mã QR | `/admin/tables` | `src/pages/admin/AdminTablesPage.jsx` | — | `work.css`, `tables.css`, `table-menu.css` |
| Bài viết: mục tiêu, lịch, đọc bài | `/admin/posts` (`/admin/plan` và `/admin/reviews` cũ tự chuyển sang đây) | `src/pages/admin/content/AdminPostsPage.jsx` | Viết bài mới | `plan.css`, `article.css` |
| Góp ý của khách | `/admin/feedback` | `src/pages/admin/content/AdminFeedbackPage.jsx` | — | `work.css` |
| Thêm nhân viên | `/admin/staff` | `src/pages/admin/AdminStaffPage.jsx` | Tài khoản | `work.css` |
| Tài khoản | `/admin/accounts` | `src/pages/admin/AdminAccountsPage.jsx` | Thêm nhân viên | `work.css`, `insight.css` |
| Lượt truy cập | `/admin/analytics` | `src/pages/admin/AdminAnalyticsPage.jsx` | Bài viết, Đọc bài, Cách đặt và nhận món, Menu, Nhóm món, Trang chủ, Góp ý, Không gian, Về quán, Ghé quán | `work.css`, `insight.css` |
| Số liệu theo tuần | `/admin/metrics` | `src/pages/admin/content/AdminMetricsPage.jsx` | — | `work.css` |
| Tình trạng SEO | `/admin/seo` | `src/pages/admin/AdminSeoPage.jsx` | — | `work.css` |
| Lịch trình, kết nối | `/admin/ops` | `src/pages/admin/content/AdminOpsPage.jsx` | — | `work.css` |
| Sức khoẻ website | `/admin/health` | `src/pages/admin/AdminHealthPage.jsx` | — | `work.css` |
| Tham số & database | `/admin/object` | `src/pages/admin/AdminObjectPage.jsx` | — | `work.css`, `insight.css` |
