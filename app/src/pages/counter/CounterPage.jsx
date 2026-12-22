import "../../styles/counter.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { fetchApi } from "../../api.js";
import Drawer from "../../components/Drawer.jsx";
import Icon from "../../components/Icon.jsx";
import { DrinkPhoto } from "../../components/StockPhoto.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import { formatPrice } from "../../format.js";
import { MENU_CATEGORIES } from "../../menuCategories.js";
import { matcher } from "../../plainText.js";
import Ticket, { TicketDone } from "./Ticket.jsx";
import { useTicket } from "./useTicket.js";

const WIDE = "(min-width: 1060px)";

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

function useMenu() {
  const [state, setState] = useState({ menu: [], loading: true, error: "" });
  const load = useCallback(
    () => fetchApi("/menu")
      .then((menu) => setState({ menu, loading: false, error: "" }))
      .catch((error) => setState((current) => ({ ...current, loading: false, error: error.message }))),
    [],
  );
  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);
  return { ...state, reload: load };
}

export default function CounterPage() {
  const { user, loading } = useAuth();
  if (loading) return <p className="resource-message">Đang xác minh phiên đăng nhập…</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: "/orders/new" }} />;
  if (!["staff", "admin"].includes(user.role)) return <Navigate to="/menu" replace />;
  return <Counter />;
}

function Counter() {
  const { menu, loading, error: menuError, reload: reloadMenu } = useMenu();
  const { reload: reloadOrders } = useStaffOrders();
  const ticket = useTicket(menu);
  const isWide = useIsWide();
  const searchRef = useRef(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [done, setDone] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const groups = useMemo(() => MENU_CATEGORIES.filter(({ value }) => menu.some((item) => item.category === value)), [menu]);
  const shown = useMemo(() => {
    const matches = matcher(query);
    return menu.filter((item) => (query.trim() ? matches(`${item.name} ${item.englishName}`) : !group || item.category === group));
  }, [menu, query, group]);

  function add(item) {
    setError("");
    if (done) next();
    ticket.add(item.id);
  }

  async function run(work) {
    setError("");
    setIsSaving(true);
    try {
      await work();
    } catch (requestError) {
      setError(requestError.message);
      if (requestError.unavailable) await reloadMenu();
    } finally {
      setIsSaving(false);
      reloadOrders();
    }
  }

  const create = (payment) => run(async () => {
    const { clientKey, fulfillment, tableNumber, customerName, customerPhone, note, toppings, lines } = ticket;
    const order = await fetchApi("/staff/orders", {
      method: "POST",
      body: JSON.stringify({
        clientKey, fulfillment, tableNumber, customerName, customerPhone, note, toppings, payment,
        items: lines.map(({ item, quantity }) => ({ menuItemId: item.id, quantity })),
      }),
    });
    setDone({ ...order, expected: ticket.total });
    ticket.clear();
  });

  const setStatus = (status) => run(async () => {
    await fetchApi(`/orders/${done.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    next();
  });

  function cancel() {
    const warning = done.payment ? " Bạn nhớ trả lại tiền cho khách." : "";
    if (window.confirm(`Huỷ đơn #${done.id}?${warning}`)) setStatus("cancelled");
  }

  function next() {
    setDone(null);
    setError("");
    setIsOpen(false);
    setQuery("");
    // Trên điện thoại không gọi bàn phím lên khi chưa cần.
    if (isWide) searchRef.current?.focus();
  }

  const panel = done
    ? <TicketDone order={done} onNext={next} onDeliver={() => setStatus("completed")} onCancel={cancel} isSaving={isSaving} error={error} />
    : <Ticket ticket={ticket} error={error} isSaving={isSaving} onCreate={create} />;

  return (
    <div className="counter">
      <section className="counter-menu" aria-label="Chọn món">
        <header className="page-head">
          <h1>Tạo đơn tại quầy</h1>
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
        <div className="tiles">
          {shown.map((item) => {
            const quantity = done ? 0 : ticket.quantityOf(item.id);
            const isSoldOut = item.status === "soldout";
            return (
              <button
                key={item.id}
                type="button"
                className={`tile${quantity ? " is-picked" : ""}`}
                disabled={isSoldOut}
                aria-label={`${item.name}, ${isSoldOut ? "tạm hết" : formatPrice(item.price)}${quantity ? `, đã chọn ${quantity}` : ""}`}
                onClick={() => add(item)}
              >
                <DrinkPhoto item={item} alt="" sizes="180px" />
                <strong>{item.name}</strong>
                <span>{isSoldOut ? "Tạm hết" : formatPrice(item.price)}</span>
                {quantity > 0 && <b key={quantity}>{quantity}</b>}
              </button>
            );
          })}
        </div>
        {!loading && !menuError && shown.length === 0 && <p className="board-empty">Không có món nào khớp với “{query}”.</p>}
      </section>

      {isWide && (
        <aside className="counter-ticket" aria-label="Đơn đang tạo">
          <header>
            <h2>{done ? "Đã tạo đơn" : "Đơn mới"}</h2>
            {!done && ticket.count > 0 && <button className="order-cancel" type="button" onClick={ticket.clear}>Xoá hết</button>}
          </header>
          {panel}
        </aside>
      )}
      {!isWide && ticket.count > 0 && !isOpen && (
        <button className="counter-bar" type="button" onClick={() => setIsOpen(true)}>
          <b key={ticket.count}>{ticket.count}</b><span>Xem đơn</span><strong>{formatPrice(ticket.total)}</strong>
        </button>
      )}
      {!isWide && isOpen && (
        <Drawer className="counter-drawer" title={done ? "Đã tạo đơn" : "Đơn mới"} onClose={() => (done ? next() : setIsOpen(false))}>{panel}</Drawer>
      )}
    </div>
  );
}
