import { useState } from "react";
import { Link } from "react-router-dom";
import { PushInvite } from "../../components/AlertsMenu.jsx";
import Icon from "../../components/Icon.jsx";
import ReceiptButton from "../../components/ReceiptButton.jsx";
import { fetchApi } from "../../api.js";
import { useSite } from "../../context/SiteContext.jsx";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import { formatDate, formatDateTime, formatPrice } from "../../format.js";
import { getNextStep, getOrderPlace, ORDER_STATUS_LABELS, PAYMENT_LABELS, useOrderActions } from "./orderActions.js";

const COLUMNS = [
  { key: "new", title: "Đơn mới", statuses: ["awaiting_payment", "pending"], empty: "Chưa có đơn mới." },
  { key: "making", title: "Đang làm", statuses: ["preparing"], empty: "Bấm “Bắt đầu làm” ở đơn mới để chuyển sang đây." },
  { key: "ready", title: "Chờ giao", statuses: ["ready"], empty: "Món làm xong, khách đã được báo sẽ nằm ở đây." },
  { key: "done", title: "Đã giao hôm nay", statuses: ["completed"], todayOnly: true, empty: "Hôm nay chưa giao đơn nào." },
];
const PAGE_SIZE = 30;
const isToday = (value) => formatDate(value) === formatDate(new Date().toISOString());

function OrderCard({ order, actions }) {
  const next = getNextStep(order);
  const isUpdating = actions.updatingId === order.id;
  return (
    <article className={`order-card is-${order.status}`} id={`don-${order.id}`}>
      <header>
        <strong>#{order.id}</strong>
        <span className="order-way">{getOrderPlace(order)}</span>
        <time dateTime={order.createdAt}>{formatDateTime(order.createdAt)}</time>
      </header>
      <p className="order-customer">
        <strong>{order.customerName}</strong>
        {order.customerPhone && <a href={`tel:${order.customerPhone.replace(/[^\d+]/g, "")}`}><Icon name="phone" />{order.customerPhone}</a>}
      </p>
      <ul>
        {order.items.map((item, index) => (
          <li key={`${item.name}-${index}`}><b>{item.quantity}</b><span>{item.name}</span><span>{formatPrice(item.unitPrice * item.quantity)}</span></li>
        ))}
      </ul>
      {order.note && <p className="order-note">{order.note}</p>}
      {order.change && next && (
        <p className="order-changed">
          <strong>{order.change.by} sửa lúc {formatDateTime(order.change.at).slice(0, 5)}:</strong> {order.change.summary}
          {order.payment && order.change.oldTotal !== order.change.newTotal && `. ${order.change.newTotal > order.change.oldTotal ? "Thu thêm" : "Trả lại"} ${formatPrice(Math.abs(order.change.newTotal - order.change.oldTotal))}`}
        </p>
      )}
      {order.channel === "counter" && (
        <p className="order-source">
          <span>{order.createdBy ?? "Nhân viên"} tạo tại quầy</span>
          {(order.payment || next) && <em className={order.payment ? "is-paid" : undefined}>{PAYMENT_LABELS[order.payment] ?? "Chưa thu tiền"}</em>}
        </p>
      )}
      <footer>
        <strong>{formatPrice(order.total)}</strong>
        <ReceiptButton order={order} className="order-edit">Hoá đơn</ReceiptButton>
        {next && (
          <>
            <Link className="order-edit" to={`/orders/${order.id}/edit`}>Sửa</Link>
            <button className="order-cancel" type="button" onClick={() => actions.cancel(order)} disabled={isUpdating}>Huỷ đơn</button>
            <button className="button button-small" type="button" onClick={() => actions.advance(order)} disabled={isUpdating}>
              {isUpdating ? "Đang lưu…" : next.label}
            </button>
          </>
        )}
      </footer>
    </article>
  );
}

export default function OrderManagementSection({ id = "orders" }) {
  const { orders, loading, error: loadError, connected } = useStaffOrders();
  const { orderingEnabled, orderingOpen, orderingMessage, refreshSite } = useSite();
  const actions = useOrderActions();
  const [column, setColumn] = useState("new");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [isSwitching, setIsSwitching] = useState(false);
  // Đơn chờ lâu nhất đứng trên cùng; đơn đã giao thì mới nhất đứng trên.
  const inColumn = ({ statuses, todayOnly }) =>
    orders.filter((order) => statuses.includes(order.status) && (!todayOnly || isToday(order.createdAt)))
      .sort((a, b) => (todayOnly ? b.id - a.id : a.id - b.id));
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
              ? "Web đang nhận đơn. Đơn mới tự hiện ở cột đầu tiên."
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

      <div className="segmented board-tabs" role="group" aria-label="Chọn cột">
        {COLUMNS.map((entry) => (
          <button key={entry.key} type="button" aria-pressed={column === entry.key} onClick={() => setColumn(entry.key)}>
            {entry.title.replace(" hôm nay", "")} <b>{inColumn(entry).length}</b>
          </button>
        ))}
      </div>
      <div className="board">
        {COLUMNS.map((entry) => {
          const list = inColumn(entry);
          return (
            <section key={entry.key} className={`board-column is-${entry.key}${column === entry.key ? " is-shown" : ""}`} aria-label={entry.title}>
              <h2>{entry.title} <b>{list.length}</b></h2>
              {loading && <div className="skeleton-rows" aria-hidden="true"><i /><i /></div>}
              {!loading && list.length === 0 && <p className="board-empty">{entry.empty}</p>}
              {list.slice(0, limit).map((order) => <OrderCard key={order.id} order={order} actions={actions} />)}
              {list.length > limit && (
                <button className="button button-outline button-small" type="button" onClick={() => setLimit(limit + PAGE_SIZE)}>Xem thêm {Math.min(PAGE_SIZE, list.length - limit)} đơn</button>
              )}
            </section>
          );
        })}
      </div>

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
