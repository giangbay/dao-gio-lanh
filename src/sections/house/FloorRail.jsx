import { useEffect, useRef, useState } from "react";
import Icon from "../../components/common/Icon.jsx";
import { DollMark } from "../../components/menu/Vessel.jsx";
import { walkTo } from "./Street.jsx";

// mark: chữ hay hình thay cho tên tầng khi lề màn hình hẹp.
const FLOORS = [
  { name: "Vỉa hè", mark: <Icon name="door" /> },
  { name: "Tầng 1", mark: "1" },
  { name: "Cầu thang", mark: <Icon name="stairs" /> },
  { name: "Tầng 2", mark: "2" },
  { name: "Ban công", mark: <Icon name="sunrise" /> },
];

/** Thang tầng ở mép trái màn hình máy tính: con lật đật đi theo chỗ khách đang đứng, bấm tên tầng là tới. */
export default function FloorRail() {
  const railRef = useRef(null);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const rail = railRef.current;
    const main = rail.closest(".app-main");
    let frame = 0;
    const read = () => {
      frame = 0;
      const rooms = [...main.querySelectorAll("[data-floor]")];
      const line = main.clientHeight * 0.45;
      const tops = rooms.map((room) => room.getBoundingClientRect().top - main.getBoundingClientRect().top);
      const isEnd = main.scrollTop + main.clientHeight >= main.scrollHeight - 4;
      const now = isEnd ? rooms.length - 1 : Math.max(0, tops.findLastIndex((top) => top <= line));
      // Phòng đầu tính từ lúc bắt đầu cuộn, nên vừa mở trang thì lật đật đứng đúng ô Vỉa hè.
      const start = now === 0 ? 0 : line;
      const along = isEnd ? 0 : Math.min(1, Math.max(0, (start - tops[now]) / (rooms[now].offsetHeight - line + start)));
      rail.style.setProperty("--walk", (now + (now === rooms.length - 1 ? 0 : along)).toFixed(3));
      setAt(now);
    };
    const ask = () => { frame ||= requestAnimationFrame(read); };
    main.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    read();
    return () => {
      cancelAnimationFrame(frame);
      main.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
    };
  }, []);

  function go(index) {
    const main = railRef.current.closest(".app-main");
    walkTo(main, main.querySelectorAll("[data-floor]")[index]);
  }

  return (
    <nav className="floor-rail" ref={railRef} aria-label="Các tầng của quán">
      <ol>
        {FLOORS.map(({ name, mark }, index) => (
          <li key={name}><button type="button" aria-current={at === index ? "true" : undefined} onClick={() => go(index)}><i aria-hidden="true">{mark}</i><span>{name}</span></button></li>
        ))}
      </ol>
      <DollMark />
    </nav>
  );
}
