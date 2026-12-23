import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getMenuItemPath } from "../menuSlug.js";
import { productPhotos } from "../productGuides.js";
import { stockPhotoOf, stockSrc } from "../stockPhotos.js";

const SWIPE = 26;

/**
 * Ảnh của món xoè như quạt bài. Cuộn tới thì bộ ảnh mở ra, rê chuột thì xoè rộng hơn.
 * Ảnh bên cạnh chỉ tải khi thẻ sắp vào màn hình, nên trang menu 32 món vẫn nhẹ.
 * Bấm ảnh bên cạnh (hoặc vuốt ngang) để đưa ảnh đó lên trước, bấm ảnh đang ở trước thì mở trang món.
 */
export default function FanPhotos({ item, loading = "lazy" }) {
  const ref = useRef(null);
  const photos = useMemo(() => productPhotos(item).slice(0, 5), [item]);
  const [front, setFront] = useState(0);
  const [isNear, setIsNear] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const from = useRef(null);
  const count = photos.length;
  const half = Math.floor((count - 1) / 2);

  useEffect(() => {
    const root = ref.current.closest(".app-main");
    const once = (show, options) => {
      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        show(true);
        observer.disconnect();
      }, { root, ...options });
      observer.observe(ref.current);
      return observer;
    };
    const observers = [once(setIsNear, { rootMargin: "350px 0px" }), once(setIsOpen, { threshold: 0.4 })];
    return () => observers.forEach((observer) => observer.disconnect());
  }, []);

  const turn = (step) => setFront((current) => (current + step + count) % count);
  function onPointerUp(event) {
    const moved = from.current === null ? 0 : event.clientX - from.current;
    from.current = null;
    if (Math.abs(moved) > SWIPE) turn(moved > 0 ? -1 : 1);
  }

  return (
    <ul
      className="fan"
      ref={ref}
      data-open={isOpen || undefined}
      data-even={count % 2 === 0 || undefined}
      aria-label={`${count} ảnh ${item.name}`}
      onPointerDown={(event) => { from.current = event.clientX; }}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { from.current = null; }}
    >
      {photos.map((photo, index) => {
        const place = ((index - front + count + half) % count) - half; // 0 là ảnh ở trước, âm là bên trái
        const stock = stockPhotoOf(photo.url);
        return (
          <li key={photo.url} style={{ "--place": place, "--away": Math.abs(place) }} data-morph={place === 0 ? "" : undefined}>
            {(place === 0 || isNear) && <img
              src={stock ? stockSrc(stock.key, 480) : photo.url}
              alt={place === 0 ? photo.alt : ""}
              width="480"
              height="600"
              loading={loading}
              decoding="async"
              draggable="false"
            />}
            {place === 0
              ? <Link to={getMenuItemPath(item)} tabIndex={-1} aria-hidden="true" draggable="false" />
              : <button type="button" aria-label={`Đưa ảnh ${index + 1} của ${item.name} lên trước`} onClick={() => setFront(index)} />}
          </li>
        );
      })}
    </ul>
  );
}
