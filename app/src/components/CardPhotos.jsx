import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getMenuItemPath } from "../menuSlug.js";
import { productPhotos } from "../productGuides.js";
import { stockPhotoOf, stockSrc } from "../stockPhotos.js";
import Icon from "./Icon.jsx";
import { DrinkPhoto } from "./StockPhoto.jsx";

/**
 * Ảnh trên thẻ món: vuốt ngang hoặc bấm mũi tên để xem các ảnh còn lại, bấm vào ảnh thì mở trang món.
 * Ảnh thứ hai trở đi chỉ tải khi khách chạm hoặc rê chuột vào thẻ, nên trang menu 32 món vẫn nhẹ.
 */
export default function CardPhotos({ item, ...photo }) {
  const trackRef = useRef(null);
  const photos = useMemo(() => productPhotos(item), [item]);
  const [isOpened, setIsOpened] = useState(false);
  const [active, setActive] = useState(0);
  const path = getMenuItemPath(item);
  const open = () => setIsOpened(true);
  // Ảnh đang trượt tới: bấm nhanh nhiều lần thì cộng dồn, không bị tính lại từ ảnh cũ.
  const heading = useRef(null);

  function turn(step) {
    const track = trackRef.current;
    const next = ((heading.current ?? active) + step + photos.length) % photos.length;
    heading.current = next;
    open();
    track.scrollTo({ left: next * track.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  function onScroll({ currentTarget: track }) {
    const at = Math.round(track.scrollLeft / track.clientWidth);
    setActive(at);
    if (at === heading.current) heading.current = null;
  }

  return (
    <>
      <div
        className="card-track"
        ref={trackRef}
        onPointerEnter={open}
        onTouchStart={open}
        onPointerDown={() => { heading.current = null; }}
        onScroll={onScroll}
      >
        {photos.map((entry, index) => {
          const stock = stockPhotoOf(entry.url);
          return (
            <Link key={entry.url} to={path} tabIndex={-1} aria-hidden="true" draggable="false">
              {index === 0 && <DrinkPhoto item={item} {...photo} />}
              {index > 0 && isOpened && (
                <img
                  src={entry.url}
                  srcSet={stock?.widths.map((width) => `${stockSrc(stock.key, width)} ${width}w`).join(", ")}
                  sizes="(max-width: 760px) 50vw, 280px"
                  alt=""
                  width="800"
                  height="1000"
                  decoding="async"
                  draggable="false"
                />
              )}
            </Link>
          );
        })}
      </div>
      {photos.length > 1 && (
        <>
          <button className="card-turn is-back" type="button" tabIndex={-1} aria-label={`Ảnh trước của ${item.name}`} onClick={() => turn(-1)}><Icon name="chevron" /></button>
          <button className="card-turn" type="button" aria-label={`Ảnh khác của ${item.name}`} onFocus={open} onClick={() => turn(1)}><Icon name="chevron" /></button>
          <span className="card-dots" aria-hidden="true">{photos.map((entry, index) => <i key={entry.url} data-active={index === active || undefined} />)}</span>
        </>
      )}
    </>
  );
}
