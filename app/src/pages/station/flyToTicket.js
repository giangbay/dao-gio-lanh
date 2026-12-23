/**
 * Ảnh món bay từ thẻ vào đơn theo đường cong, để thấy món đi đâu khi vừa bấm.
 * Hai lớp lồng nhau: lớp ngoài đi ngang đều, lớp trong rơi nhanh dần.
 */
export function flyToTicket(photo, target) {
  if (!photo || !target || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const from = photo.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const size = Math.min(from.width, from.height) * 0.62;
  const start = { x: from.left + from.width / 2 - size / 2, y: from.top + from.height / 2 - size / 2 };
  const move = { x: to.left + to.width / 2 - size / 2 - start.x, y: to.top + to.height / 2 - size / 2 - start.y };

  const carrier = document.createElement("div");
  carrier.className = "dish-flight";
  carrier.setAttribute("aria-hidden", "true");
  Object.assign(carrier.style, { left: `${start.x}px`, top: `${start.y}px`, width: `${size}px`, height: `${size}px` });
  const ghost = photo.cloneNode();
  ghost.removeAttribute("alt");
  carrier.append(ghost);
  document.body.append(carrier);

  const lift = Math.min(70, 24 + Math.abs(move.x) * 0.08);
  carrier.animate([{ transform: "none" }, { transform: `translateX(${move.x}px)` }], { duration: 520, easing: "cubic-bezier(0.4, 0.1, 0.6, 1)", fill: "forwards" });
  ghost.animate(
    [
      { transform: "scale(1)", opacity: 1, easing: "ease-out" },
      { transform: `translateY(${Math.min(0, move.y) * 0.4 - lift}px) scale(0.72)`, opacity: 1, offset: 0.4, easing: "ease-in" },
      { transform: `translateY(${move.y}px) scale(0.16)`, opacity: 0.5 },
    ],
    { duration: 520, fill: "forwards" },
  ).onfinish = () => {
    carrier.remove();
    target.animate([{ transform: "scale(1)" }, { transform: "scale(1.28)" }, { transform: "scale(1)" }], { duration: 260, easing: "ease-out" });
  };
}
