import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import CustomerCart from "../../components/CustomerCart.jsx";
import Icon from "../../components/Icon.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useOrder } from "../../context/OrderContext.jsx";
import { useSite } from "../../context/SiteContext.jsx";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import { useMenu } from "../../useMenu.js";
import { isWorker } from "../../workPages.js";
import Ticket, { TicketDone } from "../counter/Ticket.jsx";
import { useCounterOrder } from "../counter/useCounterOrder.js";
import { useTicket } from "../counter/useTicket.js";
import StationLayout from "./StationLayout.jsx";
import { STATION_WIDTH } from "./stationWidth.js";

/** /dat-mon: khách tự gọi món; nhân viên đã đăng nhập thì thu tiền và in hoá đơn ngay tại đây. */
export default function OrderStation() {
  const { user, loading } = useAuth();
  // Màn hình này cần chỗ cho ba cột. Điện thoại dùng trang menu, vốn đã làm cho màn hình nhỏ.
  const [isWide] = useState(() => window.matchMedia(STATION_WIDTH).matches);
  if (loading) return <p className="resource-message container">Đang mở màn hình gọi món…</p>;
  if (!isWide) return <Navigate to={isWorker(user) ? "/orders/new" : "/menu"} replace />;
  return isWorker(user) ? <StaffStation user={user} /> : <GuestStation />;
}

function EmptyTicket() {
  return (
    <div className="ticket-empty">
      <Icon name="receipt" />
      <p><strong>Chưa có món nào</strong>Bấm vào món để thêm vào đơn. Bấm nhiều lần để tăng số ly.</p>
    </div>
  );
}

function GuestStation() {
  const { menu, loading, error } = useMenu();
  const { addToOrder, cart, cartCount } = useOrder();
  const { isKnown, isOpenNow } = useSite();
  const { result } = cart;

  return (
    <StationLayout
      menu={menu}
      loading={loading}
      error={error}
      quantityOf={(id) => cart.items.find((item) => item.id === id)?.quantity ?? 0}
      onAdd={(item) => addToOrder(item)}
      onQuantity={(item, quantity) => cart.updateQuantity(item.id, quantity)}
      status={(
        <>
          {isKnown && <span className={`open-now${isOpenNow ? " is-open" : ""}`}>{isOpenNow ? "Đang mở cửa" : "Đang nghỉ"}</span>}
          <Link className="icon-button" to="/login" state={{ from: "/dat-mon" }} aria-label="Nhân viên đăng nhập" title="Nhân viên đăng nhập"><Icon name="user" /></Link>
        </>
      )}
      title={result ? `Đơn #${result.id}` : "Đơn của bạn"}
      action={!result && cartCount > 0 && <button className="order-cancel" type="button" onClick={cart.clear}>Xoá hết</button>}
    >
      {cartCount > 0 || result ? <CustomerCart anotherLabel="Gọi thêm món" /> : <EmptyTicket />}
    </StationLayout>
  );
}

function StaffStation({ user }) {
  const { menu, loading, error: menuError, reload: reloadMenu } = useMenu();
  const { waitingCount } = useStaffOrders();
  const ticket = useTicket(menu);
  const { done, error, setError, isSaving, create, next, deliver, cancel } = useCounterOrder(ticket, { reloadMenu });

  function add(item) {
    setError("");
    if (done) next();
    ticket.add(item.id);
  }

  return (
    <StationLayout
      menu={menu}
      loading={loading}
      error={menuError}
      quantityOf={(id) => (done ? 0 : ticket.quantityOf(id))}
      onAdd={add}
      onQuantity={(item, quantity) => ticket.setQuantity(item.id, quantity)}
      status={(
        <>
          <span className="station-staff">{user.name}</span>
          <Link className="button button-outline button-small" to={user.role === "admin" ? "/admin/orders" : "/orders"}>
            Bảng đơn{waitingCount > 0 && <b aria-label={`${waitingCount} đơn mới`}>{waitingCount}</b>}
          </Link>
        </>
      )}
      title={done ? "Đã tạo đơn" : "Đơn mới"}
      action={!done && ticket.count > 0 && <button className="order-cancel" type="button" onClick={ticket.clear}>Xoá hết</button>}
    >
      {done
        ? <TicketDone order={done} onNext={next} onDeliver={deliver} onCancel={cancel} isSaving={isSaving} error={error} />
        : <Ticket ticket={ticket} error={error} isSaving={isSaving} onCreate={create} />}
    </StationLayout>
  );
}
