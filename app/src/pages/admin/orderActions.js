import { useState } from "react";
import { fetchApi } from "../../api.js";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";

export const ORDER_STATUS_LABELS = {
  awaiting_payment: "Chờ thanh toán",
  pending: "Đơn mới",
  preparing: "Đang làm",
  completed: "Đã giao",
  cancelled: "Đã huỷ",
};

export const NEXT_STEPS = {
  awaiting_payment: { status: "pending", label: "Xác nhận thanh toán", short: "Xác nhận" },
  pending: { status: "preparing", label: "Bắt đầu làm", short: "Bắt đầu làm" },
  preparing: { status: "completed", label: "Đã giao và thu tiền", short: "Đã giao" },
};

/** Đổi trạng thái đơn, dùng chung cho trang tổng quan và bảng đơn. */
export function useOrderActions() {
  const { reload } = useStaffOrders();
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState("");

  async function setStatus(order, status) {
    setError("");
    setUpdatingId(order.id);
    try {
      await fetchApi(`/orders/${order.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      await reload();
      setUpdatingId(null);
    }
  }

  return {
    updatingId,
    error,
    setError,
    advance: (order) => setStatus(order, NEXT_STEPS[order.status].status),
    cancel: (order) => window.confirm(`Huỷ đơn #${order.id} của ${order.customerName}?`) && setStatus(order, "cancelled"),
  };
}
