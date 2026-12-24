import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { glideTo, glideToElement, mainScroller } from "../../hooks/scroll.js";
import Icon from "../common/Icon.jsx";

const HIDDEN = { isDeep: false, isRising: false, hasNext: false };
const READ_ON = "#doc-tiep"; // phần Đọc tiếp ở cuối bài viết
const REST = 2200; // dừng tay chừng này mili giây thì nút cất đi, không nằm đè lên chỗ đang đọc

/** Khung 3D đang chiếm đáy màn hình: nút điều khiển của nó nằm ở đó, các nút khác phải nhường chỗ. */
function isTourAtBottom(main) {
  const stage = main.querySelector("#tham-quan-3d .tour-stage")?.getBoundingClientRect();
  const bottom = main.getBoundingClientRect().bottom;
  return Boolean(stage) && stage.top < bottom - 90 && stage.bottom > bottom - 90;
}

/** Bài viết trên màn hình rộng cuộn trong khung riêng, nên quãng đã đi tính cả hai. */
const depthOf = (main) => main.scrollTop + (main.querySelector("[data-scroll-box]")?.scrollTop ?? 0);

/** Nút tròn về đầu trang, chỉ hiện khi đã đi xa. Trang đọc bài có thêm nút sang phần Đọc tiếp, khỏi cuộn hết bài. */
export default function PageDock() {
  const { pathname } = useLocation();
  const [view, setView] = useState(HIDDEN);

  useEffect(() => {
    const main = mainScroller();
    let frame = 0;
    let rest = 0;
    let last = depthOf(main);
    let isRising = false;
    const read = () => {
      frame = 0;
      const depth = depthOf(main);
      const isEnd = main.scrollTop + main.clientHeight >= main.scrollHeight - 4;
      if (Math.abs(depth - last) > 6) {
        isRising = depth < last;
        last = depth;
        window.clearTimeout(rest);
        if (isRising) rest = window.setTimeout(() => { isRising = false; ask(); }, REST);
      }
      const isTour = isTourAtBottom(main);
      // Nút giỏ nổi cũng cất đi khi khung 3D chiếm đáy màn hình (styles/tour.css); đầu trang vẫn có nút giỏ.
      main.toggleAttribute("data-tour-full", isTour);
      const more = main.querySelector(READ_ON);
      const next = isTour ? HIDDEN : {
        isDeep: depth > main.clientHeight * 0.9,
        isRising: isRising || isEnd,
        hasNext: Boolean(more) && depth > 160 && more.getBoundingClientRect().top > main.getBoundingClientRect().top + main.clientHeight * 0.7,
      };
      setView((current) => (Object.keys(next).every((key) => current[key] === next[key]) ? current : next));
    };
    const ask = () => { frame ||= requestAnimationFrame(read); };
    const changes = new MutationObserver(ask);
    changes.observe(main, { childList: true, subtree: true });
    document.addEventListener("scroll", ask, { passive: true, capture: true });
    window.addEventListener("resize", ask);
    ask();
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(rest);
      changes.disconnect();
      document.removeEventListener("scroll", ask, { capture: true });
      window.removeEventListener("resize", ask);
    };
  }, [pathname]);

  function toTop() {
    const main = mainScroller();
    main.querySelectorAll("[data-scroll-box]").forEach((box) => glideTo(box, 0, 600));
    glideTo(main, 0, 800);
  }

  return (
    <nav className="page-dock" data-rising={view.isRising || undefined} aria-label="Đi nhanh trong trang">
      {view.isDeep && <button className="dock-top" type="button" aria-label="Về đầu trang" title="Về đầu trang" onClick={toTop}><Icon name="up" /></button>}
      {view.hasNext && <button className="dock-next" type="button" aria-label="Sang phần Đọc tiếp" title="Đọc tiếp" onClick={() => glideToElement(mainScroller().querySelector(READ_ON))}><Icon name="down" /></button>}
    </nav>
  );
}
