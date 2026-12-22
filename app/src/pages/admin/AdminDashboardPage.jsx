import { Link } from "react-router-dom";
import { useApiResource } from "../../api.js";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import { formatDate } from "../../format.js";

const SHORTCUTS = [
  {
    to: "/admin/menu",
    title: "Menu",
    description: "Thêm món mới, cập nhật thông tin và ảnh sản phẩm.",
  },
  {
    to: "/admin/orders",
    title: "Đơn hàng",
    description: "Xác nhận thanh toán và cập nhật tiến độ phục vụ.",
  },
  {
    to: "/admin/posts",
    title: "Bài viết",
    description: "Viết bài cho blog, chèn ảnh và video, hẹn ngày đăng.",
  },
  {
    to: "/admin/reviews",
    title: "Duyệt bài",
    description: "Đọc, góp ý và duyệt bài của đội nội dung.",
  },
  {
    to: "/admin/feedback",
    title: "Góp ý của khách",
    description: "Lời nhắn và ảnh khách gửi từ trang Góp ý.",
  },
  {
    to: "/admin/revenue",
    title: "Doanh thu",
    description: "Theo dõi các giao dịch đã hoàn tất.",
  },
  {
    to: "/admin/health",
    title: "Sức khỏe website",
    description: "Kiểm tra tình trạng API và kết nối cơ sở dữ liệu.",
  },
  {
    to: "/admin/seo",
    title: "Tình trạng SEO",
    description: "Theo dõi domain, sitemap, robots.txt và metadata.",
  },
  {
    to: "/admin/analytics",
    title: "Lượt truy cập",
    description: "Xem lượt xem website theo ngày và trang phổ biến.",
  },
  {
    to: "/admin/metrics",
    title: "Số liệu theo tuần",
    description: "Ghi lại kết quả Facebook, TikTok, YouTube mỗi tuần.",
  },
  {
    to: "/admin/ops",
    title: "Lịch trình và kết nối",
    description: "Kế hoạch, các đội tự động và dịch vụ đang nối.",
  },
  {
    to: "/shifts",
    title: "Quản lý lịch ca",
    description: "Duyệt ca, theo dõi ngày công và lịch sử đăng ký.",
  },
  {
    to: "/admin/staff",
    title: "Tạo tài khoản nhân viên",
    description: "Cấp tài khoản đăng nhập cho nhân sự mới.",
  },
  {
    to: "/admin/accounts",
    title: "Tài khoản",
    description: "Xem danh sách tài khoản và vai trò hiện tại.",
  },
];

export default function AdminDashboardPage() {
  const { data: content, loading, error } = useApiResource("/admin/cms/overview");
  const { waitingCount } = useStaffOrders();
  const nextReview = content.pending?.[0];

  const tasks = [
    { to: "/admin/orders", label: "Đơn mới", value: waitingCount, note: waitingCount ? "đang chờ xác nhận" : "không có đơn chờ" },
    {
      to: "/admin/reviews",
      label: "Bài chờ duyệt",
      value: content.pending?.length,
      note: nextReview ? `hạn gần nhất ${formatDate(nextReview.deadline)}` : "không có bài chờ",
    },
    { to: "/admin/feedback", label: "Góp ý chưa đọc", value: content.unreadFeedback, note: "khách gửi từ website" },
    { to: "/admin/posts", label: "Bài trên blog", value: content.published, note: `${content.upcoming?.length ?? 0} bài sắp đăng, ${content.drafts ?? 0} bài nháp` },
  ];

  return (
    <div className="admin-dashboard">
      <section
        className="admin-dashboard-summary"
        id="tong-quan-quan-tri"
        data-section-label="Tổng quan quản trị"
        aria-label="Việc cần làm"
      >
        <div className="admin-dashboard-summary-copy">
          <span className="eyebrow">Bảng điều khiển</span>
          <h2>Công việc hôm nay</h2>
          <p>Đi thẳng đến từng khu vực để xử lý công việc, không cần cuộn qua một trang quản lý dài.</p>
        </div>
        <div className="admin-stats">
          {tasks.map(({ to, label, value, note }) => (
            <Link key={to} to={to}>
              <span>{label}</span>
              <strong>{loading || value === undefined ? "–" : value}</strong>
              <small>{note}</small>
            </Link>
          ))}
        </div>
        {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      </section>

      <div className="admin-dashboard-section-heading">
        <div>
          <span className="eyebrow">Truy cập nhanh</span>
          <h2>Chức năng quản lý</h2>
        </div>
        <Link to="/shifts">Mở quản lý lịch ca <span aria-hidden="true">↗</span></Link>
      </div>
      <nav className="admin-shortcuts" aria-label="Chức năng quản lý">
        {SHORTCUTS.map(({ to, title, description }, index) => (
          <Link className="admin-shortcut" key={to} to={to}>
            <span className="admin-shortcut-number">{String(index + 1).padStart(2, "0")}</span>
            <span className="admin-shortcut-copy">
              <strong>{title}</strong>
              <span>{description}</span>
            </span>
            <span className="admin-shortcut-arrow" aria-hidden="true">↗</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
