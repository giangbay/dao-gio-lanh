import { useEffect, useRef, useState } from "react";
import Icon from "../common/Icon.jsx";

/**
 * Điện thoại đặt món ở trang Cách đặt món: chính là màn hình gọi món của quán đặt trong khung điện thoại,
 * nên đơn gửi từ đây là đơn thật. Mã của màn hình gọi món chỉ tải khi khách cuộn gần tới.
 *
 * Menu bên trong cũng cuộn được, nên lúc đầu khung chỉ để xem: vuốt hay lăn chuột qua đây thì trang vẫn cuộn.
 * Bấm vào mới dùng; bấm ra ngoài hoặc cuộn đi chỗ khác thì khung nghỉ lại.
 */
export default function OrderPhone({ children }) {
  const ref = useRef(null);
  const screen = useRef(null);
  const [Station, setStation] = useState(null);
  const [isOn, setIsOn] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      import("../../pages/station/OrderStation.jsx").then(({ GuestStation }) => setStation(() => GuestStation)).catch(() => {});
    }, { rootMargin: "500px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isOn) return undefined;
    const rest = (event) => { if (!screen.current.contains(event.target) && !event.target.closest?.("dialog")) setIsOn(false); };
    const away = new IntersectionObserver(([entry]) => { if (entry.intersectionRatio < 0.3) setIsOn(false); }, { threshold: [0, 0.3] });
    document.addEventListener("pointerdown", rest);
    away.observe(screen.current);
    return () => {
      document.removeEventListener("pointerdown", rest);
      away.disconnect();
    };
  }, [isOn]);

  return (
    <figure className="scene scene-order" ref={ref} aria-label="Đặt món ngay trên điện thoại này">
      <div className="phone-frame">
        <span className="phone-notch" aria-hidden="true" />
        <div className="phone-screen" data-own-cart="" data-on={isOn || undefined} ref={screen}>
          <div className="phone-live" inert={Boolean(Station) && !isOn}>{Station ? <Station isEmbedded /> : children}</div>
          {Station && !isOn && <button className="phone-wake" type="button" onClick={() => setIsOn(true)}><span><Icon name="cup" />Chạm để chọn món</span></button>}
        </div>
      </div>
    </figure>
  );
}
