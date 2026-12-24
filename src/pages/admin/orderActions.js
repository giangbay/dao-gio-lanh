import { useState } from "react";
import { fetchApi } from "../../api.js";
import { formatPrice } from "../../utils/format.js";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import { tableTitle } from "../../utils/tableLabel.js";

export const ORDER_STATUS_LABELS = {
  awaiting_payment: "Chờ thanh toán",
  pending: "Đơn mới",
  preparing: "Đang làm",
  ready: "Xong, chờ giao",
  served: "Đã giao, chờ thu tiền",
  completed: "Đã xong",
  cancelled: "Đã huỷ",
};

export const METHOD_LABELS = { cash: "Tiền mặt", transfer: "Chuyển khoản" };

/** Còn phải thu bao nhiêu; số âm là phải trả lại khách (đơn bớt món sau khi đã thu). */
export const amountDue = (order) => order.total - (order.paidAmount ?? 0);

/** Tình trạng tiền của đơn, nói bằng chữ, kèm mức để tô màu. */
export function moneyState(order) {
  const due = amountDue(order);
  if (order.status === "cancelled") return { tone: "off", text: order.receipt?.amount < 0 ? `Đã trả lại ${formatPrice(-order.receipt.amount)}` : "Không thu tiền" };
  if (due === 0) return { tone: "paid", text: `Đã nhận ${formatPrice(order.paidAmount)}` };
  if (order.paidAmount > 0) return due > 0 ? { tone: "due", text: `Thu thêm ${formatPrice(due)}` } : { tone: "back", text: `Trả lại ${formatPrice(-due)}` };
  if (order.payment === "transfer") return { tone: "wait", text: `Chờ ${formatPrice(due)} vào tài khoản` };
  return { tone: "due", text: `Chưa thu ${formatPrice(due)}` };
}

export const isOpenOrder = ({ status }) => ["awaiting_payment", "pending", "preparing", "ready", "served"].includes(status);

/**
 * Bước tiếp theo của đơn. Khách đặt trên web cần được báo món đã xong; đơn tạo tại quầy thì khách đứng ngay đó
 * nên làm xong là giao. Giao rồi mà chưa thu đủ thì đơn chuyển sang "chờ thu tiền", thu đủ mới đóng.
 */
export function getNextStep(order) {
  const isPaid = amountDue(order) === 0;
  const deliver = isPaid ? { status: "completed", label: "Đã giao, đóng đơn", short: "Đã giao" } : { status: "served", label: "Đã giao món", short: "Đã giao" };
  return {
    awaiting_payment: { status: "pending", label: "Xác nhận thanh toán", short: "Xác nhận" },
    pending: { status: "preparing", label: "Bắt đầu làm", short: "Bắt đầu làm" },
    preparing: order.channel === "counter" ? deliver : { status: "ready", label: "Xong món, báo khách", short: "Xong món" },
    ready: deliver,
  }[order.status];
}

/** "Bàn 4", "Tại quán" hoặc "Mang đi" */
export const getOrderPlace = ({ fulfillment, tableNumber }) =>
  fulfillment !== "dine_in" ? "Mang đi" : tableNumber ? tableTitle(tableNumber) : "Tại quán";

/** Đổi trạng thái đơn, dùng chung cho trang tổng quan và bảng đơn. */
export function useOrderActions() {
  const { reload } = useStaffOrders();
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState("");

  async function run(order, path, options) {
    setError("");
    setUpdatingId(order.id);
    try {
      return await fetchApi(`/orders/${order.id}/${path}`, options);
    } catch (requestError) {
      setError(requestError.message);
      return null;
    } finally {
      await reload();
      setUpdatingId(null);
    }
  }
  const setStatus = (order, status) => run(order, "status", { method: "PATCH", body: JSON.stringify({ status }) });

  return {
    updatingId,
    error,
    setError,
    advance: (order) => setStatus(order, getNextStep(order).status),
    /** received: đã cầm tiền hay thấy tiền vào tài khoản; bỏ trống là khách sẽ chuyển khoản, đang chờ. */
    pay: (order, method, received) => run(order, "payment", { method: "POST", body: JSON.stringify({ method, received }) }),
    undoPay: (order) => window.confirm(`Rút lại xác nhận đã nhận ${formatPrice(order.paidAmount)} của đơn #${order.id}?`) && run(order, "payment", { method: "DELETE" }),
    cancel: (order) => window.confirm(`Huỷ đơn #${order.id} của ${order.customerName}?${order.paidAmount > 0 ? ` Đơn đã thu ${formatPrice(order.paidAmount)}, bạn trả lại cho khách nhé.` : ""}`) && setStatus(order, "cancelled"),
  };
}
