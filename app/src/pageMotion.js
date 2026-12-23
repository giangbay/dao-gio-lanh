import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { fetchApi } from "./api.js";
import { useInitialData } from "./initialData.jsx";

// Bấm vào liên kết trong trang khách: tải sẵn dữ liệu, rồi trang mới hiện dần lên trong khi ảnh vừa bấm
// phóng to thành ảnh đầu trang. Trình duyệt chưa hỗ trợ, hoặc máy bật giảm chuyển động, thì chuyển trang như thường.
const PUBLIC_PAGES = /^\/(?:$|(?:menu|blog|shop)(?:\/[\w-]+)?$|(?:space|visit|story|chinh-sach|gop-y)$)/;
const CARD = ".tile, .drink, .story-card, .mini-drink, li";
const WAIT = 420; // không bắt khách chờ lâu hơn chừng này vì dữ liệu

let settle = null;
/** Gọi khi trang mới đã vẽ xong và đứng ở đầu trang. */
export function pageSettled() {
  settle?.();
  settle = null;
}

const wait = (time) => new Promise((done) => setTimeout(done, time));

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

function linkOf(event) {
  const link = event.target.closest?.("a[href]");
  if (!link || link.target || link.hasAttribute("download") || link.hasAttribute("data-plain") || !link.closest(".site")) return null;
  const url = new URL(link.href);
  return url.origin === window.location.origin && PUBLIC_PAGES.test(url.pathname) ? { link, url } : null;
}

export function useSmoothLinks() {
  const navigate = useNavigate();
  const cache = useInitialData();

  useEffect(() => {
    const onPointerOver = (event) => {
      const found = linkOf(event);
      if (found && found.url.pathname !== window.location.pathname) warm(cache, found.url.pathname);
    };

    async function onClick(event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const found = linkOf(event);
      if (!found || found.url.pathname === window.location.pathname) return;
      if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      event.preventDefault();
      const { link, url } = found;
      const photo = link.closest(CARD)?.querySelector("[data-morph]");
      await Promise.race([warm(cache, url.pathname), wait(WAIT)]);

      const page = document.documentElement;
      page.dataset.leaving = "";
      if (photo) photo.style.viewTransitionName = "anh-chinh";
      const flight = document.startViewTransition(async () => {
        const ready = new Promise((done) => { settle = done; });
        navigate(url.pathname + url.search + url.hash);
        await Promise.race([ready, wait(900)]);
        if (photo) photo.style.viewTransitionName = "";
        delete page.dataset.leaving;
      });
      flight.finished.catch(() => {}); // khách bấm tiếp giữa chừng thì lần chuyển cũ bị bỏ
      flight.ready.catch(() => {});
    }

    document.addEventListener("pointerover", onPointerOver, { passive: true });
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("pointerover", onPointerOver);
      document.removeEventListener("click", onClick, true);
    };
  }, [navigate, cache]);
}
