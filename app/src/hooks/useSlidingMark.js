import { useLayoutEffect } from "react";
import { isCalm } from "./scroll.js";

/** Vệt đánh dấu trượt tới mục đang chọn ([aria-current]) trong một danh sách; danh sách dài thì tự cuộn cho mục đó vào giữa. */
export function useSlidingMark(listRef, current) {
  useLayoutEffect(() => {
    const list = listRef.current;
    const place = () => {
      const active = list.querySelector("[aria-current]");
      list.dataset.marked = active ? "" : "none";
      if (!active) return;
      for (const [name, value] of [["left", active.offsetLeft], ["top", active.offsetTop], ["width", active.offsetWidth], ["height", active.offsetHeight]]) {
        list.style.setProperty(`--mark-${name}`, `${value}px`);
      }
      list.scrollTo({
        left: active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2,
        top: active.offsetTop - (list.clientHeight - active.offsetHeight) / 2,
        behavior: isCalm() ? "instant" : "smooth",
      });
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(list);
    return () => resize.disconnect();
  }, [listRef, current]);
}
