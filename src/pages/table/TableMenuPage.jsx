// Tờ thực đơn trên bàn: khách quét mã là thấy ngay món và giá, bấm dấu cộng để gọi. Không có đầu trang hay ảnh lớn để mở thật nhanh.
import "../../styles/table-menu.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useApiResource } from "../../api.js";
import Icon from "../../components/common/Icon.jsx";
import ResourceStatus from "../../components/common/ResourceStatus.jsx";
import { DrinkPhoto } from "../../components/common/StockPhoto.jsx";
import Drawer from "../../components/layout/Drawer.jsx";
import CustomerCart from "../../components/order/CustomerCart.jsx";
import { useOrder } from "../../context/OrderContext.jsx";
import { useSite } from "../../context/SiteContext.jsx";
import { PHONE, PHONE_TEL, TOPPING_NOTE } from "../../data/cafe.js";
import { useScrollSpy } from "../../hooks/useScrollSpy.js";
import { BEVERAGE_CATEGORIES } from "../../menuCategories.js";
import { formatPrice } from "../../utils/format.js";
import { tableTitle } from "../../utils/tableLabel.js";

const STATUS = {
  pending: "quán đã nhận", preparing: "quán đang làm", ready: "món xong rồi", completed: "đã xong", cancelled: "đã huỷ",
};

function Dish({ item, count, onAdd, onChange, canOrder }) {
  const isSoldOut = item.status === "soldout";
  return (
    <li className={`tb-dish${isSoldOut ? " is-soldout" : ""}${count > 0 ? " is-picked" : ""}`}>
      <DrinkPhoto item={item} sizes="72px" alt="" />
      <p>
        <strong>{item.name}</strong>
        {Boolean(item.bestSeller) && !isSoldOut && <small>Bán chạy</small>}
        <b>{isSoldOut ? "Tạm hết" : formatPrice(item.price)}</b>
      </p>
      {canOrder && !isSoldOut && (count > 0 ? (
        <span className="tb-count">
          <button type="button" aria-label={`Bớt một ${item.name}`} onClick={() => onChange(item.id, count - 1)}>−</button>
          <output aria-label={`${count} ${item.name}`}>{count}</output>
          <button type="button" aria-label={`Thêm một ${item.name}`} disabled={count >= 20} onClick={() => onChange(item.id, count + 1)}>+</button>
        </span>
      ) : (
        <button type="button" className="tb-add" aria-label={`Gọi ${item.name}`} onClick={() => onAdd(item)}><Icon name="plus" /></button>
      ))}
    </li>
  );
}

export default function TableMenuPage() {
  const { data: items, loading, error } = useApiResource("/menu");
  const { isKnown, orderingOpen, orderingMessage } = useSite();
  const { addToOrder, table, tableProblem, cart, cartCount } = useOrder();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const page = useRef(null);
  const groups = useMemo(
    () => BEVERAGE_CATEGORIES.map((category) => ({ ...category, items: items.filter((item) => item.category === category.value) })).filter((group) => group.items.length > 0),
    [items],
  );
  const current = useScrollSpy(groups.map(({ slug }) => `ban-${slug}`), { rootRef: page, line: 0.3 }) || `ban-${groups[0]?.slug}`;
  const counts = new Map(cart.items.map((item) => [item.id, item.quantity]));
  const canOrder = !isKnown || orderingOpen;
  const hasSomething = cartCount > 0 || Boolean(cart.result);

  useEffect(() => { if (!hasSomething) setIsCartOpen(false); }, [hasSomething]);
  // Thanh nhóm món trượt theo phần đang xem, để nhóm đang sáng luôn nằm trong tầm mắt.
  useEffect(() => {
    const bar = page.current?.querySelector(".tb-groups");
    const chip = bar?.querySelector('[aria-current="true"]');
    if (chip) bar.scrollTo({ left: chip.offsetLeft - 60, behavior: "smooth" });
  }, [current]);

  function jump(event, id) {
    event.preventDefault();
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  }

  return (
    <main className="tb" ref={page}>
      <header className="tb-head">
        <p className="tb-brand">Cafe <span className="plate">448</span></p>
        <h1>{table ? tableTitle(table.name) : "Thực đơn"}</h1>
        <p>{table ? "Bấm dấu cộng để gọi món. Quán mang ra bàn, bạn trả tiền ở quầy." : "Bạn quét mã trên bàn để quán biết mang món ra đâu nhé."}</p>
      </header>

      {tableProblem && <p className="tb-notice" role="status">{tableProblem}</p>}
      {isKnown && !orderingOpen && <p className="tb-notice" role="status">{orderingMessage}</p>}
      <ResourceStatus loading={loading} error={error} />

      {groups.length > 0 && (
        <nav className="tb-groups" aria-label="Nhóm món">
          {groups.map(({ slug, label }) => <a key={slug} href={`#ban-${slug}`} aria-current={current === `ban-${slug}` ? "true" : undefined} onClick={(event) => jump(event, `ban-${slug}`)}>{label}</a>)}
        </nav>
      )}
      {groups.map((group) => (
        <section key={group.slug} id={`ban-${group.slug}`} className="tb-group" aria-labelledby={`ten-${group.slug}`}>
          <h2 id={`ten-${group.slug}`}>{group.label} <span>{group.items.length} món</span></h2>
          <ul>
            {group.items.map((item) => (
              <Dish key={item.id} item={item} count={counts.get(item.id) ?? 0} canOrder={canOrder} onAdd={addToOrder} onChange={cart.updateQuantity} />
            ))}
          </ul>
        </section>
      ))}

      {groups.length > 0 && (
        <footer className="tb-foot">
          <p>{TOPPING_NOTE}. Cần dặn gì, bạn ghi trong đơn.</p>
          <p>Gọi nhân viên: <a href={`tel:${PHONE_TEL}`}>{PHONE}</a></p>
          <p><Link to="/menu">Xem ảnh lớn và công thức từng món</Link></p>
        </footer>
      )}

      {hasSomething && (
        <div className="tb-bar">
          <button type="button" className={cart.result?.status === "ready" ? "is-ready" : ""} onClick={() => setIsCartOpen(true)}>
            {cartCount > 0
              ? <><span className="tb-bar-count">{cartCount}</span><span>Xem đơn và gọi món</span><b>{formatPrice(cart.total)}</b></>
              : <><Icon name="check" /><span>Đơn #{cart.result.id}: {STATUS[cart.result.status] ?? "đã gửi"}</span><b>{formatPrice(cart.result.total)}</b></>}
          </button>
        </div>
      )}
      {isCartOpen && hasSomething && (
        <Drawer className="cart" title={cart.result ? `Đơn #${cart.result.id}` : table ? `Đơn của ${tableTitle(table.name).toLowerCase()}` : "Đơn của bạn"} onClose={() => setIsCartOpen(false)}>
          <CustomerCart onMore={() => setIsCartOpen(false)} />
        </Drawer>
      )}
    </main>
  );
}
