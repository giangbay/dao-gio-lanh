import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

const FOLLOW_FOR = 2500;

/** Cuộn tới phần có id trong địa chỉ. Trang và dữ liệu có thể tới sau, nên bám theo tới khi đứng yên. */
function followTarget(main, id) {
  const deadline = Date.now() + FOLLOW_FOR;
  let aim = null;
  const step = () => {
    const target = document.getElementById(id);
    if (target) {
      const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 12;
      const top = Math.round(main.scrollTop + target.getBoundingClientRect().top - main.getBoundingClientRect().top - margin);
      if (aim === null || Math.abs(top - aim) > 8) {
        aim = top;
        main.scrollTo({ top, behavior: "smooth" });
      }
    }
    if (Date.now() > deadline) stop();
  };
  const timer = window.setInterval(step, 200);
  // Người dùng tự cuộn thì thôi, không kéo lại.
  const gestures = ["wheel", "touchmove", "keydown", "pointerdown"];
  function stop() {
    window.clearInterval(timer);
    gestures.forEach((name) => main.removeEventListener(name, stop));
  }
  gestures.forEach((name) => main.addEventListener(name, stop, { passive: true }));
  requestAnimationFrame(step);
  return stop;
}

export default function ScrollToLocation() {
  const { pathname, hash, key } = useLocation();
  const lastPath = useRef(null);

  useEffect(() => {
    // Chỉ về đầu trang khi sang trang khác; đổi bộ lọc hay mở biểu mẫu thì giữ nguyên chỗ đang xem.
    const isNewPage = lastPath.current !== pathname;
    lastPath.current = pathname;
    const main = document.querySelector(".app-main");
    if (!main) return undefined;
    if (hash) return followTarget(main, hash.slice(1));
    if (isNewPage) main.scrollTo({ top: 0 });
    return undefined;
  }, [pathname, hash, key]);

  return null;
}
