import "../../styles/profile.css";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useApiResource } from "../../api.js";
import Icon from "../../components/common/Icon.jsx";
import ReceiptButton from "../../components/order/ReceiptButton.jsx";
import { DrinkPhoto } from "../../components/common/StockPhoto.jsx";
import { TOPPING_NAME } from "../../data/cafe.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useOrder } from "../../context/OrderContext.jsx";
import { formatDate, formatDateTime, formatPrice } from "../../utils/format.js";
import { loadStationPopup, useOpenStation } from "../../hooks/stationPopup.js";
import { tableLabel } from "../../utils/tableLabel.js";
import { useMenu } from "../../hooks/useMenu.js";

const ROLES = { admin: "Quản trị viên", staff: "Nhân viên", customer: "Khách hàng" };
const WORK = {
  admin: [["/admin", "home", "Trang quản trị"], ["/admin/orders", "orders", "Đơn hàng"], ["/admin/menu", "cup", "Menu"], ["/shifts", "calendar", "Ca làm"]],
  staff: [["/orders", "orders", "Đơn hàng"], ["/shifts", "calendar", "Ca làm"], ["/chat", "chat", "Cộng đồng"]],
};
const STATUS = { awaiting_payment: "Chờ thanh toán", pending: "Đã gửi", preparing: "Đang làm", ready: "Món đã xong", completed: "Đã nhận", cancelled: "Đã huỷ" };

/** Tên hiển thị, bấm bút để đổi. */
function NameField({ user, onRename }) {
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  if (draft === null) {
    return (
      <h1>{user.name} <button className="icon-button profile-edit" type="button" aria-label="Đổi tên hiển thị" onClick={() => { setDraft(user.name); setError(""); }}><Icon name="posts" /></button></h1>
    );
  }
  async function submit(event) {
    event.preventDefault();
    setIsSaving(true);
    try {
      await onRename(draft.trim());
      setDraft(null);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }
  return (
    <form className="profile-name" onSubmit={submit}>
      <label className="visually-hidden" htmlFor="profile-name">Tên hiển thị</label>
      <input id="profile-name" value={draft} onChange={(event) => setDraft(event.target.value)} minLength={2} maxLength={60} autoComplete="name" autoFocus required />
      <button className="button button-small" type="submit" disabled={isSaving}>{isSaving ? "Đang lưu…" : "Lưu"}</button>
      <button className="button button-outline button-small" type="button" onClick={() => setDraft(null)}>Thôi</button>
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
    </form>
  );
}

/** /ho-so: hồ sơ riêng của người đang đăng nhập. Chỉ chính người đó xem được. */
export default function ProfilePage() {
  const { user, loading, rename } = useAuth();
  const wasIn = useRef(false);
  if (user) wasIn.current = true;
  if (loading) return <p className="resource-message container">Đang mở hồ sơ…</p>;
  if (!user && wasIn.current) return <Navigate to="/" replace />; // vừa đăng xuất ngay tại đây
  if (!user) return <Navigate to="/login" state={{ from: "/ho-so" }} replace />;
  return <Profile key={user.id} user={user} onRename={rename} />;
}

function Profile({ user, onRename }) {
  const { data, loading, error } = useApiResource("/profile");
  const { menu, loading: menuLoading } = useMenu();
  const { addToOrder } = useOrder();
  const openStation = useOpenStation(useLocation());
  const [notice, setNotice] = useState("");
  const orders = data.orders ?? [];
  const work = WORK[user.role];
  const onSale = (name) => menu.find((item) => item.name === name && item.status !== "soldout");
  const favourites = (data.favourites ?? []).map((favourite) => ({ ...favourite, item: onSale(favourite.name) })).filter(({ item }) => item);
  useEffect(() => { loadStationPopup(); }, []);

  function orderAgain(order) {
    const dishes = order.items.filter(({ name }) => name !== TOPPING_NAME);
    const toppings = order.items.find(({ name }) => name === TOPPING_NAME)?.quantity ?? 0;
    const ready = dishes.map(({ name, quantity }) => ({ item: onSale(name), quantity })).filter(({ item }) => item);
    const gone = dishes.filter(({ name }) => !onSale(name)).map(({ name }) => name);
    ready.forEach(({ item, quantity }, index) => addToOrder(item, true, quantity, index === 0 ? toppings : 0));
    setNotice(gone.length ? `${gone.join(", ")} hiện không gọi được nên chưa thêm vào giỏ.` : "");
  }

  return (
    <section className="profile container" data-section-label="Hồ sơ" aria-labelledby="profile-heading">
      <header className="profile-head">
        <span className="profile-letter" aria-hidden="true">{user.name.trim().slice(0, 1).toUpperCase()}</span>
        <div id="profile-heading">
          <NameField user={user} onRename={onRename} />
          <p><b className={`profile-role is-${user.role}`}>{ROLES[user.role]}</b> {user.email}</p>
          {data.since && <p>Có tài khoản từ {formatDate(data.since)} · {data.orderCount ? `${data.orderCount} đơn đã đặt` : "chưa đặt đơn nào"}</p>}
        </div>
        <Link className="button" to="/menu" data-plain="" onClick={openStation}>Đặt món</Link>
      </header>

      {work && (
        <nav className="profile-work" aria-label="Khu làm việc">
          {work.map(([to, icon, label]) => <Link key={to} to={to}><Icon name={icon} /> {label}</Link>)}
        </nav>
      )}
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      {loading && <p className="resource-message">Đang tải đơn của bạn…</p>}

      {favourites.length > 0 && (
        <section aria-labelledby="profile-usual">
          <h2 id="profile-usual">Món bạn hay gọi</h2>
          <ul className="profile-usual">
            {favourites.map(({ item, quantity }) => (
              <li key={item.id}>
                <DrinkPhoto item={item} alt="" sizes="96px" />
                <div><strong>{item.name}</strong><span>{formatPrice(item.price)} · đã gọi {quantity}</span></div>
                <button className="icon-button" type="button" aria-label={`Thêm ${item.name} vào giỏ`} onClick={() => addToOrder(item)}><Icon name="plus" /></button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!loading && !error && (
        <section aria-labelledby="profile-orders">
          <h2 id="profile-orders">Đơn gần đây</h2>
          {notice && <p className="form-message" role="status">{notice}</p>}
          {orders.length === 0 ? (
            <p className="profile-none">Đơn bạn đặt khi đã đăng nhập sẽ hiện ở đây, lần sau bấm một cái là gọi lại được.</p>
          ) : (
            <ul className="profile-orders">
              {orders.map((order) => (
                <li key={order.id}>
                  <div>
                    <strong>Đơn #{order.id}</strong>
                    <b className={`profile-status is-${order.status}`}>{STATUS[order.status]}</b>
                    <span>{formatDateTime(order.createdAt)} · {order.fulfillment === "dine_in" && order.tableNumber ? tableLabel(order.tableNumber) : order.fulfillment === "dine_in" ? "Dùng tại quán" : "Mang đi"}</span>
                    <p>{order.items.map(({ name, quantity }) => `${quantity} ${name}`).join(", ")}</p>
                  </div>
                  <strong className="profile-total">{formatPrice(order.total)}</strong>
                  <div className="profile-actions">
                    <button className="button button-small" type="button" disabled={menuLoading} onClick={() => orderAgain(order)}>Gọi lại</button>
                    {order.clientKey && order.status !== "cancelled" && <ReceiptButton clientKey={order.clientKey} className="text-link">Hoá đơn</ReceiptButton>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  );
}
