// Cuộn trang: trình duyệt lo phần cuộn theo tay (bàn di, con lăn, cảm ứng), mã ở đây chỉ đưa tới một phần khi bấm.
// Không chặn con lăn và không bắt dính từng màn hình: trên MacBook hai cách đó làm trang nhảy cóc.

export const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const mainScroller = () => document.querySelector(".app-main");

const easeOut = (t) => 1 - (1 - t) ** 3.6; // đi ngay khi bấm rồi chậm dần
const HANDS = ["wheel", "touchstart", "pointerdown", "keydown"];
const gliding = new WeakMap();

/** Lướt tới một vị trí trong `time` mili giây. Người dùng tự cuộn giữa chừng thì dừng ngay, không giành tay lái. */
export function glideTo(root, top, time = 620) {
  gliding.get(root)?.();
  const from = root.scrollTop;
  const goal = Math.max(0, Math.min(top, root.scrollHeight - root.clientHeight));
  if (isCalm() || !time) {
    root.scrollTo({ top: goal, behavior: "instant" });
    return;
  }
  const start = performance.now();
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    HANDS.forEach((name) => root.removeEventListener(name, stop));
    gliding.delete(root);
  };
  const step = (now) => {
    const part = Math.min(1, Math.max(0, (now - start) / time));
    root.scrollTo({ top: from + (goal - from) * easeOut(part), behavior: "instant" });
    if (part < 1) frame = requestAnimationFrame(step);
    else stop();
  };
  HANDS.forEach((name) => root.addEventListener(name, stop, { passive: true }));
  gliding.set(root, stop);
  frame = requestAnimationFrame(step);
}

/** Khung cuộn đang chứa một phần tử: bài viết trên màn hình rộng nằm trong khung riêng, còn lại là cả trang. */
export function scrollerOf(target) {
  const box = target.closest("[data-scroll-box]");
  return box && getComputedStyle(box).overflowY === "auto" ? box : mainScroller();
}

/** Vị trí cuộn để phần tử nằm ở đầu khung, chừa `scroll-margin-top` cho các thanh dính. */
export function topOf(target, root = scrollerOf(target)) {
  const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
  return Math.round(root.scrollTop + target.getBoundingClientRect().top - root.getBoundingClientRect().top - margin);
}

export function glideToElement(target, time) {
  if (target) glideTo(scrollerOf(target), topOf(target), time);
}
