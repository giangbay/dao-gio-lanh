import { useMemo, useRef, useState } from "react";
import { productPhotos } from "../../data/productGuides.js";
import { stockPhotoOf, stockSrc } from "../../data/stockPhotos.js";
import Icon from "../common/Icon.jsx";
import { DrinkPhoto } from "../common/StockPhoto.jsx";
import { focusStyle } from "../../utils/photoFocus.js";

/**
 * Ảnh trên thẻ món: vuốt ngang, bấm mũi tên hoặc bấm vào ảnh để xem các ảnh còn lại. Bấm tên món mới mở trang món.
 * Ảnh thứ hai trở đi chỉ tải khi khách chạm hoặc rê chuột vào thẻ, nên trang menu 32 món vẫn nhẹ.
 */
export default function CardPhotos({ item, ...photo }) {
  const trackRef = useRef(null);
  const photos = useMemo(() => productPhotos(item), [item]);
  const [isOpened, setIsOpened] = useState(false);
  const [active, setActive] = useState(0);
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
            <span key={entry.url} aria-hidden="true" onClick={() => photos.length > 1 && turn(1)}>
              {index === 0 && <DrinkPhoto item={item} {...photo} />}
              {index > 0 && isOpened && (
                <img
                  style={focusStyle(entry.url)}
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
            </span>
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
