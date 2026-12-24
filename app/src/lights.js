// Màn cảm ứng không có rê chuột, nên chạm vào nút hay liên kết thì chỗ đó chớp đèn hai nhịp, cùng nhịp với styles/lights.css.
const BULB = "#ffc94d";
const NIGHT = "#0e1d3c";
const BEAT = [[0, 0], [0.12, 1], [0.27, 0.1], [0.43, 1], [0.62, 0.3], [0.76, 1], [1, 0]];

export function blinkOnTap() {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  document.addEventListener("click", (event) => {
    const target = event.pointerType === "touch" && !calm.matches && event.target.closest?.("a[href], button, summary");
    if (!target?.animate || target.disabled) return;
    const { backgroundColor, color } = getComputedStyle(target);
    const isSolid = !/^rgba\(.*, 0\)$|transparent/.test(backgroundColor);
    target.animate(BEAT.map(([offset, light]) => ({
      offset,
      boxShadow: `0 0 0 4px rgb(255 201 77 / ${light * 80}%), 0 8px 26px rgb(255 178 40 / ${light * 70}%)`,
      ...(isSolid ? { backgroundColor: light > 0.5 ? BULB : backgroundColor, color: light > 0.5 ? NIGHT : color } : {}),
    })), { duration: 560 });
  }, true);
}
