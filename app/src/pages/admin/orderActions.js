import { useState } from "react";
import { fetchApi } from "../../api.js";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import { tableTitle } from "../../tableLabel.js";

export const ORDER_STATUS_LABELS = {
  awaiting_payment: "Chờ thanh toán",
  pending: "Đơn mới",
  preparing: "Đang làm",
  ready: "Xong, chờ giao",
  completed: "Đã giao",
  cancelled: "Đã huỷ",
};

export const NEXT_STEPS = {
  awaiting_payment: { status: "pending", label: "Xác nhận thanh toán", short: "Xác nhận" },
  pending: { status: "preparing", label: "Bắt đầu làm", short: "Bắt đầu làm" },
  preparing: { status: "ready", label: "Xong món, báo khách", short: "Xong món" },
  ready: { status: "completed", label: "Đã giao và thu tiền", short: "Đã giao" },
};

export const PAYMENT_LABELS = { cash: "Đã thu tiền mặt", transfer: "Đã chuyển khoản" };

/**
 * Bước tiếp theo của đơn. Khách đặt trên web cần được báo món đã xong; đơn tạo tại quầy thì khách
 * đứng ngay đó nên làm xong là giao. Đơn đã thu tiền lúc tạo thì chỉ còn việc giao món.
 */
export function getNextStep(order) {
  const isAtCounter = order.channel === "counter" && order.status === "preparing";
  const step = NEXT_STEPS[isAtCounter ? "ready" : order.status];
  return step?.status === "completed" && order.payment ? { ...step, label: "Đã giao" } : step;
}

/** "Bàn 4", "Tại quán" hoặc "Mang đi" */
export const getOrderPlace = ({ fulfillment, tableNumber }) =>
  fulfillment !== "dine_in" ? "Mang đi" : tableNumber ? tableTitle(tableNumber) : "Tại quán";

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
    advance: (order) => setStatus(order, getNextStep(order).status),
    cancel: (order) => window.confirm(`Huỷ đơn #${order.id} của ${order.customerName}?${order.payment ? " Đơn này đã thu tiền, bạn nhớ trả lại cho khách." : ""}`) && setStatus(order, "cancelled"),
  };
}
