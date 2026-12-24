import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { productPhotos } from "../../data/productGuides.js";
import { stockPhotoOf, stockSrc } from "../../data/stockPhotos.js";
import { focusStyle } from "../../utils/photoFocus.js";

const START = 7; // kéo quá chừng này mới tính là vuốt, để bấm vẫn là bấm
const FLING = 0.45; // điểm ảnh mỗi mili giây
const FLICK = { time: 360, length: 20 }; // vuốt nhanh và ngắn: luôn sang đúng một ảnh

/**
 * Ba ảnh của món xếp gọn trong khung: một ảnh giữa, hai ảnh kề ló ra hai bên. Cuộn tới thì bộ ảnh mở ra, rê chuột thì ló thêm một chút.
 * Ảnh bên cạnh chỉ tải khi thẻ sắp vào màn hình, nên trang menu 32 món vẫn nhẹ.
 * Vuốt ngang bằng ngón tay hoặc giữ chuột kéo thì cả quạt xoay theo; bấm ảnh bên cạnh thì ảnh đó lên trước, bấm ảnh đang ở trước thì sang ảnh kế.
 * Bấm ảnh không mở trang món: việc đó dành cho tên và phần chữ của thẻ.
 */
export default function FanPhotos({ item, loading = "lazy" }) {
  const ref = useRef(null);
  const photos = useMemo(() => productPhotos(item).slice(0, 5), [item]);
  const [front, setFront] = useState(0);
  const [isNear, setIsNear] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const drag = useRef(null);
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

  /** Quạt xoay theo tay kéo; qua nửa ảnh thì ảnh kế lên trước, hất nhanh thì sang thêm một ảnh. */
  function onPointerDown(event) {
    if (count < 2 || (event.pointerType === "mouse" && event.button !== 0)) return;
    drag.current = { id: event.pointerId, from: event.clientX, last: event.clientX, at: event.timeStamp, speed: 0, isMoving: false, hasTurned: false, begun: { x: event.clientX, at: event.timeStamp } };
  }
  function onPointerMove(event) {
    const pull = drag.current;
    if (!pull || pull.id !== event.pointerId) return;
    const fan = ref.current;
    if (!pull.isMoving) {
      if (Math.abs(event.clientX - pull.from) < START) return;
      pull.isMoving = true;
      pull.from = event.clientX;
      fan.setPointerCapture(event.pointerId);
      fan.dataset.dragging = "";
    }
    pull.speed = (event.clientX - pull.last) / Math.max(1, event.timeStamp - pull.at);
    pull.last = event.clientX;
    pull.at = event.timeStamp;
    const unit = fan.clientWidth * 0.3; // kéo chừng này là sang một ảnh
    let shift = (event.clientX - pull.from) / unit;
    if (Math.abs(shift) > 0.5) {
      const way = Math.sign(shift);
      pull.from += way * unit;
      pull.hasTurned = true;
      shift -= way;
      flushSync(() => setFront((current) => (current - way + count) % count));
    }
    fan.style.setProperty("--shift", shift.toFixed(3));
  }
  function onPointerEnd(event) {
    const pull = drag.current;
    drag.current = null;
    if (!pull?.isMoving) return;
    const fan = ref.current;
    const left = Number(fan.style.getPropertyValue("--shift"));
    const moved = pull.last - pull.begun.x;
    const isFlick = !pull.hasTurned && event.timeStamp - pull.begun.at < FLICK.time && Math.abs(moved) > FLICK.length;
    const isFling = Math.abs(pull.speed) > FLING && event.timeStamp - pull.at < 60 && left * pull.speed > 0;
    delete fan.dataset.dragging;
    fan.style.removeProperty("--shift");
    if (event.type === "pointerup" && (isFlick || isFling)) setFront((current) => (current - Math.sign(isFlick ? moved : pull.speed) + count) % count);
    // Vừa kéo xong thì cú nhả tay không tính là bấm đổi ảnh.
    const stop = (click) => { click.preventDefault(); click.stopImmediatePropagation(); };
    window.addEventListener("click", stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 60);
  }

  return (
    <ul
      className="fan"
      ref={ref}
      data-open={isOpen || undefined}
      aria-label={`${count} ảnh ${item.name}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      {photos.map((photo, index) => {
        const place = ((index - front + count + half) % count) - half; // 0 là ảnh ở trước, âm là bên trái
        const stock = stockPhotoOf(photo.url);
        return (
          <li key={photo.url} style={{ "--place": place, "--away": Math.abs(place) }} data-shown={Math.abs(place) < 2 || undefined} data-morph={place === 0 ? "" : undefined}>
            {(place === 0 || isNear) && <img
              style={focusStyle(photo.url)}
              src={stock ? stockSrc(stock.key, 480) : photo.url}
              alt={place === 0 ? photo.alt : ""}
              width="480"
              height="600"
              loading={loading}
              decoding="async"
              draggable="false"
            />}
            {count > 1 && <button
              type="button"
              aria-label={place === 0 ? `Xem ảnh kế của ${item.name}` : `Đưa ảnh ${index + 1} của ${item.name} lên trước`}
              onClick={() => setFront(place === 0 ? (index + 1) % count : index)}
            />}
          </li>
        );
      })}
    </ul>
  );
}
