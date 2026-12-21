import { useState } from "react";
import { fetchApi } from "../../api.js";
import { useSite } from "../../context/SiteContext.jsx";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import { formatDateTime, formatPrice } from "../../format.js";

const ORDER_STATUS_LABELS = {
  awaiting_payment: "Chờ thanh toán",
  pending: "Đơn mới",
  preparing: "Đang làm",
  completed: "Đã xong",
  cancelled: "Đã huỷ",
};
const NEXT_STEPS = {
  awaiting_payment: { status: "pending", label: "Xác nhận thanh toán" },
  pending: { status: "preparing", label: "Bắt đầu làm" },
  preparing: { status: "completed", label: "Đã giao và thu tiền" },
};

export default function OrderManagementSection({ id = "orders" }) {
  const { orders, loading, error: loadError, connected, reload, soundOn, toggleSound } = useStaffOrders();
  const { orderingEnabled, orderingOpen, orderingMessage, refreshSite } = useSite();
  const [error, setError] = useState("");
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [isSwitching, setIsSwitching] = useState(false);

  async function updateOrderStatus(order, status) {
    if (status === "cancelled" && !window.confirm(`Huỷ đơn #${order.id} của ${order.customerName}?`)) return;
    setError("");
    setUpdatingOrderId(order.id);
    try {
      await fetchApi(`/orders/${order.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      await reload();
      setUpdatingOrderId(null);
    }
  }

  async function switchOrdering() {
    setError("");
    setIsSwitching(true);
    try {
      await fetchApi("/admin/ordering", {
        method: "PUT",
        body: JSON.stringify({ enabled: !orderingEnabled }),
      });
      await refreshSite();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSwitching(false);
    }
  }

  return (
    <section className="order-management" id={id}>
      <div className="order-management-heading">
        <div>
          <h2>Đơn hàng</h2>
          <p>
            {orderingOpen
              ? "Web đang nhận đơn. Đơn mới tự hiện ở đây."
              : orderingEnabled
                ? "Quán ngoài giờ mở cửa nên web chưa nhận đơn."
                : `Khách đang thấy: “${orderingMessage}”`}
          </p>
        </div>
        <div className="order-management-actions">
          <button className="button button-outline" type="button" aria-pressed={soundOn} onClick={toggleSound}>
            {soundOn ? "Tắt chuông" : "Bật chuông"}
          </button>
          <button className="button button-outline" type="button" onClick={switchOrdering} disabled={isSwitching}>
            {orderingEnabled ? "Tạm ngừng nhận đơn" : "Nhận đơn trở lại"}
          </button>
        </div>
      </div>

      {!connected && (
        <p className="form-message form-message-error" role="alert">
          Mất kết nối, đơn mới có thể chưa hiện. Trang đang tự nối lại.
        </p>
      )}
      {(error || loadError) && (
        <p className="form-message form-message-error" role="alert">
          {error || loadError}
        </p>
      )}
      {loading && <p className="resource-message">Đang tải đơn hàng…</p>}
      {!loading && !loadError && orders.length === 0 && (
        <p className="resource-message">Chưa có đơn hàng nào.</p>
      )}
      {!loading && orders.length > 0 && (
        <div className="order-management-list">
          {orders.map((order) => {
            const next = NEXT_STEPS[order.status];
            const isUpdating = updatingOrderId === order.id;
            return (
              <article className="staff-order-card" key={order.id}>
                <div className="staff-order-heading">
                  <div>
                    <strong>Đơn #{order.id}</strong>
                    <span className={`staff-order-status is-${order.status}`}>
                      {ORDER_STATUS_LABELS[order.status]}
                    </span>
                  </div>
                  <time dateTime={order.createdAt}>{formatDateTime(order.createdAt)}</time>
                </div>
                <div className="staff-order-customer">
                  <strong>{order.customerName}</strong>
                  {order.customerPhone ? (
                    <a href={`tel:${order.customerPhone.replace(/[^\d+]/g, "")}`}>
                      {order.customerPhone}
                    </a>
                  ) : (
                    <span>Chưa có số điện thoại</span>
                  )}
                  <span>
                    {order.fulfillment === "dine_in" ? `Tại quán, bàn ${order.tableNumber}` : "Mang đi"}
                  </span>
                </div>
                <ul className="staff-order-items">
                  {order.items.map((item, index) => (
                    <li key={`${item.name}-${index}`}>
                      <span>{item.name} × {item.quantity}</span>
                      <span>{formatPrice(item.unitPrice * item.quantity)}</span>
                    </li>
                  ))}
                </ul>
                {order.note && (
                  <p className="staff-order-note"><strong>Ghi chú:</strong> {order.note}</p>
                )}
                <div className="staff-order-footer">
                  <strong>Tổng {formatPrice(order.total)}</strong>
                  {next && (
                    <div className="staff-order-buttons">
                      <button
                        className="staff-order-cancel"
                        type="button"
                        onClick={() => updateOrderStatus(order, "cancelled")}
                        disabled={isUpdating}
                      >
                        Huỷ đơn
                      </button>
                      <button
                        className="button"
                        type="button"
                        onClick={() => updateOrderStatus(order, next.status)}
                        disabled={isUpdating}
                      >
                        {isUpdating ? "Đang cập nhật…" : next.label}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
