import "../../styles/counter.css";
import "../../styles/station.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../../components/Icon.jsx";
import { DrinkPhoto, StockPhoto } from "../../components/StockPhoto.jsx";
import { formatPrice } from "../../format.js";
import { isShopCategory, MENU_CATEGORIES } from "../../menuCategories.js";
import { matcher } from "../../plainText.js";
import { flyToTicket } from "./flyToTicket.js";
import { useClosePopup } from "./popupContext.js";

/** Nhóm đang nằm ở đầu vùng cuộn, để cột nhóm sáng đúng chỗ khi vuốt menu. */
function useCurrentGroup(scrollRef, groups, isGrouped) {
  const [current, setCurrent] = useState("");
  useEffect(() => {
    if (!isGrouped || groups.length === 0) return undefined;
    const root = scrollRef.current;
    const observer = new IntersectionObserver(
      (entries) => entries.forEach(({ isIntersecting, target }) => isIntersecting && setCurrent(target.dataset.group)),
      { root, rootMargin: "-18% 0px -72% 0px" },
    );
    root.querySelectorAll("[data-group]").forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [scrollRef, groups, isGrouped]);
  return current || groups[0]?.value;
}

/** Vệt xanh sau nhóm đang xem, trượt từ nhóm này sang nhóm khác thay vì nhảy. */
function useSlidingMark(listRef, current) {
  useLayoutEffect(() => {
    const list = listRef.current;
    const place = () => {
      const active = list.querySelector("[aria-current]");
      list.style.setProperty("--mark-top", `${active?.offsetTop ?? 0}px`);
      list.style.setProperty("--mark-height", `${active?.offsetHeight ?? 0}px`);
      list.dataset.marked = active ? "" : "none";
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(list);
    return () => resize.disconnect();
  }, [listRef, current]);
}

const photoOf = (category) => (isShopCategory(category) ? "nhom-coffee" : `nhom-${category}`);

function FullscreenButton() {
  const [isFull, setIsFull] = useState(false);
  useEffect(() => {
    const update = () => setIsFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  if (!document.fullscreenEnabled || window.matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches && !isFull) return null;
  return (
    <button type="button" className="station-rail-tool" onClick={() => (isFull ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>
      <Icon name={isFull ? "shrink" : "expand"} />{isFull ? "Thu nhỏ" : "Toàn màn"}
    </button>
  );
}

function Dish({ item, order, quantity, onAdd, onQuantity }) {
  const isSoldOut = item.status === "soldout";
  return (
    <article className={`dish${quantity ? " is-picked" : ""}${isSoldOut ? " is-soldout" : ""}`} style={{ "--i": Math.min(order, 14) }}>
      <button
        type="button"
        className="dish-main"
        disabled={isSoldOut}
        aria-label={`${item.name}, ${isSoldOut ? "tạm hết" : formatPrice(item.price)}${quantity ? `, đã chọn ${quantity}` : ""}`}
        onClick={(event) => onAdd(item, event.currentTarget)}
      >
        <span className="dish-photo">
          <DrinkPhoto item={item} alt="" sizes="240px" />
          {isSoldOut && <em>Tạm hết</em>}
          {!isSoldOut && Boolean(item.bestSeller) && <em className="is-best">Bán chạy</em>}
        </span>
        <strong>{item.name}</strong>
        <span className="dish-price">{formatPrice(item.price)}</span>
      </button>
      {quantity > 0 ? (
        <span className="dish-count">
          <button type="button" aria-label={`Bớt ${item.name}`} onClick={() => onQuantity(item, quantity - 1)}><Icon name="minus" /></button>
          <b key={quantity}>{quantity}</b>
          <button type="button" aria-label={`Thêm ${item.name}`} onClick={(event) => onAdd(item, event.currentTarget)}><Icon name="plus" /></button>
        </span>
      ) : !isSoldOut && <span className="dish-plus" aria-hidden="true"><Icon name="plus" /></span>}
    </article>
  );
}

/**
 * Màn hình gọi món cho máy tính bảng: nhóm món bên trái, món ở giữa, đơn bên phải.
 * Khách và nhân viên dùng chung khung này, chỉ khác phần đơn (children).
 */
export default function StationLayout({ menu, loading, error, quantityOf, onAdd, onQuantity, heading, status, title, count, action, children }) {
  const closePopup = useClosePopup();
  const scrollRef = useRef(null);
  const groupsRef = useRef(null);
  const countRef = useRef(null);
  const [query, setQuery] = useState("");
  const groups = useMemo(
    () => MENU_CATEGORIES.map((category) => ({ ...category, items: menu.filter((item) => item.category === category.value) })).filter(({ items }) => items.length > 0),
    [menu],
  );
  const isSearching = Boolean(query.trim());
  const found = useMemo(() => {
    const matches = matcher(query);
    return menu.filter((item) => matches(`${item.name} ${item.englishName}`));
  }, [menu, query]);
  const current = useCurrentGroup(scrollRef, groups, !isSearching);
  useSlidingMark(groupsRef, isSearching ? "" : `${groups.length}${current}`);

  function add(item, button) {
    flyToTicket(button.closest(".dish").querySelector("img"), countRef.current);
    onAdd(item);
  }
  const dish = (item, order) => <Dish key={item.id} item={item} order={order} quantity={quantityOf(item.id)} onAdd={add} onQuantity={onQuantity} />;

  function goTo(value) {
    setQuery("");
    // Chờ danh sách theo nhóm hiện lại sau khi thôi tìm kiếm.
    requestAnimationFrame(() => {
      const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      scrollRef.current.querySelector(`[data-group="${value}"]`)?.scrollIntoView({ block: "start", behavior: isCalm ? "instant" : "smooth" });
    });
  }

  return (
    <div className="station-box">
      <div className="station">
        <nav className="station-rail" aria-label="Nhóm món">
          {closePopup
            ? <span className="station-brand"><span className="plate">448</span></span>
            : <Link className="station-brand" to="/" aria-label="Về trang chủ Cafe 448"><span className="plate">448</span></Link>}
          <div className="station-groups" ref={groupsRef}>
            {groups.map((group, index) => (
              <button key={group.value} type="button" style={{ "--i": index }} aria-current={!isSearching && current === group.value ? "true" : undefined} onClick={() => goTo(group.value)}>
                <StockPhoto name={photoOf(group.value)} sizes="64px" alt="" loading="eager" />
                {group.label}
              </button>
            ))}
          </div>
          <FullscreenButton />
        </nav>

        <main className="station-menu" ref={scrollRef}>
          <header className="station-head">
            <div className="station-scene" aria-hidden="true">
              {groups.map(({ value }) => <StockPhoto key={value} name={photoOf(value)} sizes="760px" alt="" loading="eager" fetchPriority="low" data-on={value === current || undefined} />)}
            </div>
            <h1>{heading}</h1>
            <label className="search-box">
              <Icon name="search" />
              <span className="visually-hidden">Tìm món</span>
              <input type="search" placeholder="Tìm món" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <div className="station-status">{status}</div>
          </header>
          {error && <p className="form-message form-message-error" role="alert">{error}</p>}
          {loading && (
            <div className="dishes" role="status" aria-label="Đang mở menu">
              {Array.from({ length: 10 }, (_, index) => <span key={index} className="dish-waiting" />)}
            </div>
          )}
          {isSearching ? (
            <>
              <p className="station-found" aria-live="polite">{found.length ? `${found.length} món khớp với “${query.trim()}”` : `Chưa có món nào khớp với “${query.trim()}”.`}</p>
              <div className="dishes">{found.map(dish)}</div>
            </>
          ) : groups.map((group) => (
            <section key={group.value} data-group={group.value} aria-labelledby={`nhom-${group.value}`}>
              <h2 id={`nhom-${group.value}`}>{group.label} <small>{group.items.length} món</small></h2>
              <div className="dishes">{group.items.map(dish)}</div>
            </section>
          ))}
        </main>

        <aside className="station-ticket" aria-label={title}>
          <header>
            <h2>{title}</h2>
            <b className="station-count" ref={countRef} data-empty={count ? undefined : ""} aria-label={`${count} món`}>{count}</b>
            {action}
            {closePopup && <button className="icon-button station-close" type="button" aria-label="Đóng màn hình gọi món" onClick={closePopup}><Icon name="close" /></button>}
          </header>
          {children}
        </aside>
      </div>
    </div>
  );
}
