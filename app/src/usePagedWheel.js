import { useEffect } from "react";

const TURN_TIME = 420; // thời gian một lần sang trang
const QUIET_GAP = 140; // nghỉ chừng này là một lượt vuốt mới
const NOTCH_SIZE = 50;
const SLACK = 72; // phần dư chỉ bằng nút "Tiếp theo" thì coi như trang đã hiện hết
const SWIPE_START = 24; // bàn di phải đi chừng này mới tính là muốn sang trang
const BOX_REST = 320; // vừa cuộn hết khung bên trong thì nghỉ một nhịp rồi mới sang trang

// macOS báo rõ lúc ngón tay đặt xuống và nhấc lên nên trình duyệt bắt dính rất êm; hệ khác không báo thì sẽ dừng lưng chừng.
const hasTouchpadPhases = () => /Mac/.test(navigator.userAgentData?.platform ?? navigator.platform ?? "");

const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// Đi ngay khi chạm rồi chậm dần: ngón tay thấy trang phản hồi tức thì, không có quãng ì lúc đầu.
const easeOut = (t) => 1 - (1 - t) ** 3.6;
const gliding = new WeakMap();

/** Cuộn êm tới một vị trí trong `time` mili giây. Gọi lại giữa chừng thì đi tiếp từ chỗ đang đứng. */
export function glideTo(root, top, time) {
  cancelAnimationFrame(gliding.get(root));
  root.removeAttribute("data-snap"); // đang tự lướt thì trình duyệt đừng kéo dính
  const from = root.scrollTop;
  const goal = Math.max(0, Math.min(top, root.scrollHeight - root.clientHeight));
  if (isCalm() || !time) {
    root.scrollTo({ top: goal, behavior: "instant" });
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const part = Math.min(1, (now - start) / time);
    root.scrollTo({ top: from + (goal - from) * easeOut(part), behavior: "instant" });
    if (part < 1) gliding.set(root, requestAnimationFrame(step));
  };
  gliding.set(root, requestAnimationFrame(step));
}

const canScroll = (box, way) => (way > 0 ? box.scrollTop + box.clientHeight < box.scrollHeight - 2 : box.scrollTop > 2);

/**
 * Con lăn chuột và bàn di: mỗi nhịp sang đúng một trang (một nhóm món, hay một phần của trang web).
 * Trang dài hơn màn hình thì cuộn hết rồi mới sang.
 * Trình duyệt tự bắt dính tốt khi vuốt tay, nhưng với con lăn thì kéo ngược về chỗ cũ sau mỗi nấc.
 *
 * selector: các trang trong vùng cuộn. time: thời gian sang trang, bỏ trống thì dùng nhịp có sẵn của trình duyệt.
 * passThrough: tới trang đầu hoặc cuối thì để trang web bên ngoài cuộn tiếp.
 * Khung cuộn bên trong một trang ghi thuộc tính data-scroll-box: trỏ chuột trong khung thì cuộn hết khung mới sang trang.
 */
export function usePagedWheel(rootRef, isPaged, { selector = "[data-group]", time = 0, passThrough = false } = {}) {
  useEffect(() => {
    if (!isPaged) return undefined;
    const root = rootRef.current;
    const isMac = hasTouchpadPhases();
    const turnTime = Math.max(TURN_TIME, time);
    let turnedAt = -turnTime;
    let lastAt = 0;
    let lastSize = 0;
    let push = 0;
    let boxAt = -BOX_REST;
    // Lượt vuốt đang làm gì: "turned" đã sang trang, phần đà còn lại bỏ đi; "inside" đang cuộn trong trang dài.
    let swipe = "";
    const topOf = (page) => Math.round(page.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop);

    function move(event, top) {
      event.preventDefault();
      turnedAt = event.timeStamp;
      swipe = "turned";
      push = 0;
      if (time) glideTo(root, top, time);
      else root.scrollTo({ top, behavior: isCalm() ? "instant" : "smooth" });
    }

    function onWheel(event) {
      if (event.defaultPrevented || event.ctrlKey || event.shiftKey || !event.deltaY) return;
      const unit = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? root.clientHeight : 1;
      const delta = event.deltaY * unit;
      const size = Math.abs(delta);
      const way = Math.sign(delta);
      const isQuiet = event.timeStamp - lastAt > QUIET_GAP;
      // Con lăn chuột đi từng nấc lớn và đều nhau; bàn di thì tăng dần rồi tắt dần.
      const isNotch = event.deltaMode !== 0 || (size >= NOTCH_SIZE && (isQuiet || size === lastSize));
      const isNewSwipe = isQuiet || size > lastSize * 1.6 + 8;
      // Bàn di của MacBook: để hệ điều hành tự cuộn theo ngón tay rồi bắt dính vào từng phần, mượt hơn mọi cách tự viết.
      if (time && !passThrough && isMac && !isNotch && event.timeStamp - turnedAt > turnTime) {
        root.setAttribute("data-snap", "");
        lastAt = event.timeStamp;
        lastSize = size;
        return;
      }
      lastAt = event.timeStamp;
      lastSize = size;

      const isTurning = event.timeStamp - turnedAt < turnTime;
      if (!isTurning && (isNotch || isNewSwipe)) swipe = "";
      if (isTurning || swipe === "turned") {
        event.preventDefault();
        return;
      }
      if (isQuiet) push = 0;

      const pages = [...root.querySelectorAll(selector)];
      const at = pages.findLastIndex((entry) => topOf(entry) <= root.scrollTop + 2);
      const page = pages[at];
      if (!page) return;

      // Trỏ chuột trong khung cuộn thì cuộn khung, hết khung mới sang trang. Trỏ ở ngoài khung thì sang trang ngay.
      const box = event.target.closest("[data-scroll-box]");
      if (box && getComputedStyle(box).overflowY === "auto") {
        if (canScroll(box, way)) {
          boxAt = event.timeStamp;
          swipe = "inside";
          return;
        }
        if (event.timeStamp - boxAt < BOX_REST) {
          boxAt = event.timeStamp - BOX_REST / 2;
          event.preventDefault();
          return;
        }
      }

      const last = root.scrollHeight - root.clientHeight;
      const startOf = (entry) => Math.min(topOf(entry), last);
      const endOf = (entry) => {
        const extra = entry.offsetHeight - root.clientHeight;
        return Math.min(topOf(entry) + (extra > SLACK ? extra : 0), last);
      };
      const goal = way > 0 ? endOf(page) : startOf(page);
      const room = (goal - root.scrollTop) * way;
      if (room > 2) {
        // Còn nội dung trong trang này: để trình duyệt cuộn như thường, tới mép thì dừng, lượt sau mới sang trang khác.
        // Con lăn thì mỗi nấc đi gần một khung, để trang dài cũng chỉ cần một hai nấc.
        const step = isNotch ? root.clientHeight * 0.8 : size;
        if (room < step * (isNotch ? 1.15 : 1)) move(event, goal);
        else if (isNotch) move(event, root.scrollTop + step * way);
        else swipe = "inside";
        return;
      }
      const next = pages[at + way];
      if (passThrough && (!next || (way > 0 && root.scrollTop >= last - 2))) return;
      event.preventDefault();
      if (swipe === "inside") return;
      push += delta;
      if (!isNotch && Math.abs(push) < SWIPE_START) return;
      if (next) move(event, way > 0 ? startOf(next) : endOf(next));
    }

    root.addEventListener("wheel", onWheel, { passive: false });
    return () => root.removeEventListener("wheel", onWheel);
  }, [rootRef, isPaged, selector, time, passThrough]);
}
