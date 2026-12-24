import { Suspense } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";

export default function AdminPage() {
  const { user, loading } = useAuth();

  if (loading) return <p className="resource-message">Đang mở trang quản trị…</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: "/admin" }} />;
  if (user.role !== "admin") return <Navigate to={user.role === "staff" ? "/orders" : "/chat"} replace />;

  return (
    <Suspense fallback={<p className="resource-message">Đang tải dữ liệu…</p>}>
      <Outlet />
    </Suspense>
  );
}
