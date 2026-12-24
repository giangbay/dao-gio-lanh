import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchApi } from "../../api.js";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import { formatPrice } from "../../utils/format.js";
import { plain } from "../../utils/plainText.js";
import { QUICK_ACTIONS } from "../../data/workNav.js";
import Icon from "../common/Icon.jsx";
import { focusStyle } from "../../utils/photoFocus.js";


/** Ô tìm nhanh (Ctrl K): gõ vài chữ để mở trang, tìm món hoặc tìm đơn theo tên, số điện thoại. */
export default function CommandPalette({ groups, isAdmin, onClose }) {
  const dialogRef = useRef(null);
  const listRef = useRef(null);
  const navigate = useNavigate();
  const { orders } = useStaffOrders();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [products, setProducts] = useState([]);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    if (isAdmin) fetchApi("/admin/menu").then(setProducts).catch(() => {});
  }, [isAdmin]);

  const results = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    const matches = (text) => words.every((word) => plain(text).includes(word));
    const pages = [...(isAdmin ? QUICK_ACTIONS : []), ...groups.flatMap(({ links }) => links)]
      .map((link) => ({ key: link.to + link.label, ...link }));
    if (words.length === 0) return pages.slice(0, 9);
    return [
      ...pages.filter(({ label }) => matches(label)),
      ...products.filter(({ name, englishName }) => matches(`${name} ${englishName}`)).slice(0, 6).map((item) => ({
        key: `mon-${item.id}`, to: `/admin/menu?edit=${item.id}`, label: item.name, note: formatPrice(item.price), image: item.image,
      })),
      ...orders.filter((order) => matches(`#${order.id} ${order.customerName} ${order.customerPhone}`)).slice(0, 5).map((order) => ({
        key: `don-${order.id}`, to: `${isAdmin ? "/admin/orders" : "/orders"}#don-${order.id}`, label: `Đơn #${order.id}, ${order.customerName}`, note: formatPrice(order.total), icon: "orders",
      })),
    ].slice(0, 12);
  }, [query, groups, isAdmin, products, orders]);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function open(result) {
    if (!result) return;
    onClose();
    navigate(result.to);
  }

  function handleKey(event) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      setActive((current) => (current + step + results.length) % Math.max(1, results.length));
    } else if (event.key === "Enter") {
      event.preventDefault();
      open(results[active]);
    }
  }

  return (
    <dialog
      className="palette"
      ref={dialogRef}
      aria-label="Tìm nhanh"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <label>
        <Icon name="search" />
        <span className="visually-hidden">Tìm trang, món hoặc đơn</span>
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={results[active] ? `palette-${active}` : undefined}
          placeholder="Tìm trang, món hoặc đơn"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKey}
        />
      </label>
      <ul id="palette-list" role="listbox" ref={listRef}>
        {results.map((result, index) => (
          <li
            key={result.key}
            id={`palette-${index}`}
            role="option"
            aria-selected={index === active}
            onMouseMove={() => setActive(index)}
            onClick={() => open(result)}
          >
            {result.image ? <img style={focusStyle(result.image)} src={result.image} alt="" /> : <Icon name={result.icon} />}
            <span>{result.label}</span>
            {result.note && <small>{result.note}</small>}
          </li>
        ))}
        {results.length === 0 && <li className="palette-empty">Không tìm thấy gì khớp với “{query}”.</li>}
      </ul>
    </dialog>
  );
}
