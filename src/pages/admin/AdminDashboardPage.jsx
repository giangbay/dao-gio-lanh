import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchApi } from "../../api.js";
import Icon from "../../components/common/Icon.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useSite } from "../../context/SiteContext.jsx";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import { formatDate, formatPrice } from "../../utils/format.js";
import { OrderRhythm, ColumnsChart, Sparkline, useCountUp } from "./dashboard/charts.jsx";
import { staffLook } from "./dashboard/places.js";
import ShopFloor from "./dashboard/ShopFloor.jsx";
import { getNextStep, getOrderPlace, isOpenOrder, moneyState, useOrderActions } from "./orderActions.js";

const RANGES = {
  today: { label: "Hôm nay", name: "hôm nay", before: "hôm qua", versus: "so với hôm qua, cùng giờ" },
  "7d": { label: "7 ngày", name: "7 ngày này", before: "7 ngày trước đó", versus: "so với 7 ngày trước đó" },
  "30d": { label: "30 ngày", name: "30 ngày này", before: "30 ngày trước đó", versus: "so với 30 ngày trước đó" },
  month: { label: "Tháng này", name: "tháng này", before: "tháng trước", versus: "so với cùng kỳ tháng trước" },
};
const RANGE_KEY = "cafe448:khoang-tong-quan";

function readRange() {
  try {
    const saved = window.localStorage.getItem(RANGE_KEY);
    return RANGES[saved] ? saved : "7d";
  } catch {
    return "7d";
  }
}

function useDashboard(range) {
  const [state, setState] = useState({ data: null, error: "", loading: true });
  const { orders } = useStaffOrders();
  // Đơn vừa đổi trạng thái thì số liệu cũng phải đổi theo.
  const ordersKey = orders.map(({ id, status }) => `${id}${status}`).join();
  const load = useCallback(() => {
    const controller = new AbortController();
    setState((current) => ({ ...current, loading: true }));
    fetchApi(`/admin/dashboard?range=${range}`, { signal: controller.signal })
      .then((data) => setState({ data, error: "", loading: false }))
      .catch((error) => error.name !== "AbortError" && setState((current) => ({ ...current, error: error.message, loading: false })));
    return controller;
  }, [range]);
  useEffect(() => {
    const controller = load();
    return () => controller.abort();
  }, [load, ordersKey]);
  useEffect(() => {
    const timer = window.setInterval(() => !document.hidden && load(), 5 * 60_000);
    return () => window.clearInterval(timer);
  }, [load]);
  return state;
}

function Change({ now, before, versus, goodWhenUp = true }) {
  if (before === null) return <p className="kpi-change">Số trong ngày, chưa so sánh</p>;
  if (!before) return <p className="kpi-change">{now ? "Kỳ trước chưa có" : "Chưa có số liệu"}</p>;
  const percent = Math.round(((now - before) / before) * 100);
  if (percent === 0) return <p className="kpi-change">Bằng kỳ trước</p>;
  const isGood = percent > 0 === goodWhenUp;
  return (
    <p className={`kpi-change ${isGood ? "is-good" : "is-bad"}`}>
      <b><Icon name={percent > 0 ? "up" : "down"} />{Math.abs(percent).toLocaleString("vi-VN")}%</b> {versus}
    </p>
  );
}

function Kpi({ label, value, format = (number) => number.toLocaleString("vi-VN"), order, children, hero = false, to }) {
  const shown = useCountUp(value);
  return (
    <article className={`kpi${hero ? " is-hero" : ""}`} style={{ "--order": order }}>
      <h2>{to ? <Link to={to}>{label}</Link> : label}</h2>
      <strong aria-label={format(value)}>{format(shown)}</strong>
      {children}
    </article>
  );
}

function OrderingSwitch() {
  const { orderingEnabled, orderingOpen, refreshSite } = useSite();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    setIsSaving(true);
    setError("");
    try {
      await fetchApi("/admin/ordering", { method: "PUT", body: JSON.stringify({ enabled: !orderingEnabled }) });
      await refreshSite();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="ordering-switch">
      <button type="button" role="switch" aria-checked={orderingEnabled} aria-label="Nhận đơn trên web" disabled={isSaving} onClick={toggle}><span /></button>
      <span>
        <strong>{orderingEnabled ? "Đang nhận đơn trên web" : "Đang tạm ngừng nhận đơn"}</strong>
        <small>{error || (orderingEnabled ? (orderingOpen ? "Khách đặt được ngay" : "Ngoài giờ mở cửa, khách chưa đặt được") : "Bấm để nhận đơn trở lại")}</small>
      </span>
    </div>
  );
}

function LiveOrders() {
  const { orders, loading } = useStaffOrders();
  const { advance, updatingId, error } = useOrderActions();
  const open = orders.filter(isOpenOrder).sort((a, b) => a.id - b.id);

  return (
    <section className="panel live-orders" aria-labelledby="don-dang-cho">
      <header>
        <h2 id="don-dang-cho">Đơn đang chờ {open.length > 0 && <b>{open.length}</b>}</h2>
        <Link to="/admin/orders">Mở bảng đơn</Link>
      </header>
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      {loading && <div className="skeleton-rows" aria-hidden="true"><i /><i /><i /></div>}
      {!loading && open.length === 0 && (
        <div className="panel-empty">
          <Icon name="check" />
          <p><strong>Không còn đơn nào chờ</strong>Đơn mới sẽ tự hiện ở đây kèm tiếng chuông.</p>
        </div>
      )}
      <ul>
        {open.slice(0, 5).map((order) => (
          <li key={order.id} className={`is-${order.status}`}>
            <div>
              <strong>#{order.id} {order.customerName}</strong>
              <span>{order.items.map(({ name, quantity }) => `${quantity} ${name}`).join(", ")}</span>
              <small>{getOrderPlace(order)}, {moneyState(order).text.toLowerCase()}</small>
            </div>
            {getNextStep(order)
              ? <button className="button button-small" type="button" disabled={updatingId === order.id} onClick={() => advance(order)}>{getNextStep(order).short}</button>
              : <Link className="button button-small" to={`/admin/orders#don-${order.id}`}>Thu tiền</Link>}
          </li>
        ))}
      </ul>
      {open.length > 5 && <p className="panel-more"><Link to="/admin/orders">Còn {open.length - 5} đơn nữa</Link></p>}
    </section>
  );
}

function TopItems({ items, name }) {
  const max = Math.max(1, ...items.map(({ quantity }) => quantity));
  return (
    <section className="panel" aria-labelledby="mon-ban-nhieu">
      <header><h2 id="mon-ban-nhieu">Món bán nhiều {name}</h2><Link to="/admin/menu">Sản phẩm</Link></header>
      {items.length === 0 ? (
        <div className="panel-empty"><Icon name="cup" /><p><strong>Chưa có món nào</strong>Tính từ những đơn đã giao trong khoảng này.</p></div>
      ) : (
        <ol className="top-items">
          {items.map((item, index) => (
            <li key={item.name} style={{ "--order": index }}>
              {item.image ? <img src={item.image} alt="" /> : <span className="top-items-blank" aria-hidden="true"><Icon name="cup" /></span>}
              <div>
                <strong>{item.name}</strong>
                <span className="top-items-bar"><i style={{ width: `${(item.quantity / max) * 100}%` }} /></span>
              </div>
              <span><b>{item.quantity}</b><small>{formatPrice(item.total)}</small></span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Todo({ data }) {
  const { content, shifts, soldOut, sheetError } = data;
  const tasks = [
    { count: sheetError ? 1 : 0, label: "kết nối đang lỗi", note: `Số quán chưa vào file Google Sheets: ${sheetError}`, to: "/admin/ops#so-quan", icon: "clock" },
    { count: content.pending, label: "bài chờ bạn duyệt", note: content.nextDeadline && `Hạn gần nhất ${formatDate(content.nextDeadline, { day: "numeric", month: "numeric" })}`, to: "/admin/posts", icon: "review" },
    { count: content.unreadFeedback, label: "góp ý chưa đọc", to: "/admin/feedback", icon: "feedback" },
    { count: shifts.unconfirmed, label: "ca chờ xác nhận công", note: "Xác nhận xong mới được tính lương", to: "/shifts#bang-cong", icon: "payroll" },
    { count: shifts.waiting, label: "ca chờ duyệt", to: "/shifts", icon: "calendar" },
    { count: soldOut.length, label: "món đang báo hết", note: soldOut.slice(0, 3).map(({ name }) => name).join(", "), to: "/admin/menu?loc=soldout", icon: "cup" },
    { count: content.drafts, label: "bài viết còn dang dở", to: "/admin/posts", icon: "posts" },
  ].filter(({ count }) => count > 0);

  return (
    <section className="panel" aria-labelledby="viec-can-lam">
      <header><h2 id="viec-can-lam">Việc cần làm</h2></header>
      {tasks.length === 0 ? (
        <div className="panel-empty"><Icon name="check" /><p><strong>Xong hết rồi</strong>Không có bài, góp ý hay ca nào đang chờ bạn.</p></div>
      ) : (
        <ul className="todo">
          {tasks.map((task) => (
            <li key={task.to + task.label}>
              <Link to={task.to}>
                <Icon name={task.icon} />
                <span><strong>{task.count} {task.label}</strong>{task.note && <small>{task.note}</small>}</span>
                <Icon name="chevron" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <h3>Ca hôm nay</h3>
      {shifts.today.length === 0 ? (
        <p className="panel-note">Chưa ai đăng ký ca hôm nay. <Link to="/shifts">Mở lịch ca</Link></p>
      ) : (
        <ul className="shift-list">
          {shifts.today.map((shift) => (
            <li key={shift.id}>
              <img className="face" src={`/quan-ly/nhan-vien-${staffLook(shift.name)}-mat.webp`} width="56" height="56" alt="" />
              <span><strong>{shift.name}</strong><small>{shift.start} đến {shift.end}</small></span>
              <em className={shift.working ? "is-good" : shift.approved ? "" : "is-warning"}>
                {shift.done ? "Đã xong ca" : shift.working ? "Đang làm" : shift.approved ? "Đã duyệt" : "Chờ duyệt"}
              </em>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const SHORTCUTS = [
  { to: "/orders/new", icon: "receipt", label: "Tạo đơn", isMain: true },
  { to: "/admin/menu?them=1", icon: "plus", label: "Thêm món" },
  { to: "/admin/menu", icon: "cup", label: "Báo hết món" },
  { to: "/admin/posts/new", icon: "posts", label: "Viết bài" },
  { to: "/shifts", icon: "calendar", label: "Duyệt ca" },
];

function greeting(now) {
  const hour = Number(now?.slice(11, 13) ?? 12);
  return hour < 11 ? "Chào buổi sáng" : hour < 14 ? "Chào buổi trưa" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";
}

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [range, setRange] = useState(readRange);
  const { data, error, loading } = useDashboard(range);
  const words = RANGES[data?.range ?? range];

  function choose(next) {
    setRange(next);
    try {
      window.localStorage.setItem(RANGE_KEY, next);
    } catch {
      // Không nhớ được lựa chọn cũng không sao.
    }
  }

  const labels = useMemo(() => (data?.series ?? []).map(({ key }) =>
    key.length === 2
      ? { short: `${Number(key)}h`, long: `${Number(key)}h đến ${Number(key) + 1}h` }
      : { short: formatDate(key, { day: "numeric", month: "numeric" }), long: formatDate(key, { weekday: "long", day: "numeric", month: "numeric" }) }), [data]);

  return (
    <div className="dash">
      <header className="dash-head">
        <img className="face dash-owner" src="/quan-ly/chu-quan-mat.webp" width="56" height="56" alt="" />
        <div>
          <h1>{greeting(data?.now)}, {user.name}</h1>
          <p>{formatDate(data?.to ?? new Date().toISOString(), { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
        </div>
        <OrderingSwitch />
      </header>

      <div className="dash-tools">
        <div className="segmented" role="group" aria-label="Khoảng thời gian">
          {Object.entries(RANGES).map(([key, { label }]) => (
            <button key={key} type="button" aria-pressed={range === key} onClick={() => choose(key)}>{label}</button>
          ))}
        </div>
        <nav className="shortcuts" aria-label="Thao tác nhanh">
          {SHORTCUTS.map(({ to, icon, label, isMain }) => <Link key={label} to={to} className={isMain ? "is-main" : undefined}><Icon name={icon} />{label}</Link>)}
        </nav>
      </div>

      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      {!data && loading && <div className="dash-skeleton" aria-label="Đang tải số liệu"><i /><i /><i /><i /><i /><i /></div>}
      {data && (
        <div className={`dash-body${loading ? " is-refreshing" : ""}`}>
          <div className="kpis">
            <Kpi label={`Doanh thu ${words.name}`} value={data.current.revenue} format={formatPrice} order={0} hero to="/admin/revenue">
              <Change now={data.current.revenue} before={data.previous.revenue} versus={words.versus} />
              <Sparkline values={data.series.map(({ total }) => total)} />
            </Kpi>
            <Kpi label="Đơn đã giao" value={data.current.orders} order={1} to="/admin/orders">
              <Change now={data.current.orders} before={data.previous.orders} versus={words.versus} />
              <p className="kpi-note">{[
                data.current.orders > 0 && `${data.channels.counter} tại quầy, ${data.channels.web} trên web`,
                data.current.cancelled > 0 && `${data.current.cancelled} đơn đã huỷ`,
              ].filter(Boolean).join(". ") || "Không có đơn huỷ"}</p>
            </Kpi>
            <Kpi label="Trung bình mỗi đơn" value={data.current.average} format={formatPrice} order={2}>
              <Change now={data.current.average} before={data.previous.average} versus={words.versus} />
              <WaysToEat {...data.fulfillment} />
            </Kpi>
            <Kpi label="Khách ghé website" value={data.visitors.total} order={3} to="/admin/analytics">
              <p className="kpi-note">Xem {data.current.views.toLocaleString("vi-VN")} trang</p>
              <NewAndReturning {...data.visitors} />
            </Kpi>
          </div>

          <div className="dash-main">
            <ShopFloor shifts={data.shifts.today} now={data.now} />
            <LiveOrders />
          </div>

          <div className="dash-main">
            <section className="panel" aria-labelledby="bieu-do-doanh-thu">
              <header><h2 id="bieu-do-doanh-thu">Doanh thu theo {data.range === "today" ? "giờ" : "ngày"}</h2><Link to="/admin/revenue">Xem bảng số</Link></header>
              <ColumnsChart series={data.series} labels={labels} currentName={words.name} previousName={words.before} />
              <p className="panel-note">Tính các đơn đã giao, gồm đơn khách đặt trên web và đơn tạo tại quầy.</p>
            </section>
            <Todo data={data} />
          </div>

          <div className="dash-row">
            <TopItems items={data.topItems} name={words.name} />
            <section className="panel" aria-labelledby="nhip-don">
              <header><h2 id="nhip-don">Giờ đông khách</h2><span>{data.rhythm.days} ngày qua</span></header>
              <OrderRhythm {...data.rhythm} />
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

function NewAndReturning({ total, fresh, returning }) {
  if (!total) return <p className="kpi-note">Chưa đếm được khách nào trong khoảng này</p>;
  return (
    <div className="ways">
      <span aria-hidden="true">
        {returning > 0 && <i className="is-takeaway" style={{ flexGrow: returning }} />}
        {fresh > 0 && <i className="is-dine-in" style={{ flexGrow: fresh }} />}
      </span>
      <p><b className="is-takeaway">{returning} quay lại</b><b className="is-dine-in">{fresh} mới</b></p>
    </div>
  );
}

function WaysToEat({ takeaway, dineIn }) {
  const total = takeaway + dineIn;
  if (!total) return <p className="kpi-note">Chưa có đơn để chia mang đi, tại quán</p>;
  return (
    <div className="ways">
      <span aria-hidden="true">
        {takeaway > 0 && <i className="is-takeaway" style={{ flexGrow: takeaway }} />}
        {dineIn > 0 && <i className="is-dine-in" style={{ flexGrow: dineIn }} />}
      </span>
      <p><b className="is-takeaway">{takeaway} mang đi</b><b className="is-dine-in">{dineIn} tại quán</b></p>
    </div>
  );
}
