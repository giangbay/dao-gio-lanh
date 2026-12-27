// Ai ở đâu trong khung "Quán lúc này". Chỉ xếp người có thật: khách có đơn đang mở và nhân viên đã bấm vào ca.
// Toạ độ theo hình vẽ ở scripts/shop-scene-house.js: sàn tầng 1 là y = 0, mép trái nhà là x = 0.
import { isOpenOrder } from "../orderStates.js";

export const VIEW = { x: -126, y: -504, width: 1252, height: 538 };

const FLOOR_2 = -252;
const stool = (x, flip, floor = 0) => ({ x, y: floor - 15, flip });
const SEATS = {
  ground: [stool(92, false), stool(178, true), stool(226, false), stool(312, true), stool(356, false), stool(442, true)],
  upper: [
    { x: 66, y: FLOOR_2 + 1, flip: false }, { x: 122, y: FLOOR_2 + 1, flip: false },
    { x: 372, y: FLOOR_2 + 2, flip: false }, { x: 462, y: FLOOR_2 + 2, flip: true },
    { x: 520, y: FLOOR_2 + 2, flip: false }, { x: 610, y: FLOOR_2 + 2, flip: true },
    { x: 690, y: FLOOR_2 + 1, flip: false }, { x: 746, y: FLOOR_2 + 1, flip: false },
    { x: 832, y: FLOOR_2 + 2, flip: false }, { x: 922, y: FLOOR_2 + 2, flip: true },
  ],
  balcony: [stool(-62, true, FLOOR_2), stool(-28, true, FLOOR_2)],
};
const QUEUE = [438, 400, 362, 324].map((x) => ({ x, y: 5, flip: false }));
const COUNTER = [560, 668, 742].map((x) => ({ x, y: 0, flip: false }));

export const GUEST_LOOKS = 8;
export const STAFF_LOOKS = 6;

/** Bốn bước của một đơn đang mở, đúng thứ tự khách trải qua. */
export const STEPS = [
  { key: "new", label: "Đơn mới", statuses: ["awaiting_payment", "pending"] },
  { key: "making", label: "Đang làm", statuses: ["preparing"] },
  { key: "ready", label: "Xong, chờ giao", statuses: ["ready"] },
  { key: "unpaid", label: "Chờ thu tiền", statuses: ["served"] },
];
export const stepOf = ({ status }) => STEPS.find(({ statuses }) => statuses.includes(status))?.key;

const hash = (text) => [...text].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) >>> 0, 7);
export const staffLook = (name) => (hash(name) % STAFF_LOOKS) + 1;

/** Tên bàn do quán tự đặt ("4", "T2-05", "Ban công 1"), nên chỉ đoán được tầng; không rõ thì xếp ở tầng 1. */
function zonesFor(table) {
  if (/ban\s*công/i.test(table)) return ["balcony", "upper", "ground"];
  if (/(?:^|\s)(?:t|tầng|lầu)\s*2/i.test(table)) return ["upper", "ground", "balcony"];
  return ["ground", "upper", "balcony"];
}

/**
 * Khách đang ở quán: gọi tại quầy, hoặc quét mã trên bàn. Đơn đặt trên web mà chưa có bàn thì khách còn ở nơi khác,
 * không vẽ thành người. Hết chỗ trong hình thì thôi, số đơn vẫn đủ ở hàng bên dưới.
 */
export function placeGuests(orders) {
  const taken = new Set();
  const queue = [...QUEUE];
  const guests = [];
  for (const order of orders.filter(isOpenOrder).toSorted((a, b) => a.id - b.id)) {
    if (order.channel !== "counter" && !order.tableNumber) continue;
    let spot;
    if (order.fulfillment === "dine_in") {
      const table = order.tableNumber ?? "";
      for (const zone of zonesFor(table)) {
        const seats = SEATS[zone];
        const first = hash(table || String(order.id)) % seats.length;
        spot = seats.map((_, index) => seats[(first + index) % seats.length]).find((seat) => !taken.has(seat));
        if (spot) break;
      }
      taken.add(spot);
    } else {
      spot = queue.shift();
    }
    if (!spot) continue;
    const pose = order.fulfillment !== "dine_in" ? "stand" : order.status === "served" ? "sip" : order.id % 2 ? "phone" : "sit";
    guests.push({ order, ...spot, step: stepOf(order), image: `/quan-ly/khach-${(order.id % GUEST_LOOKS) + 1}-${pose}.webp` });
  }
  return guests;
}

/** Người đang trong ca đứng sau quầy; có đơn đang làm thì tay họ bận pha. */
export function placeStaff(shifts, orders) {
  const pose = orders.some(({ status }) => status === "preparing") ? "brew" : "stand";
  return shifts.filter(({ working }) => working).slice(0, COUNTER.length)
    .map(({ id, name }, index) => ({ id, name, ...COUNTER[index], image: `/quan-ly/nhan-vien-${staffLook(name)}-${pose}.webp` }));
}
