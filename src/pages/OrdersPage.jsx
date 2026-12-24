import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import OrderManagementSection from "./admin/OrderManagementSection.jsx";

export default function OrdersPage() {
  const { user, loading } = useAuth();

  if (loading) return <p className="resource-message">Đang xác minh phiên đăng nhập…</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: "/orders" }} />;
  if (!["staff", "admin"].includes(user.role)) return <Navigate to="/menu" replace />;
  return <OrderManagementSection />;
}
