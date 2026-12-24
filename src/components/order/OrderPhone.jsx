import { useEffect, useRef, useState } from "react";

/**
 * Điện thoại đặt món ở trang Cách đặt món: chính là màn hình gọi món của quán đặt trong khung điện thoại,
 * nên đơn gửi từ đây là đơn thật. Mã của màn hình gọi món chỉ tải khi khách cuộn gần tới.
 */
export default function OrderPhone({ children }) {
  const ref = useRef(null);
  const [Station, setStation] = useState(null);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      import("../../pages/station/OrderStation.jsx").then(({ GuestStation }) => setStation(() => GuestStation)).catch(() => {});
    }, { rootMargin: "500px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <figure className="scene scene-order" ref={ref} aria-label="Đặt món ngay trên điện thoại này">
      <div className="phone-frame">
        <span className="phone-notch" aria-hidden="true" />
        <div className="phone-screen" data-own-cart="">{Station ? <Station isEmbedded /> : children}</div>
      </div>
    </figure>
  );
}
