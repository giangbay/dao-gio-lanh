import "../../styles/item-sheet.css";
import { useEffect, useRef, useState } from "react";
import Icon from "../../components/common/Icon.jsx";
import ProductAbout from "../../components/menu/ProductAbout.jsx";
import { formatPrice } from "../../utils/format.js";
import { productGuide, productPhotos, productTone } from "../../data/productGuides.js";
import { stockPhotoOf, stockSrc } from "../../data/stockPhotos.js";
import { focusStyle } from "../../utils/photoFocus.js";

const CLOSING = 260;

/** Xem kỹ một món ngay trên màn hình gọi món hay trang Tạo đơn: ảnh, công thức, kể về món, rồi chọn số ly và thêm vào đơn. */
export default function ItemSheet({ item, items, quantity, onAdd, onClose }) {
  const [count, setCount] = useState(1);
  const [isClosing, setIsClosing] = useState(false);
  const closeRef = useRef(null);
  const timer = useRef(0);
  const photos = productPhotos(item);
  const lead = item.description || productGuide(item)?.lead;
  const isSoldOut = item.status === "soldout";

  function close() {
    if (isClosing) return;
    setIsClosing(true);
    timer.current = window.setTimeout(onClose, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : CLOSING);
  }
  useEffect(() => {
    const back = document.activeElement;
    closeRef.current.focus({ preventScroll: true });
    return () => {
      window.clearTimeout(timer.current);
      back?.focus?.({ preventScroll: true });
    };
  }, []);

  function onKeyDown(event) {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    event.preventDefault();
    close();
  }

  return (
    <div className={`item-sheet${isClosing ? " is-closing" : ""}`} onKeyDown={onKeyDown} onPointerDown={(event) => event.target === event.currentTarget && close()}>
      <section role="dialog" aria-modal="true" aria-label={item.name} style={{ "--tone": productTone(item) }}>
        <div className="item-sheet-scroll">
          <ul className="item-sheet-photos" aria-label={`${photos.length} ảnh ${item.name}`}>
            {photos.map((photo, index) => {
              const stock = stockPhotoOf(photo.url);
              return <li key={photo.url}><img style={focusStyle(photo.url)} src={stock ? stockSrc(stock.key, 480) : photo.url} alt={photo.alt} width="480" height="600" loading={index ? "lazy" : "eager"} decoding="async" /></li>;
            })}
          </ul>
          <header>
            <div>
              <h2>{item.name}</h2>
              {item.englishName && <p lang="en">{item.englishName}</p>}
            </div>
            <strong>{formatPrice(item.price)}</strong>
          </header>
          {lead && <p className="item-sheet-lead">{lead}</p>}
          <ProductAbout item={item} items={items} />
        </div>
        <footer>
          <div className="buy-count" role="group" aria-label="Số ly">
            <button type="button" aria-label="Bớt một ly" disabled={count === 1} onClick={() => setCount(count - 1)}><Icon name="minus" /></button>
            <b key={count} aria-live="polite">{count}</b>
            <button type="button" aria-label="Thêm một ly" disabled={count === 20 || isSoldOut} onClick={() => setCount(count + 1)}><Icon name="plus" /></button>
          </div>
          <button className="button" type="button" disabled={isSoldOut} onClick={() => { onAdd(item, count); close(); }}>
            {isSoldOut ? "Tạm hết" : <>Thêm vào đơn <span>{formatPrice(item.price * count)}</span></>}
          </button>
          {quantity > 0 && <small>Trong đơn đang có {quantity}</small>}
        </footer>
        <button className="icon-button item-sheet-close" ref={closeRef} type="button" aria-label="Đóng" onClick={close}><Icon name="close" /></button>
      </section>
    </div>
  );
}
