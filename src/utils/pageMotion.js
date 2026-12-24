import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { fetchApi } from "../api.js";
import { useInitialData } from "../context/initialData.jsx";
import { markNavigated } from "../hooks/useGradual.js";

// Chuyển trang trong phần khách. Bấm là trang cũ lùi ra ngay, ảnh vừa bấm nhấc lên rồi bay tới chỗ của nó ở trang mới,
// trang mới hiện dần. Mọi chuyển động chạy ở lớp dựng hình riêng nên không đứng lại khi trang mới còn đang dựng.
// (Cách cũ dùng View Transitions: trình duyệt khoá màn hình tới khi trang mới xong, đo được 230 tới 500 ms.)
const PUBLIC_PAGES = /^\/(?:$|(?:menu|blog|shop)(?:\/[\w-]+)?$|(?:space|visit|story|chinh-sach|gop-y)$)/;
const CARD = ".tile, .drink, .story-card, .mini-drink, li";
const WAIT = 260; // không bắt khách chờ lâu hơn chừng này vì dữ liệu
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const mainOf = () => document.querySelector(".app-main");
const wait = (time) => new Promise((done) => setTimeout(done, time));

let settle = null;
/** Gọi khi trang mới đã vẽ xong và đứng ở đầu trang. Đi bằng nút Quay lại thì trang mới cũng hiện dần. */
export function pageSettled() {
  if (settle) settle();
  else if (document.documentElement.dataset.moved !== undefined) enter(mainOf(), 0);
  settle = null;
  document.documentElement.dataset.moved = "";
}

function enter(main, way) {
  if (!main || isCalm()) return;
  main.animate(
    [{ opacity: 0, transform: way ? `translate3d(${way * 56}px, 0, 0)` : "translate3d(0, 16px, 0)" }, { opacity: 1, transform: "none" }],
    { duration: way ? 420 : 380, easing: EASE },
  );
}

/** Nhấc ảnh vừa bấm ra khỏi trang để nó bay sang trang mới. */
function lift(photo) {
  const image = photo?.querySelector("img");
  const box = photo?.getBoundingClientRect();
  if (!image?.complete || !box.width || box.bottom < 0 || box.top > window.innerHeight) return null;
  const copy = document.createElement("div");
  copy.className = "flying-photo";
  copy.setAttribute("aria-hidden", "true");
  const picture = new Image();
  picture.src = image.currentSrc || image.src;
  picture.style.objectPosition = getComputedStyle(image).objectPosition;
  copy.append(picture);
  Object.assign(copy.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, borderRadius: getComputedStyle(photo).borderRadius });
  document.body.append(copy);
  photo.style.visibility = "hidden";
  copy.animate([{ transform: "none" }, { transform: "scale(1.04)" }], { duration: 200, easing: "ease-out", fill: "forwards" });
  return { copy, box };
}

async function land({ copy, box }) {
  const target = mainOf()?.querySelector(".hero-photo");
  const goal = target?.getBoundingClientRect();
  if (!goal?.width || goal.top > window.innerHeight) {
    await copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" }).finished.catch(() => {});
    copy.remove();
    return;
  }
  target.style.visibility = "hidden";
  copy.getAnimations().forEach((animation) => animation.cancel());
  const at = ({ left, top, width, height }) => ({ left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  try {
    await copy.animate(
      [{ ...at(box), borderRadius: copy.style.borderRadius }, { ...at(goal), borderRadius: getComputedStyle(target).borderRadius }],
      { duration: 460, easing: EASE, fill: "forwards" },
    ).finished;
    const picture = target.querySelector("img");
    if (picture && !picture.complete) await Promise.race([new Promise((done) => picture.addEventListener("load", done, { once: true })), wait(700)]);
  } finally {
    target.style.visibility = "";
    await copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" }).finished.catch(() => {});
    copy.remove();
  }
}

function resourcesOf(path) {
  if (/^\/blog\/./.test(path)) return [path, "/menu"];
  if (path === "/blog") return ["/blog"];
  if (/^\/(?:menu|shop)/.test(path)) return ["/menu", "/blog"];
  return path === "/" ? ["/menu", "/blog"] : [];
}

/** Tải trước dữ liệu của trang sắp mở; đã có thì thôi. */
function warm(cache, path) {
  return Promise.all(resourcesOf(path).filter((name) => cache[name] === undefined).map((name) =>
    fetchApi(name).then((data) => { cache[name] = data; }).catch(() => {})));
}

let isMoving = false;
/** Đi sang trang khác. way: 1 là trang kế nằm bên phải, -1 là trang trước nằm bên trái, 0 là mở vào trong. */
async function travel(navigate, cache, url, { photo = null, way = 0, from = 0 } = {}) {
  if (isMoving) return;
  isMoving = true;
  markNavigated();
  const main = mainOf();
  const flight = isCalm() ? null : lift(photo);
  const leaving = isCalm() ? null : main.animate(
    [{ opacity: 1, transform: `translate3d(${from}px, 0, 0)` }, { opacity: way ? 0 : 0.2, transform: way ? `translate3d(${-way * 90}px, 0, 0)` : "translate3d(0, -6px, 0)" }],
    { duration: 150, easing: "ease-out", fill: "forwards" },
  );
  try {
    await Promise.all([Promise.race([warm(cache, url.pathname), wait(WAIT)]), leaving ? wait(120) : null]);
    const ready = new Promise((done) => { settle = done; });
    navigate(url.pathname + url.search + url.hash);
    await Promise.race([ready, wait(1600)]);
  } finally {
    leaving?.cancel();
    main.style.transform = "";
    main.style.opacity = "";
    enter(mainOf(), way);
    if (flight) land(flight);
    isMoving = false;
  }
}

function linkOf(event) {
  const link = event.target.closest?.("a[href]");
  if (!link || link.target || link.hasAttribute("download") || link.hasAttribute("data-plain") || !link.closest(".site")) return null;
  const url = new URL(link.href);
  return url.origin === window.location.origin && PUBLIC_PAGES.test(url.pathname) ? { link, url } : null;
}

/** Trả về hàm đi sang một đường dẫn, để cử chỉ vuốt dùng chung chuyển động. */
export function useSmoothLinks() {
  const navigate = useNavigate();
  const cache = useInitialData();

  useEffect(() => {
    const prepare = (event) => {
      const found = linkOf(event);
      if (found && found.url.pathname !== window.location.pathname) warm(cache, found.url.pathname);
    };
    function onClick(event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const found = linkOf(event);
      if (!found || found.url.pathname === window.location.pathname) return;
      event.preventDefault();
      travel(navigate, cache, found.url, { photo: found.link.closest(CARD)?.querySelector("[data-morph]") });
    }
    // Trang đã mở xong và máy rảnh thì lấy sẵn menu và danh sách bài, để lần bấm đầu tiên không phải chờ.
    const idle = window.requestIdleCallback ?? ((work) => setTimeout(work, 1500));
    const early = navigator.connection?.saveData ? 0 : idle(() => warm(cache, "/menu"), { timeout: 4000 });

    document.addEventListener("pointerover", prepare, { passive: true });
    document.addEventListener("touchstart", prepare, { passive: true });
    document.addEventListener("click", onClick, true);
    return () => {
      (window.cancelIdleCallback ?? clearTimeout)(early);
      document.removeEventListener("pointerover", prepare);
      document.removeEventListener("touchstart", prepare);
      document.removeEventListener("click", onClick, true);
    };
  }, [navigate, cache]);

  return (path, options) => travel(navigate, cache, new URL(path, window.location.origin), options);
}
