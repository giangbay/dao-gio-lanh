import { useEffect } from "react";

const TURN_TIME = 420; // thời gian một lần sang trang
const QUIET_GAP = 140; // nghỉ chừng này là một lượt vuốt mới
const NOTCH_SIZE = 50;
const SLACK = 72; // phần dư chỉ bằng nút "Tiếp theo" thì coi như nhóm đã hiện hết
const SWIPE_START = 24; // bàn di phải đi chừng này mới tính là muốn sang trang

/**
 * Con lăn chuột và bàn di: mỗi nhịp sang đúng một nhóm món. Nhóm dài hơn màn hình thì cuộn hết rồi mới sang.
 * Trình duyệt tự bắt dính tốt khi vuốt tay, nhưng với con lăn thì kéo ngược về chỗ cũ sau mỗi nấc.
 */
export function usePagedWheel(rootRef, isPaged) {
  useEffect(() => {
    if (!isPaged) return undefined;
    const root = rootRef.current;
    let turnedAt = -TURN_TIME;
    let lastAt = 0;
    let lastSize = 0;
    let push = 0;
    // Lượt vuốt đang làm gì: "turned" đã sang nhóm, phần đà còn lại bỏ đi; "inside" đang cuộn trong nhóm dài.
    let swipe = "";

    function move(event, top) {
      event.preventDefault();
      turnedAt = event.timeStamp;
      swipe = "turned";
      push = 0;
      const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      root.scrollTo({ top, behavior: isCalm ? "instant" : "smooth" });
    }

    function onWheel(event) {
      if (event.ctrlKey || event.shiftKey || !event.deltaY) return;
      const unit = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? root.clientHeight : 1;
      const delta = event.deltaY * unit;
      const size = Math.abs(delta);
      const isQuiet = event.timeStamp - lastAt > QUIET_GAP;
      // Con lăn chuột đi từng nấc lớn và đều nhau; bàn di thì tăng dần rồi tắt dần.
      const isNotch = event.deltaMode !== 0 || (size >= NOTCH_SIZE && (isQuiet || size === lastSize));
      const isNewSwipe = isQuiet || size > lastSize * 1.6 + 8;
      lastAt = event.timeStamp;
      lastSize = size;

      const isTurning = event.timeStamp - turnedAt < TURN_TIME;
      if (!isTurning && (isNotch || isNewSwipe)) swipe = "";
      if (isTurning || swipe === "turned") {
        event.preventDefault();
        return;
      }
      if (isQuiet) push = 0;

      const page = [...root.querySelectorAll("[data-group]")].findLast((section) => section.offsetTop <= root.scrollTop + 2);
      if (!page) return;
      const endOf = (section) => {
        const extra = section.offsetHeight - root.clientHeight;
        return section.offsetTop + (extra > SLACK ? extra : 0);
      };
      const way = Math.sign(delta);
      const goal = way > 0 ? endOf(page) : page.offsetTop;
      const room = (goal - root.scrollTop) * way;
      if (room > 2) {
        // Còn món trong nhóm này: để trình duyệt cuộn như thường, tới mép thì dừng, lượt sau mới sang nhóm khác.
        // Con lăn thì mỗi nấc đi gần một khung, để nhóm nhiều món cũng chỉ cần một hai nấc.
        const step = isNotch ? root.clientHeight * 0.8 : size;
        if (room < step * (isNotch ? 1.15 : 1)) move(event, goal);
        else if (isNotch) move(event, root.scrollTop + step * way);
        else swipe = "inside";
        return;
      }
      event.preventDefault();
      if (swipe === "inside") return;
      push += delta;
      if (!isNotch && Math.abs(push) < SWIPE_START) return;
      const next = way > 0 ? page.nextElementSibling : page.previousElementSibling;
      if (next?.dataset.group) move(event, way > 0 ? next.offsetTop : endOf(next));
    }

    root.addEventListener("wheel", onWheel, { passive: false });
    return () => root.removeEventListener("wheel", onWheel);
  }, [rootRef, isPaged]);
}
