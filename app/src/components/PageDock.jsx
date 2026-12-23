import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { glideTo } from "../usePagedWheel.js";
import { goToPanel, PAGES } from "../usePanels.js";
import Icon from "./Icon.jsx";

const HIDDEN = { mode: "page", canRise: false, isDeep: false, next: "", up: "" };
const mainOf = () => document.querySelector(".app-main");
const topOf = (main, page) => page.getBoundingClientRect().top - main.getBoundingClientRect().top;
const boxOf = (page) => page?.querySelector("[data-scroll-box]");

/** Khung 3D đang chiếm đáy màn hình: nút điều khiển của nó nằm ở đó, thanh nút phải nhường chỗ. */
function isTourAtBottom(main) {
  const stage = main.querySelector("#tham-quan-3d .tour-stage")?.getBoundingClientRect();
  const bottom = main.getBoundingClientRect().bottom;
  return Boolean(stage) && stage.top < bottom - 90 && stage.bottom > bottom - 90;
}

/** Đang ở phần nào: phần cuối cùng đã lên tới nửa trên màn hình; chạm đáy trang thì là phần cuối. */
function standing(main) {
  const pages = [...main.querySelectorAll(PAGES)];
  const isEnd = main.scrollTop + main.clientHeight >= main.scrollHeight - 3;
  return { pages, at: isEnd ? pages.length - 1 : pages.findLastIndex((page) => topOf(main, page) <= main.clientHeight * 0.4) };
}

function look(main) {
  if (main.hasAttribute("data-paged")) {
    const { pages, at } = standing(main);
    const hasRead = (boxOf(pages[at])?.scrollTop ?? 0) > 60;
    const next = pages[at + 1];
    return {
      mode: at === pages.length - 1 ? "end" : "panels",
      canRise: at > 0 || hasRead,
      isDeep: at > 0 || hasRead,
      next: next ? next.dataset.panel ?? "Cuối trang" : "",
      up: hasRead ? "Về đầu bài" : pages[at - 1]?.dataset.panel ?? "",
    };
  }
  // Trang cuộn thường: nút về đầu trang hiện khi đã đi xa; bài viết có thêm lối sang phần Đọc tiếp.
  const more = main.querySelector("#doc-tiep");
  if (isTourAtBottom(main)) return HIDDEN;
  return { ...HIDDEN, isDeep: main.scrollTop > main.clientHeight * 0.9, next: more && main.scrollTop > 160 && topOf(main, more) > main.clientHeight * 0.7 ? "Đọc tiếp" : "" };
}

/** Thanh nút lên, xuống, đầu trang. Nằm ở đáy màn hình với trang chia từng phần, ở góc phải với trang cuộn thường. */
export default function PageDock() {
  const { pathname } = useLocation();
  const [view, setView] = useState(HIDDEN);

  useEffect(() => {
    const main = mainOf();
    let frame = 0;
    const read = () => {
      frame = 0;
      // Nút giỏ nổi cũng cất đi khi khung 3D chiếm đáy màn hình (styles/tour.css); đầu trang vẫn có nút giỏ.
      main.toggleAttribute("data-tour-full", isTourAtBottom(main));
      const next = look(main);
      setView((current) => (Object.keys(next).every((key) => current[key] === next[key]) ? current : next));
    };
    const ask = () => { frame ||= requestAnimationFrame(read); };
    const changes = new MutationObserver(ask);
    changes.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-paged"] });
    document.addEventListener("scroll", ask, { passive: true, capture: true });
    window.addEventListener("resize", ask);
    ask();
    return () => {
      cancelAnimationFrame(frame);
      changes.disconnect();
      document.removeEventListener("scroll", ask, { capture: true });
      window.removeEventListener("resize", ask);
    };
  }, [pathname]);

  function toTop() {
    const main = mainOf();
    main.querySelectorAll("[data-scroll-box]").forEach((box) => glideTo(box, 0, 600));
    glideTo(main, 0, 800);
  }
  function up() {
    const { pages, at } = standing(mainOf());
    const box = boxOf(pages[at]);
    if (box?.scrollTop > 60) glideTo(box, 0, 700);
    else goToPanel(pages[at - 1]);
  }
  function down() {
    const main = mainOf();
    if (view.mode === "page") {
      goToPanel(main.querySelector("#doc-tiep"));
      return;
    }
    const { pages, at } = standing(main);
    goToPanel(pages[at + 1]);
  }

  // Vừa bấm nút xong, con trỏ còn nằm trên nút: lăn chuột ở đây vẫn phải cuộn bài hoặc sang phần kế.
  function onWheel({ nativeEvent: event }) {
    const main = mainOf();
    if (view.mode === "page") {
      main.scrollBy({ top: event.deltaY });
      return;
    }
    const { pages, at } = standing(main);
    const box = boxOf(pages[at]);
    const canRead = box && (event.deltaY > 0 ? box.scrollTop + box.clientHeight < box.scrollHeight - 2 : box.scrollTop > 2);
    if (canRead) box.scrollBy({ top: event.deltaY, behavior: "smooth" });
    else main.dispatchEvent(new WheelEvent("wheel", { deltaY: event.deltaY, deltaMode: event.deltaMode, bubbles: true, cancelable: true }));
  }

  const { mode, canRise, isDeep, next } = view;
  return (
    <nav className="page-dock" data-mode={mode} aria-label="Đi nhanh trong trang" onWheel={onWheel}>
      {isDeep && <button className="dock-top" type="button" onClick={toTop}><Icon name="top" /><span>Đầu trang</span></button>}
      {canRise && <button className="dock-up" type="button" aria-label={`Lên: ${view.up}`} title={view.up} onClick={up}><Icon name="up" /></button>}
      {next && <button className="dock-next" type="button" onClick={down}><span key={next}>{next}</span><Icon name="down" /></button>}
    </nav>
  );
}
