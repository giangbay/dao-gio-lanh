import { useState } from "react";
import { Link } from "react-router-dom";
import { PushInvite } from "../../components/layout/AlertsMenu.jsx";
import Icon from "../../components/common/Icon.jsx";
import ReceiptButton from "../../components/order/ReceiptButton.jsx";
import { fetchApi } from "../../api.js";
import { useSite } from "../../context/SiteContext.jsx";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import { formatDate, formatDateTime, formatPrice } from "../../utils/format.js";
import { amountDue, getNextStep, getOrderPlace, isOpenOrder, METHOD_LABELS, moneyState, ORDER_STATUS_LABELS, useOrderActions } from "./orderActions.js";
import PaymentSheet from "./PaymentSheet.jsx";

const LANES = [
  { key: "new", title: "Đơn mới", statuses: ["awaiting_payment", "pending"], empty: "Chưa có đơn mới. Có đơn là tự hiện ở đây kèm tiếng chuông." },
  { key: "making", title: "Đang làm", statuses: ["preparing"], empty: "Bấm “Bắt đầu làm” ở đơn mới để chuyển xuống đây." },
  { key: "ready", title: "Chờ giao", statuses: ["ready"], empty: "Món làm xong, khách đã được báo sẽ nằm ở đây." },
  { key: "served", title: "Đã giao, chờ thu tiền", statuses: ["served"], empty: "Không đơn nào còn thiếu tiền." },
  { key: "done", title: "Đã xong hôm nay", statuses: ["completed"], todayOnly: true, empty: "Hôm nay chưa xong đơn nào." },
];
const PAGE_SIZE = 30;
const isToday = (value) => formatDate(value) === formatDate(new Date().toISOString());

const STEPS = [["pending", "Nhận đơn"], ["preparing", "Làm món"], ["ready", "Giao món"], ["paid", "Nhận tiền"]];
/** Bốn chấm cho biết đơn đã đi tới đâu; tiền có thể thu trước hoặc sau khi giao. */
function OrderSteps({ order }) {
  const reached = { awaiting_payment: 0, pending: 1, preparing: 1, ready: 2, served: 3, completed: 3 }[order.status] ?? 0;
  const doneOf = (key, index) => (key === "paid" ? amountDue(order) === 0 : index < reached);
  const now = { pending: "preparing", preparing: "preparing", ready: "ready", served: "paid" }[order.status];
  return (
    <ol className="order-steps">
      {STEPS.map(([key, label], index) => <li key={key} data-state={doneOf(key, index) ? "done" : key === now ? "now" : undefined}><span>{label}</span></li>)}
    </ol>
  );
}

/** Một đơn là một hàng: ai, món gì, đi tới đâu, tiền thế nào, việc tiếp theo. */
function OrderRow({ order, actions, onCollect }) {
  const next = getNextStep(order);
  const money = moneyState(order);
  const isOpen = isOpenOrder(order);
  const isUpdating = actions.updatingId === order.id;
  const due = amountDue(order);
  return (
    <article className={`order-row is-${order.status}`} id={`don-${order.id}`}>
      <div className="order-who">
        <strong>#{order.id}</strong>
        <span className="order-way">{getOrderPlace(order)}</span>
        <time dateTime={order.createdAt}>{formatDateTime(order.createdAt)}</time>
        <p>{order.customerName}{order.customerPhone && <a href={`tel:${order.customerPhone.replace(/[^\d+]/g, "")}`}><Icon name="phone" />{order.customerPhone}</a>}</p>
        {order.channel === "counter" && <small>{order.createdBy ?? "Nhân viên"} tạo tại quầy</small>}
      </div>
      <div className="order-what">
        <ul>{order.items.map((item, index) => <li key={`${item.name}-${index}`}><b>{item.quantity}</b> {item.name}</li>)}</ul>
        {order.note && <p className="order-note">{order.note}</p>}
        {order.change && isOpen && <p className="order-changed"><strong>{order.change.by} sửa lúc {formatDateTime(order.change.at).slice(0, 5)}:</strong> {order.change.summary}</p>}
      </div>
      <OrderSteps order={order} />
      <div className="order-money">
        <strong>{formatPrice(order.total)}</strong>
        <span data-tone={money.tone}>{money.text}</span>
        {due === 0 && order.receipt && <small>{METHOD_LABELS[order.receipt.method]}, {order.receipt.by} nhận lúc {formatDateTime(order.receipt.at).slice(0, 5)}</small>}
      </div>
      <div className="order-do">
        {isOpen && due !== 0 && (
          <button className={`button button-small${order.status === "served" ? "" : " button-outline"}`} type="button" onClick={() => onCollect(order)} disabled={isUpdating}>
            <Icon name="cash" />{due < 0 ? "Trả lại tiền" : order.payment === "transfer" ? "Tiền đã vào?" : "Thu tiền"}
          </button>
        )}
        {next && <button className="button button-small" type="button" onClick={() => actions.advance(order)} disabled={isUpdating}>{isUpdating ? "Đang lưu…" : next.label}</button>}
        <span className="order-more">
          <ReceiptButton order={order} className="order-edit">Hoá đơn</ReceiptButton>
          {isOpen && <Link className="order-edit" to={`/orders/${order.id}/edit`}>Sửa</Link>}
          {order.paidAmount > 0 && due === 0 && <button className="order-edit" type="button" onClick={() => actions.undoPay(order)} disabled={isUpdating}>Rút lại tiền</button>}
          {isOpen && <button className="order-cancel" type="button" onClick={() => actions.cancel(order)} disabled={isUpdating}>Huỷ đơn</button>}
        </span>
      </div>
    </article>
  );
}

export default function OrderManagementSection({ id = "orders" }) {
  const { orders, loading, error: loadError, connected } = useStaffOrders();
  const { orderingEnabled, orderingOpen, orderingMessage, refreshSite } = useSite();
  const actions = useOrderActions();
  const [collectingId, setCollectingId] = useState(null); // đơn đang mở bước thu tiền
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [isSwitching, setIsSwitching] = useState(false);
  // Đơn chờ lâu nhất đứng trên cùng; đơn đã giao thì mới nhất đứng trên.
  const inLane = ({ statuses, todayOnly }) =>
    orders.filter((order) => statuses.includes(order.status) && (!todayOnly || isToday(order.createdAt)))
      .sort((a, b) => (todayOnly ? b.id - a.id : a.id - b.id));
  const collecting = orders.find((order) => order.id === collectingId && isOpenOrder(order));
  const history = orders.filter((order) => order.status === "cancelled" || (order.status === "completed" && !isToday(order.createdAt))).slice(0, 100);

  async function switchOrdering() {
    actions.setError("");
    setIsSwitching(true);
    try {
      await fetchApi("/admin/ordering", { method: "PUT", body: JSON.stringify({ enabled: !orderingEnabled }) });
      await refreshSite();
    } catch (requestError) {
      actions.setError(requestError.message);
    } finally {
      setIsSwitching(false);
    }
  }

  return (
    <section className="orders-board" id={id}>
      <header className="page-head">
        <div>
          <h1>Đơn hàng</h1>
          <p>
            {orderingOpen
              ? "Web đang nhận đơn. Đơn mới tự hiện ở hàng trên cùng."
              : orderingEnabled ? "Quán ngoài giờ mở cửa nên web chưa nhận đơn." : `Khách đang thấy: “${orderingMessage}”`}
          </p>
        </div>
        <div className="page-head-actions">
          <button className="button button-outline" type="button" onClick={switchOrdering} disabled={isSwitching}>
            <Icon name={orderingEnabled ? "pause" : "play"} />{orderingEnabled ? "Ngừng đơn web" : "Nhận đơn web"}
          </button>
          <Link className="button" to="/orders/new"><Icon name="plus" />Tạo đơn</Link>
        </div>
      </header>

      <PushInvite />
      {!connected && <p className="form-message form-message-error" role="alert">Mất kết nối, đơn mới có thể chưa hiện. Trang đang tự nối lại.</p>}
      {(actions.error || loadError) && <p className="form-message form-message-error" role="alert">{actions.error || loadError}</p>}

      <div className="lanes">
        {LANES.map((lane) => {
          const list = inLane(lane);
          return (
            <section key={lane.key} className={`lane is-${lane.key}`} data-empty={!loading && list.length === 0 ? "" : undefined} aria-label={lane.title}>
              <h2>{lane.title} <b key={list.length}>{list.length}</b></h2>
              {loading && <div className="skeleton-rows" aria-hidden="true"><i /></div>}
              {!loading && list.length === 0 && <p className="lane-empty">{lane.empty}</p>}
              {list.slice(0, limit).map((order) => <OrderRow key={order.id} order={order} actions={actions} onCollect={() => { actions.setError(""); setCollectingId(order.id); }} />)}
              {list.length > limit && (
                <button className="button button-outline button-small" type="button" onClick={() => setLimit(limit + PAGE_SIZE)}>Xem thêm {Math.min(PAGE_SIZE, list.length - limit)} đơn</button>
              )}
            </section>
          );
        })}
      </div>
      {collecting && <PaymentSheet key={collecting.id} order={collecting} actions={actions} onClose={() => setCollectingId(null)} />}

      {history.length > 0 && (
        <details className="panel history">
          <summary>Đơn cũ và đơn huỷ <b>{history.length}</b></summary>
          <div className="table-scroll">
            <table>
              <thead><tr><th>Đơn</th><th>Khách</th><th>Món</th><th>Trạng thái</th><th>Tổng</th></tr></thead>
              <tbody>
                {history.map((order) => (
                  <tr key={order.id} id={`don-${order.id}`}>
                    <td><strong>#{order.id}</strong><small>{formatDateTime(order.createdAt)}</small></td>
                    <td>{order.customerName}<small>{order.customerPhone || (order.channel === "counter" ? "Tại quầy" : "")}</small></td>
                    <td>{order.items.map(({ name, quantity }) => `${quantity} ${name}`).join(", ")}</td>
                    <td><span className={`status is-${order.status}`}>{ORDER_STATUS_LABELS[order.status]}</span></td>
                    <td>{formatPrice(order.total)}{order.status === "completed" && <ReceiptButton order={order} className="order-edit">Hoá đơn</ReceiptButton>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
