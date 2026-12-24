import { useEffect, useRef } from "react";
import { MENU_CATEGORIES } from "../menuCategories.js";
import { SITE_PAGES } from "../data/sitePages.js";

const EDGE = 26; // mép màn hình để dành cho cử chỉ quay lại của điện thoại
const LOCK = 12;
const ENOUGH = 78;
const QUICK = 0.5; // điểm ảnh mỗi mili giây
const KEEP = ".fan, .card-track, .gallery, .tour-stage, .quote button, input, textarea, select, dialog, [data-no-swipe], .item-sheet, .station-pop";

/** Chỗ chạm nằm trong một dải tự cuộn ngang được thì để dải đó cuộn. */
function scrollsSideways(element, root) {
  for (let node = element; node && node !== root; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(node).overflowX)) return true;
  }
  return false;
}

/** Trang nằm bên trái và bên phải của trang đang xem: theo món, theo nhóm món, hoặc theo thanh điều hướng. */
function neighbours(pathname) {
  const turn = [...document.querySelectorAll(".product-turn a")].map((link) => ({ path: link.getAttribute("href"), label: link.textContent }));
  if (turn.length === 2) return turn;
  const groups = MENU_CATEGORIES.map(({ path, label }) => ({ path, label }));
  const list = groups.some(({ path }) => path === pathname) ? groups : SITE_PAGES;
  const at = list.findIndex(({ path }) => path === pathname || (path !== "/" && pathname.startsWith(`${path}/`)));
  return at < 0 ? [] : [list[at - 1], list[at + 1]];
}

/** Điện thoại: vuốt sang trái là trang kế, vuốt sang phải là trang trước, trang đi theo ngón tay. */
export function useSwipePages(travel) {
  const go = useRef(travel);
  go.current = travel;

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return undefined;
    const main = document.querySelector(".app-main");
    const hint = document.createElement("div");
    hint.className = "swipe-hint";
    hint.setAttribute("aria-hidden", "true");
    let pull = null;

    function onStart(event) {
      const touch = event.touches[0];
      pull = null;
      if (event.touches.length > 1 || touch.clientX < EDGE || touch.clientX > window.innerWidth - EDGE) return;
      if (event.target.closest(KEEP) || scrollsSideways(event.target, main) || window.getSelection()?.toString()) return;
      pull = { x: touch.clientX, y: touch.clientY, last: touch.clientX, at: event.timeStamp, speed: 0, axis: "" };
    }
    function onMove(event) {
      if (!pull) return;
      const touch = event.touches[0];
      const across = touch.clientX - pull.x;
      const down = touch.clientY - pull.y;
      if (!pull.axis) {
        if (Math.abs(across) < LOCK && Math.abs(down) < LOCK) return;
        if (event.touches.length > 1 || Math.abs(across) < Math.abs(down) * 1.7) {
          pull = null;
          return;
        }
        pull.axis = "x";
        pull.sides = neighbours(window.location.pathname);
        document.body.append(hint);
      }
      event.preventDefault();
      pull.speed = (touch.clientX - pull.last) / Math.max(1, event.timeStamp - pull.at);
      pull.last = touch.clientX;
      pull.at = event.timeStamp;
      const next = pull.sides[across < 0 ? 1 : 0];
      pull.shift = next ? across * 0.62 : across * 0.16; // hết trang thì chỉ nhúc nhích
      main.style.transform = `translate3d(${pull.shift}px, 0, 0)`;
      hint.textContent = next?.label ?? "";
      hint.dataset.side = across < 0 ? "right" : "left";
      hint.style.setProperty("--ready", next ? Math.min(1, Math.abs(across) / ENOUGH) : 0);
    }
    function onEnd() {
      const done = pull;
      pull = null;
      if (done?.axis !== "x") return;
      hint.remove();
      const across = done.last - done.x;
      const way = across < 0 ? 1 : -1;
      const next = done.sides[way > 0 ? 1 : 0];
      const isEnough = Math.abs(across) > ENOUGH || (Math.abs(done.speed) > QUICK && Math.sign(done.speed) === Math.sign(across));
      if (next && isEnough) {
        go.current(next.path, { way, from: done.shift });
        return;
      }
      main.animate([{ transform: main.style.transform }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      main.style.transform = "";
    }
    main.addEventListener("touchstart", onStart, { passive: true });
    main.addEventListener("touchmove", onMove, { passive: false });
    main.addEventListener("touchend", onEnd);
    main.addEventListener("touchcancel", onEnd);
    return () => {
      hint.remove();
      main.removeEventListener("touchstart", onStart);
      main.removeEventListener("touchmove", onMove);
      main.removeEventListener("touchend", onEnd);
      main.removeEventListener("touchcancel", onEnd);
    };
  }, []);
}
