import "../../styles/counter.css";
import "../../styles/station.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../../components/Icon.jsx";
import { DrinkPhoto, StockPhoto } from "../../components/StockPhoto.jsx";
import { formatPrice } from "../../format.js";
import { getMenuCategory, MENU_CATEGORIES } from "../../menuCategories.js";
import { matcher } from "../../plainText.js";
import { flyToTicket } from "./flyToTicket.js";
import ItemSheet from "./ItemSheet.jsx";
import { useClosePopup } from "./popupContext.js";
import { usePagedWheel } from "../../usePagedWheel.js";

/** Nhóm đang xem: nhóm cuối cùng đã lên tới phần trên của vùng cuộn. Tính theo vị trí cuộn nên nhóm ngắn cũng đúng. */
function useCurrentGroup(scrollRef, groups, isGrouped) {
  const [current, setCurrent] = useState("");
  useEffect(() => {
    if (!isGrouped || groups.length === 0) return undefined;
    const root = scrollRef.current;
    let frame = 0;
    const read = () => {
      frame = 0;
      const line = root.scrollTop + root.clientHeight * 0.45;
      const sections = [...root.querySelectorAll("[data-group]")];
      setCurrent((sections.findLast((section) => section.offsetTop <= line) ?? sections[0]).dataset.group);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(read);
    };
    read();
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener("scroll", onScroll);
    };
  }, [scrollRef, groups, isGrouped]);
  return current || groups[0]?.value;
}

const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Vệt xanh sau nhóm đang xem, trượt từ nhóm này sang nhóm khác; danh sách nhóm dài thì cuộn theo. */
function useSlidingMark(listRef, current) {
  useLayoutEffect(() => {
    const list = listRef.current;
    const place = () => {
      const active = list.querySelector("[aria-current]");
      list.dataset.marked = active ? "" : "none";
      if (!active) return;
      for (const [name, value] of [["left", active.offsetLeft], ["top", active.offsetTop], ["width", active.offsetWidth], ["height", active.offsetHeight]]) {
        list.style.setProperty(`--mark-${name}`, `${value}px`);
      }
      list.scrollTo({
        left: active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2,
        top: active.offsetTop - (list.clientHeight - active.offsetHeight) / 2,
        behavior: isCalm() ? "instant" : "smooth",
      });
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(list);
    return () => resize.disconnect();
  }, [listRef, current]);
}

const photoOf = (category) => getMenuCategory(category).photo ?? "menu-ca-phe";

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

/** Bấm vào thẻ thì xem kỹ món; dấu cộng cạnh tên và giá thì thêm ngay một ly. */
function Dish({ item, order, quantity, onOpen, onAdd, onQuantity }) {
  const isSoldOut = item.status === "soldout";
  return (
    <article className={`dish${quantity ? " is-picked" : ""}${isSoldOut ? " is-soldout" : ""}`} style={{ "--i": Math.min(order, 14) }}>
      <button
        type="button"
        className="dish-main"
        aria-haspopup="dialog"
        aria-label={`Xem ${item.name}, ${isSoldOut ? "tạm hết" : formatPrice(item.price)}${quantity ? `, đã chọn ${quantity}` : ""}`}
        onClick={() => onOpen(item)}
      >
        <span className="dish-photo">
          <DrinkPhoto item={item} alt="" sizes="240px" />
          {isSoldOut && <em>Tạm hết</em>}
          {!isSoldOut && Boolean(item.bestSeller) && <em className="is-best">Bán chạy</em>}
        </span>
        <span className="dish-info">
          <strong>{item.name}</strong>
          <span className="dish-price">{formatPrice(item.price)}</span>
        </span>
      </button>
      {quantity > 0 ? (
        <span className="dish-count">
          <button type="button" aria-label={`Bớt ${item.name}`} onClick={() => onQuantity(item, quantity - 1)}><Icon name="minus" /></button>
          <b key={quantity}>{quantity}</b>
          <button type="button" aria-label={`Thêm ${item.name}`} onClick={(event) => onAdd(item, event.currentTarget)}><Icon name="plus" /></button>
        </span>
      ) : !isSoldOut && <button type="button" className="dish-plus" aria-label={`Thêm ${item.name} vào đơn`} onClick={(event) => onAdd(item, event.currentTarget)}><Icon name="plus" /></button>}
    </article>
  );
}

/**
 * Màn hình gọi món: nhóm món bên trái, món ở giữa, đơn bên phải. Mỗi nhóm là một trang, vuốt là sang nhóm kế.
 * Khung hẹp thì nhóm món thành hàng ngang, còn đơn là tờ giấy trượt từ dưới lên.
 * Khách và nhân viên dùng chung khung này, chỉ khác phần đơn (children).
 */
export default function StationLayout({ menu, loading, error, quantityOf, onAdd, onQuantity, heading, status, title, count, total, isDone, action, children, isEmbedded = false }) {
  const closePopup = useClosePopup();
  const scrollRef = useRef(null);
  const groupsRef = useRef(null);
  const countRef = useRef(null);
  const barCountRef = useRef(null);
  const foldRef = useRef(null);
  // Chỉ có tác dụng ở khung hẹp; khung rộng luôn hiện đơn.
  const [isTicketOpen, setIsTicketOpen] = useState(false);
  const [opened, setOpened] = useState(null); // món đang xem kỹ
  const hasTicket = count > 0 || isDone;
  if (isTicketOpen && !hasTicket) setIsTicketOpen(false);
  useEffect(() => {
    if (isTicketOpen) foldRef.current.focus({ preventScroll: true });
  }, [isTicketOpen]);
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
  usePagedWheel(scrollRef, !isSearching, { passThrough: isEmbedded });
  useSlidingMark(groupsRef, isSearching ? "" : `${groups.length}${current}`);

  function add(item, button) {
    const isNarrow = barCountRef.current.offsetParent !== null;
    flyToTicket(button.closest(".dish").querySelector("img"), (isNarrow ? barCountRef : countRef).current);
    onAdd(item);
  }
  const dish = (item, order) => <Dish key={item.id} item={item} order={order} quantity={quantityOf(item.id)} onOpen={setOpened} onAdd={add} onQuantity={onQuantity} />;

  /** Thêm nhiều ly một lúc từ cửa sổ xem món. */
  function addMany(item, many) {
    const before = quantityOf(item.id);
    onAdd(item);
    if (many > 1) onQuantity(item, before + many);
  }

  function goTo(value) {
    setQuery("");
    // Chờ danh sách theo nhóm hiện lại sau khi thôi tìm kiếm.
    requestAnimationFrame(() => {
      const root = scrollRef.current;
      root.scrollTo({ top: root.querySelector(`[data-group="${value}"]`)?.offsetTop ?? 0, behavior: isCalm() ? "instant" : "smooth" });
    });
  }

  function onKeyDown(event) {
    if (event.key !== "Escape" || !isTicketOpen || document.querySelector("dialog[open]")) return;
    event.stopPropagation();
    setIsTicketOpen(false);
  }

  const brand = <span className="plate">448</span>;
  // Trong khung điện thoại thì trang bên ngoài đã có tiêu đề và vùng nội dung chính.
  const [Title, Menu] = isEmbedded ? ["div", "div"] : ["h1", "main"];
  return (
    <div className="station-box" onKeyDown={onKeyDown}>
      <div className="station" data-ticket={isTicketOpen ? "open" : undefined} inert={Boolean(opened)}>
        <header className="station-head">
          <div className="station-scene" aria-hidden="true">
            {groups.map(({ value }) => <StockPhoto key={value} name={photoOf(value)} sizes="760px" alt="" loading="eager" fetchPriority="low" data-on={value === current || undefined} />)}
          </div>
          <Title className="station-title">{heading}</Title>
          <label className="search-box">
            <Icon name="search" />
            <span className="visually-hidden">Tìm món</span>
            <input type="search" placeholder="Tìm món" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <div className="station-status">{status}</div>
          {!isEmbedded && (closePopup
            ? <button className="icon-button station-leave" type="button" aria-label="Đóng màn hình gọi món" onClick={closePopup}><Icon name="close" /></button>
            : <Link className="icon-button station-leave" to="/" aria-label="Về trang chủ Cafe 448"><Icon name="home" /></Link>)}
        </header>

        <nav className="station-rail" aria-label="Nhóm món">
          {closePopup
            ? <span className="station-brand">{brand}</span>
            : <Link className="station-brand" to="/" aria-label="Về trang chủ Cafe 448">{brand}</Link>}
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

        <Menu className="station-menu" ref={scrollRef}>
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
          ) : groups.map((group, index) => {
            const next = groups[index + 1];
            return (
              <section key={group.value} data-group={group.value} aria-labelledby={`nhom-${group.value}`}>
                <div className="menu-list">
                  <h2 id={`nhom-${group.value}`}>{group.label} <small>{group.items.length} món</small></h2>
                  <div className="dishes">{group.items.map(dish)}</div>
                  {next && (
                    <button className="next-list" type="button" onClick={() => goTo(next.value)}>
                      Tiếp theo: {next.label}<Icon name="down" />
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </Menu>

        <aside className="station-ticket" aria-label={title}>
          <header>
            <h2>{title}</h2>
            <b className="station-count" ref={countRef} data-empty={count ? undefined : ""} aria-label={`${count} món`}>{count}</b>
            {action}
            {closePopup && <button className="icon-button station-close" type="button" aria-label="Đóng màn hình gọi món" onClick={closePopup}><Icon name="close" /></button>}
            <button className="icon-button station-fold" ref={foldRef} type="button" aria-label="Thu gọn đơn, xem tiếp menu" onClick={() => setIsTicketOpen(false)}><Icon name="chevron" /></button>
          </header>
          {children}
        </aside>

        <button className="station-bar" type="button" disabled={!hasTicket} aria-expanded={isTicketOpen} onClick={() => setIsTicketOpen(true)}>
          <b className="station-count" ref={barCountRef} data-empty={count ? undefined : ""}>{count}</b>
          <span>{isDone ? title : count ? "Xem đơn" : "Chưa có món nào"}</span>
          {!isDone && count > 0 && <strong key={total}>{formatPrice(total)}</strong>}
          <Icon name="up" />
        </button>
      </div>
      {opened && <ItemSheet key={opened.id} item={opened} items={menu} quantity={quantityOf(opened.id)} onAdd={addMany} onClose={() => setOpened(null)} />}
    </div>
  );
}
