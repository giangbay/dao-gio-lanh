import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const near = (value) => Math.max(-1, Math.min(1, value));

/**
 * Các ngày trong tuần. Màn hình hẹp: vuốt từng ngày, ô xanh trên thanh ngày trượt theo ngón tay.
 * Màn hình rộng: CSS bày cả tuần ra cùng lúc và ẩn thanh ngày.
 * Mỗi thẻ con nhận biến --away: 0 khi đang ở giữa, dần tới -1 hoặc 1 khi trôi sang hai bên.
 */
export default function DayCarousel({ days, start, label, children }) {
  const trackRef = useRef(null);
  const railRef = useRef(null);
  const activeRef = useRef(start);
  const [active, setActive] = useState(start);

  const getStep = () => {
    const [first, second] = trackRef.current.children;
    return second.offsetLeft - first.offsetLeft;
  };

  const paint = useCallback(() => {
    const track = trackRef.current;
    const position = track.scrollLeft / getStep();
    Array.from(track.children).forEach((day, index) => day.style.setProperty("--away", near(index - position).toFixed(3)));
    railRef.current.style.setProperty("--at", Math.max(0, Math.min(days.length - 1, position)).toFixed(3));
    activeRef.current = Math.round(position);
    setActive(activeRef.current);
  }, [days.length]);

  // Mở ra là thấy hôm nay; xoay máy hay đổi cỡ cửa sổ thì vẫn ở đúng ngày đang xem.
  useLayoutEffect(() => {
    const track = trackRef.current;
    let width = 0;
    const place = () => {
      if (track.clientWidth === width) return; // Chỉ cao thêm vì mở ô ghi chú thì không cuộn lại.
      width = track.clientWidth;
      const isWholeWeek = track.scrollWidth <= track.clientWidth + 1;
      if (isWholeWeek) return;
      track.scrollTo({ left: activeRef.current * getStep(), behavior: "instant" });
      paint();
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(track);
    return () => observer.disconnect();
  }, [paint]);

  useEffect(() => {
    const track = trackRef.current;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(paint);
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      track.removeEventListener("scroll", onScroll);
    };
  }, [paint]);

  function goTo(index) {
    const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    trackRef.current.scrollTo({ left: index * getStep(), behavior: isCalm ? "instant" : "smooth" });
  }

  return (
    <div className="day-carousel">
      <div className="day-rail" ref={railRef} role="group" aria-label="Chọn ngày">
        {days.map((day, index) => (
          <button
            key={day.key}
            type="button"
            className={day.isPast ? "is-past" : undefined}
            aria-pressed={index === active}
            aria-current={day.isToday ? "date" : undefined}
            aria-label={day.label}
            onClick={() => goTo(index)}
          >
            <small>{day.short}</small>
            <b>{day.number}</b>
            {day.mark && <i className={`is-${day.mark}`} />}
          </button>
        ))}
      </div>
      <div className="day-track" ref={trackRef} role="region" aria-label={label} tabIndex={0}>
        {children}
      </div>
    </div>
  );
}
