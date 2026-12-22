import { Suspense } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";

export default function AdminPage() {
  const { user, loading } = useAuth();
  const isOverview = useLocation().pathname === "/admin";

  if (loading) {
    return <section className="admin-page container"><p>Đang xác minh phiên đăng nhập…</p></section>;
  }
  if (!user) return <Navigate to="/login" replace state={{ from: "/admin" }} />;
  if (user.role !== "admin") {
    return <Navigate to={user.role === "staff" ? "/shifts" : "/chat"} replace />;
  }

  return (
    <section className="admin-page" id="khu-vuc-quan-tri" data-section-label="Không gian quản trị">
      <div className="container">
        {/* Các trang con có tiêu đề riêng, không lặp lại lời chào lớn. */}
        {isOverview ? (
          <header className="admin-shell-heading">
            <div>
              <span className="eyebrow">Không gian làm việc</span>
              <h1>Quản trị Cafe 448</h1>
              <p>Xin chào, {user.name}. Chọn một mục để quản lý riêng.</p>
            </div>
            <Link className="button button-outline" to="/">Xem website</Link>
          </header>
        ) : (
          <h1 className="visually-hidden">Quản trị Cafe 448</h1>
        )}
        <Suspense fallback={<p className="resource-message">Đang tải dữ liệu…</p>}>
          <Outlet />
        </Suspense>
      </div>
    </section>
  );
}
