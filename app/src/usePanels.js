import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { glideTo, usePagedWheel } from "./usePagedWheel.js";

/** Màn hình đủ rộng và cao để mỗi phần chiếm trọn một màn hình. Phải khớp với @media trong panels.css. */
const ROOMY = "(min-width: 1000px) and (min-height: 560px)";
export const PAGES = "[data-panel], .site-foot";
const GLIDE = 720;

/** Cuộn êm tới một phần của trang. */
export function goToPanel(panel) {
  const root = document.querySelector(".app-main");
  if (!root || !panel) return;
  glideTo(root, panel.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop, GLIDE);
}

/**
 * Trang chia thành từng phần vừa một màn hình ([data-panel]): lăn chuột, vuốt bàn di hay bấm phím là lướt sang phần kế,
 * phần đang tới thì hiện dần (data-on). Màn hình hẹp hoặc thấp thì cuộn như trang thường.
 */
export function usePanels(key) {
  const rootRef = useRef(null);
  const [isPaged, setIsPaged] = useState(false);

  useLayoutEffect(() => {
    const root = document.querySelector(".app-main");
    const roomy = window.matchMedia(ROOMY);
    rootRef.current = root;
    const update = () => {
      setIsPaged(roomy.matches);
      root.toggleAttribute("data-paged", roomy.matches);
    };
    const observer = new IntersectionObserver(
      (entries) => entries.forEach(({ isIntersecting, target }) => isIntersecting && target.setAttribute("data-on", "")),
      { root, threshold: 0.08 },
    );
    root.querySelectorAll("[data-panel]").forEach((panel, index) => {
      if (index === 0) panel.setAttribute("data-on", "");
      else observer.observe(panel);
    });
    update();
    roomy.addEventListener("change", update);
    return () => {
      roomy.removeEventListener("change", update);
      observer.disconnect();
      root.removeAttribute("data-paged");
    };
  }, [key]);

  usePagedWheel(rootRef, isPaged, { selector: PAGES, time: GLIDE });

  useEffect(() => {
    if (!isPaged) return undefined;
    const root = rootRef.current;
    function onKeyDown(event) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target.closest("input, textarea, select, button, a, summary, [contenteditable], dialog, .station-pop")) {
        if (!["PageDown", "PageUp"].includes(event.key)) return;
      }
      const way = { PageDown: 1, ArrowDown: 1, " ": event.shiftKey ? -1 : 1, PageUp: -1, ArrowUp: -1 }[event.key];
      if (!way) return;
      const pages = [...root.querySelectorAll(PAGES)];
      const top = (page) => page.getBoundingClientRect().top - root.getBoundingClientRect().top;
      const at = pages.findLastIndex((page) => top(page) <= 2);
      const box = pages[at]?.querySelector("[data-scroll-box]");
      const isArrow = event.key.startsWith("Arrow");
      if (box && (way > 0 ? box.scrollTop + box.clientHeight < box.scrollHeight - 2 : box.scrollTop > 2)) {
        event.preventDefault();
        if (isArrow) box.scrollBy({ top: way * 90, behavior: "smooth" });
        else glideTo(box, box.scrollTop + way * box.clientHeight * 0.86, 420);
        return;
      }
      const next = pages[at + way];
      if (!next) return;
      event.preventDefault();
      if (!event.repeat) goToPanel(next);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isPaged]);

  return isPaged;
}
