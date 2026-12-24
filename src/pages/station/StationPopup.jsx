import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import { opener } from "../../hooks/stationPopup.js";
import Garland from "./Garland.jsx";
import OrderStation from "./OrderStation.jsx";
import { PopupContext } from "./popupContext.js";

const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Khung hình lúc cửa sổ còn nằm gọn trong nút Đặt món; nút không còn trên trang thì chỉ trồi nhẹ lên. */
function atOpener(panel) {
  const from = opener.element?.isConnected && opener.element.getBoundingClientRect();
  if (!from?.width) return { transform: "translateY(36px) scale(0.97)", opacity: 0 };
  const to = panel.getBoundingClientRect();
  return {
    transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
    opacity: 1,
  };
}

/** Màn hình gọi món nằm trên trang đang xem: cửa sổ nổi trên máy tính, trọn màn hình trên máy tính bảng. */
export default function StationPopup({ isOpen, onClose, onClosed }) {
  const ref = useRef(null);
  const panelRef = useRef(null);
  const coverRef = useRef(null);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const panel = panelRef.current;
    panel.focus({ preventScroll: true });
    if (isCalm()) return;
    panel.animate([atOpener(panel), { transform: "none", opacity: 1 }], { duration: 560, easing: "cubic-bezier(0.2, 0.9, 0.24, 1)" });
    coverRef.current.animate([{ opacity: 1 }, { opacity: 1, offset: 0.12 }, { opacity: 0, offset: 0.62 }, { opacity: 0 }], { duration: 560 });
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) return undefined;
    const finish = () => {
      if (opener.element?.isConnected) opener.element.focus({ preventScroll: true });
      onClosed();
    };
    if (isCalm()) {
      finish();
      return undefined;
    }
    const panel = panelRef.current;
    const options = { duration: 340, easing: "cubic-bezier(0.5, 0, 0.7, 0.4)", fill: "forwards" };
    const flight = panel.animate([{ transform: "none", opacity: 1 }, atOpener(panel)], options);
    const cover = coverRef.current.animate([{ opacity: 0 }, { opacity: 1, offset: 0.7 }, { opacity: 1 }], options);
    flight.onfinish = finish;
    return () => {
      flight.onfinish = null;
      flight.cancel();
      cover.cancel();
    };
  }, [isOpen, onClosed]);

  const onKeyDown = useEffectEvent((event) => {
    // Phím Esc đóng ngăn hoá đơn hoặc xoá ô tìm trước, rồi mới tới cửa sổ này.
    if (event.key !== "Escape" || document.querySelector("dialog[open]") || event.target.value) return;
    onClose();
  });
  useEffect(() => {
    if (!isOpen) return undefined;
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  return (
    <div
      className="station-pop"
      data-state={isOpen ? "open" : "closing"}
      ref={ref}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <Garland />
      <div className="station-pop-panel" ref={panelRef} role="dialog" aria-modal="true" aria-label="Màn hình gọi món" tabIndex={-1}>
        <PopupContext.Provider value={onClose}><OrderStation /></PopupContext.Provider>
        <div className="station-pop-cover" ref={coverRef} aria-hidden="true" />
      </div>
    </div>
  );
}
