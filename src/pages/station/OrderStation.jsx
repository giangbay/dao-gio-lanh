import { Link } from "react-router-dom";
import CustomerCart from "../../components/order/CustomerCart.jsx";
import EmptyTicket from "../../components/order/EmptyTicket.jsx";
import Icon from "../../components/common/Icon.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useOrder } from "../../context/OrderContext.jsx";
import { useSite } from "../../context/SiteContext.jsx";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import { useMenu } from "../../hooks/useMenu.js";
import { isWorker } from "../../data/workPages.js";
import Ticket, { TicketDone } from "../counter/Ticket.jsx";
import { useCounterOrder } from "../counter/useCounterOrder.js";
import { useTicket } from "../counter/useTicket.js";
import StationLayout from "./StationLayout.jsx";

/** /dat-mon: khách tự gọi món; nhân viên đã đăng nhập thì thu tiền và in hoá đơn ngay tại đây. */
export default function OrderStation() {
  const { user, loading } = useAuth();
  if (loading) return <p className="resource-message container">Đang mở màn hình gọi món…</p>;
  return isWorker(user) ? <StaffStation user={user} /> : <GuestStation />;
}

/** isEmbedded: nằm trong khung điện thoại ở trang Cách đặt món, không phải cả trang hay cửa sổ. */
export function GuestStation({ isEmbedded = false }) {
  const { user } = useAuth();
  const { menu, loading, error } = useMenu();
  const { addToOrder, cart, cartCount } = useOrder();
  const { isKnown, isOpenNow } = useSite();
  const { result } = cart;

  return (
    <StationLayout
      isEmbedded={isEmbedded}
      menu={menu}
      loading={loading}
      error={error}
      quantityOf={(id) => cart.items.find((item) => item.id === id)?.quantity ?? 0}
      onAdd={(item) => addToOrder(item)}
      onQuantity={(item, quantity) => cart.updateQuantity(item.id, quantity)}
      heading="Hôm nay uống gì?"
      count={cartCount}
      total={cart.total}
      isDone={Boolean(result)}
      status={(
        <>
          {isKnown && <span className={`open-now${isOpenNow ? " is-open" : ""}`}>{isOpenNow ? "Đang mở cửa" : "Đang nghỉ"}</span>}
          {!isEmbedded && (user
            ? <Link className="account-toggle station-me" to="/ho-so" aria-label={`Hồ sơ của ${user.name}`} title={`Hồ sơ của ${user.name}`}>{user.name.trim().slice(0, 1).toUpperCase()}</Link>
            : <Link className="icon-button" to="/login" state={{ from: "/dat-mon" }} aria-label="Đăng nhập" title="Đăng nhập"><Icon name="user" /></Link>)}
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
  const { done, error, setError, isSaving, create, pay, next, deliver, cancel } = useCounterOrder(ticket, { reloadMenu });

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
      heading="Chọn món"
      count={done ? 0 : ticket.count}
      total={ticket.total}
      isDone={Boolean(done)}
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
        ? <TicketDone order={done} onPay={pay} onNext={next} onDeliver={deliver} onCancel={cancel} isSaving={isSaving} error={error} />
        : <Ticket ticket={ticket} error={error} isSaving={isSaving} onCreate={create} />}
    </StationLayout>
  );
}
