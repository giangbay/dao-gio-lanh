import { useEffect, useState } from "react";
import { mainScroller } from "./scroll.js";

/**
 * Dò phần đang xem theo id: phần cuối cùng có mép trên đã qua vạch `line` (tính từ đầu khung cuộn).
 * Dùng chung cho mục lục trang Bài viết, mục lục trong bài, trang Chính sách và cột nhóm món ở màn hình gọi món.
 *
 * rootRef: khung cuộn riêng, bỏ trống thì là cả trang. hasHash: ghi id của phần đang xem vào địa chỉ để sao chép được.
 * (CSS đã có scroll-target-group làm việc này, nhưng Safari và Firefox chưa hỗ trợ.)
 */
export function useScrollSpy(ids, { rootRef, line = 0.35, hasHash = false } = {}) {
  const [current, setCurrent] = useState("");
  const key = ids.join(" ");

  useEffect(() => {
    const names = key ? key.split(" ") : [];
    const root = rootRef ? rootRef.current : mainScroller();
    if (!root || names.length === 0) return undefined;
    let frame = 0;
    const read = () => {
      frame = 0;
      const area = root.getBoundingClientRect();
      const mark = area.top + area.height * line;
      const isEnd = root.scrollTop > 0 && root.scrollTop + root.clientHeight >= root.scrollHeight - 3;
      const at = isEnd ? names.length - 1 : names.findLastIndex((id) => (root.querySelector(`#${CSS.escape(id)}`)?.getBoundingClientRect().top ?? Infinity) <= mark);
      setCurrent(names[at] ?? "");
    };
    const ask = () => { frame ||= requestAnimationFrame(read); };
    read();
    // Bắt ở document vì bài viết có thể cuộn trong khung riêng bên trong trang.
    document.addEventListener("scroll", ask, { passive: true, capture: true });
    window.addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", ask, { capture: true });
      window.removeEventListener("resize", ask);
    };
  }, [key, rootRef, line]);

  useEffect(() => {
    if (!hasHash || !key || !current) return undefined; // không còn phần nào để dò thì để yên địa chỉ
    // Chờ đứng yên một nhịp rồi mới ghi địa chỉ, để cuộn nhanh qua nhiều phần không ghi liên tục.
    const timer = setTimeout(() => {
      const { pathname, search, hash } = window.location;
      const next = key.startsWith(`${current} `) || key === current ? "" : `#${current}`;
      if (hash !== next) window.history.replaceState(window.history.state, "", `${pathname}${search}${next}`);
    }, 260);
    return () => clearTimeout(timer);
  }, [hasHash, current, key]);

  return current;
}
