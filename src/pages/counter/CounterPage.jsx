import "../../styles/counter.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { fetchApi } from "../../api.js";
import Drawer from "../../components/layout/Drawer.jsx";
import Icon from "../../components/common/Icon.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import { formatPrice } from "../../utils/format.js";
import { MENU_CATEGORIES } from "../../menuCategories.js";
import { matcher } from "../../utils/plainText.js";
import { useMenu } from "../../hooks/useMenu.js";
import ItemSheet from "../station/ItemSheet.jsx";
import PickCard from "./PickCard.jsx";
import Ticket, { EditDone, TicketDone } from "./Ticket.jsx";
import { useCounterOrder } from "./useCounterOrder.js";
import { useTicket } from "./useTicket.js";

const WIDE = "(min-width: 1241px)";

function useIsWide() {
  const [isWide, setIsWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const media = window.matchMedia(WIDE);
    const update = () => setIsWide(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return isWide;
}

const canEdit = (order) => ["awaiting_payment", "pending", "preparing", "ready", "served"].includes(order.status);

/** /orders/new tạo đơn mới, /orders/12/edit sửa đơn đã tạo. */
export default function CounterPage() {
  const { user, loading } = useAuth();
  const { id } = useParams();
  if (loading) return <p className="resource-message">Đang xác minh phiên đăng nhập…</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: id ? "/orders" : "/orders/new" }} />;
  if (!["staff", "admin"].includes(user.role)) return <Navigate to="/menu" replace />;
  return id ? <EditOrder id={Number(id)} board={user.role === "admin" ? "/admin/orders" : "/orders"} /> : <Counter />;
}

function EditOrder({ id, board }) {
  const { orders, loading } = useStaffOrders();
  const found = orders.find((entry) => entry.id === id);
  // Giữ đơn như lúc mở ra, để người khác đổi trạng thái đơn không làm mất phần đang sửa.
  const [opened, setOpened] = useState(null);
  const order = opened ?? found;
  useEffect(() => {
    if (found) setOpened((current) => current ?? found);
  }, [found]);

  if (order && canEdit(order)) return <Counter key={order.id} order={order} board={board} />;
  if (loading) return <p className="resource-message">Đang mở đơn…</p>;
  return <Navigate to={found ? `${board}#don-${id}` : board} replace />;
}

function Counter({ order, board }) {
  const navigate = useNavigate();
  const { menu, loading, error: menuError, reload: reloadMenu } = useMenu();
  const ticket = useTicket(menu, order);
  const isWide = useIsWide();
  const searchRef = useRef(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  // Sửa đơn trên điện thoại thì mở sẵn tờ đơn, vì phần lớn là bớt món hay đổi số ly.
  const [isOpen, setIsOpen] = useState(Boolean(order));
  const [opened, setOpened] = useState(null); // món đang xem thông tin
  const { done, setDone, error, setError, isSaving, run, create, pay, next, deliver, cancel } = useCounterOrder(ticket, {
    reloadMenu,
    onNext() {
      setIsOpen(false);
      setQuery("");
      // Trên điện thoại không gọi bàn phím lên khi chưa cần.
      if (isWide) searchRef.current?.focus();
    },
  });

  const groups = useMemo(() => MENU_CATEGORIES.filter(({ value }) => menu.some((item) => item.category === value)), [menu]);
  const shown = useMemo(() => {
    const matches = matcher(query);
    return menu.filter((item) => (query.trim() ? matches(`${item.name} ${item.englishName}`) : !group || item.category === group));
  }, [menu, query, group]);

  function add(item) {
    setError("");
    if (done && order) return;
    if (done) next();
    ticket.add(item.id);
  }
  const addMany = (item, many) => {
    for (let i = 0; i < many; i += 1) add(item);
  };

  const save = () => run(async () => {
    const { seen, fulfillment, tableNumber, customerName, customerPhone, note } = ticket;
    const saved = await fetchApi(`/staff/orders/${order.id}`, {
      method: "PUT",
      body: JSON.stringify({
        seen, fulfillment, tableNumber, note, customerPhone, toppings: ticket.newToppings, items: ticket.toItems(),
        customerName: customerName || order.customerName,
      }),
    });
    setDone({ ...saved, clientKey: order.clientKey });
  });
  const leave = () => navigate(`${board}#don-${order.id}`);

  const editPanel = done
    ? <EditDone result={done} onClose={leave} />
    : <Ticket ticket={ticket} order={order} error={error} isSaving={isSaving} onSave={save} onLeave={leave} />;
  const panel = order ? editPanel : done
    ? <TicketDone order={done} onPay={pay} onNext={next} onDeliver={deliver} onCancel={cancel} isSaving={isSaving} error={error} />
    : <Ticket ticket={ticket} error={error} isSaving={isSaving} onCreate={create} />;

  const title = order ? (done ? "Đã lưu" : `Đơn #${order.id}`) : done ? "Đã tạo đơn" : "Đơn mới";

  return (
    <div className="counter" inert={Boolean(opened)}>
      <section className="counter-menu" aria-label="Chọn món">
        <header className="page-head">
          <h1>{order ? `Sửa đơn #${order.id}` : "Tạo đơn tại quầy"}</h1>
          <label className="search-box">
            <Icon name="search" />
            <span className="visually-hidden">Tìm món</span>
            <input
              ref={searchRef}
              type="search"
              placeholder="Tìm món"
              value={query}
              autoFocus={isWide}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                const first = shown.find(({ status }) => status !== "soldout");
                if (event.key !== "Enter" || !query.trim() || !first) return;
                add(first);
                setQuery("");
              }}
            />
          </label>
        </header>
        <div className="counter-tools">
          <div className="segmented" role="group" aria-label="Nhóm món">
            <button type="button" aria-pressed={!group && !query} onClick={() => { setGroup(""); setQuery(""); }}>Tất cả</button>
            {groups.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={group === value && !query} onClick={() => { setGroup(value); setQuery(""); }}>{label}</button>
            ))}
          </div>
        </div>
        {menuError && <p className="form-message form-message-error" role="alert">{menuError}</p>}
        {loading && <div className="skeleton-rows" aria-hidden="true"><i /><i /><i /></div>}
        <div className="picks">
          {shown.map((item) => {
            const quantity = done ? 0 : ticket.quantityOf(item.id);
            return (
              <PickCard
                key={item.id}
                item={item}
                quantity={quantity}
                onAdd={() => add(item)}
                onLess={() => ticket.setQuantity(item.id, quantity - 1)}
                onOpen={() => setOpened(item)}
              />
            );
          })}
        </div>
        {!loading && !menuError && shown.length === 0 && <p className="board-empty">Không có món nào khớp với “{query}”.</p>}
      </section>

      {isWide && (
        <aside className="counter-ticket" aria-label={title}>
          <header>
            <h2>{title}</h2>
            {!done && !order && ticket.count > 0 && <button className="order-cancel" type="button" onClick={ticket.clear}>Xoá hết</button>}
          </header>
          {panel}
        </aside>
      )}
      {!isWide && ticket.count > 0 && !isOpen && (
        <div className="counter-dock">
          <button className="counter-bar" type="button" onClick={() => setIsOpen(true)}>
            <b key={ticket.count}>{ticket.count}</b>
            <span>Xem đơn<small>{ticket.lines.map(({ name, quantity }) => (quantity > 1 ? `${quantity} ${name}` : name)).join(", ")}</small></span>
            <strong>{formatPrice(ticket.total)}</strong>
          </button>
        </div>
      )}
      {!isWide && isOpen && (
        <Drawer className="counter-drawer" title={title} onClose={() => (!done ? setIsOpen(false) : order ? leave() : next())}>{panel}</Drawer>
      )}
      {opened && createPortal(
        <div className="item-sheet-page">
          <ItemSheet key={opened.id} item={opened} items={menu} quantity={done ? 0 : ticket.quantityOf(opened.id)} onAdd={addMany} onClose={() => setOpened(null)} />
        </div>,
        document.body,
      )}
    </div>
  );
}
