// Điều hướng trong khu làm việc. "badge" là tên con số lấy từ useWorkBadges.
export const ADMIN_NAV = [
  {
    links: [
      { to: "/admin", label: "Tổng quan", icon: "home", end: true },
      { to: "/admin/orders", label: "Đơn hàng", icon: "orders", badge: "orders", also: [/^\/orders(\/\d+\/edit)?$/] },
      { to: "/orders/new", label: "Tạo đơn", icon: "receipt" },
      { to: "/admin/menu", label: "Sản phẩm", icon: "cup" },
      { to: "/admin/revenue", label: "Doanh thu", icon: "revenue" },
      { to: "/admin/tables", label: "Bàn và mã QR", icon: "qr" },
    ],
  },
  {
    title: "Nội dung",
    links: [
      { to: "/admin/posts", label: "Bài viết", icon: "posts", badge: "reviews" },
      { to: "/admin/trends", label: "Bài được ưa chuộng", icon: "like" },
      { to: "/admin/feedback", label: "Góp ý của khách", icon: "feedback", badge: "feedback" },
      { to: "/chat", label: "Cộng đồng", icon: "chat" },
    ],
  },
  {
    title: "Nhân sự",
    links: [
      { to: "/shifts#cham-cong", label: "Chấm công", icon: "clock" },
      { to: "/shifts", label: "Lịch ca", icon: "calendar", end: true },
      { to: "/shifts#bang-cong", label: "Bảng công và lương", icon: "payroll" },
      { to: "/admin/staff", label: "Thêm nhân viên", icon: "staff" },
      { to: "/admin/accounts", label: "Tài khoản", icon: "user" },
    ],
  },
  {
    title: "Website",
    links: [
      { to: "/admin/analytics", label: "Lượt truy cập", icon: "analytics" },
      { to: "/admin/metrics", label: "Số liệu theo tuần", icon: "metrics" },
      { to: "/admin/seo", label: "Tình trạng SEO", icon: "search" },
      { to: "/admin/ops", label: "Lịch trình, kết nối", icon: "clock" },
      { to: "/admin/health", label: "Sức khoẻ website", icon: "health" },
      { to: "/admin/object", label: "Tham số & database", icon: "sliders" },
    ],
  },
];

export const STAFF_NAV = [
  {
    links: [
      { to: "/orders", label: "Đơn hàng", icon: "orders", badge: "orders", end: true, also: [/^\/orders\/\d+\/edit$/] },
      { to: "/orders/new", label: "Tạo đơn", icon: "receipt" },
      { to: "/shifts#cham-cong", label: "Chấm công", icon: "clock" },
      { to: "/shifts", label: "Đăng ký ca", icon: "calendar", end: true },
      { to: "/shifts#bang-cong", label: "Bảng công", icon: "payroll" },
      { to: "/chat", label: "Cộng đồng", icon: "chat" },
    ],
  },
];

// Thanh dưới trên điện thoại: bốn trang hay dùng nhất, "Tạo đơn" nằm giữa.
export const MAIN_TAB = "/orders/new";
export const ADMIN_TABS = ["/admin", "/admin/orders", MAIN_TAB, "/admin/menu"];
export const STAFF_TABS = ["/orders", "/shifts", MAIN_TAB, "/shifts#cham-cong"];

export const QUICK_ACTIONS = [
  { to: "/admin/menu?them=1", label: "Thêm món mới", icon: "plus" },
  { to: "/admin/posts/new", label: "Viết bài mới", icon: "posts" },
  { to: "/", label: "Xem website như khách", icon: "external" },
];

export function isCurrent({ to, end, also = [] }, pathname, hash) {
  const [path, anchor] = to.split("#");
  if (anchor) return pathname === path && hash === `#${anchor}`;
  if (also.some((pattern) => pattern.test(pathname))) return true;
  if (end) return pathname === path && (!hash || hash.startsWith("#don-"));
  return pathname === path || pathname.startsWith(`${path}/`);
}
