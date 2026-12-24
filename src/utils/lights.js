// Màn cảm ứng không có rê chuột, nên chạm vào nút hay liên kết thì quầng đèn sáng lên một lần rồi tắt dần, cùng màu với styles/lights.css (--hover-ring).
const SWELL = [0, 1, 0];

export function glowOnTap() {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  document.addEventListener("click", (event) => {
    const target = event.pointerType === "touch" && !calm.matches && event.target.closest?.("a[href], button, summary");
    if (!target?.animate || target.disabled) return;
    const style = getComputedStyle(target);
    const { boxShadow } = style;
    const ring = style.getPropertyValue("--hover-ring");
    const resting = boxShadow === "none" ? "" : `, ${boxShadow}`;
    target.animate(
      SWELL.map((light) => ({ boxShadow: `0 0 0 ${3 * light}px ${ring}${resting}` })),
      { duration: 460, easing: "ease-out" },
    );
  }, true);
}
