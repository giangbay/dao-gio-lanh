// Sắp xếp đồ trong mô hình: chọn, dời, xoay, đổi tầng, khoá, xoá. Bố trí chỉ lưu trên máy của người xem.
import { FH, frontAt, HW, OPEN_FLOORS, ZB } from "./plan.js";

export const STORAGE_KEY = "cafe448-bo-tri-3d-v2"; // đổi bố trí gốc thì tăng số, để bản khách lưu theo bố trí cũ không áp nhầm

// Cầu thang và ô trống trên sàn của từng tầng: [trái, phải, sau, trước].
const STAIRWELLS = [
  [[-1.85, 0.7, -4.1, -2.4], [0.7, 1.85, -4.1, -2.45]],
  [[-1.85, 0.7, -4.1, -3.2], [-1.55, 1.6, -3.35, -2.4]],
  [[-1.55, 1.6, -3.35, -2.4]],
  [[-1.4, 0.7, -3.4, -2.4]],
];
const GAP = 0.2;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** Chỗ hợp lệ gần nhất cho một món đồ. Đồ treo tường (hung) còn có hướng quay (turn) theo bức tường. */
export function clampSpot({ floor, x: wantedX, z: wantedZ, hung = false }) {
  const side = HW - 0.3;
  const back = ZB + 0.35;
  let x = clamp(wantedX, -side, side);
  let z = wantedZ;
  for (const [left, right, rear, front] of STAIRWELLS[floor]) {
    const inside = x > left - GAP && x < right + GAP && z > rear - GAP && z < front + GAP;
    if (!inside) continue;
    const exits = [[left - GAP, z], [right + GAP, z], [x, rear - GAP], [x, front + GAP]]
      .filter(([exitX, exitZ]) => Math.abs(exitX) <= side && exitZ >= back)
      .sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z));
    if (exits.length) [x, z] = exits[0];
  }
  z = clamp(z, back, frontAt(x) - 0.3);
  if (!hung) return { x, z };
  const walls = [
    { gap: x + HW, spot: { x: -HW + 0.2, z, turn: Math.PI / 2 } },
    { gap: HW - x, spot: { x: HW - 0.2, z, turn: -Math.PI / 2 } },
    { gap: z - ZB, spot: { x, z: ZB + 0.2, turn: 0 } },
  ];
  return walls.sort((a, b) => a.gap - b.gap)[0].spot;
}

const isLayout = (value, count) =>
  Array.isArray(value) &&
  value.length === count &&
  value.every((spot) => spot && [0, 1, 2, 3].includes(spot.floor) && [spot.x, spot.z, spot.turn].every(Number.isFinite));

/** say: báo cho người xem một câu ngắn. Đọc lại bố trí đã lưu ngay khi tạo. */
export function createFurniture({ floors, items, storage, say }) {
  let selected = null;
  const deleted = []; // theo thứ tự xoá, món xoá sau được khôi phục trước
  const info = (item) => item.userData.item;
  const present = () => items.filter((item) => !info(item).removed);

  const capture = (item) => ({
    floor: info(item).floor,
    x: item.position.x,
    z: item.position.z,
    turn: item.rotation.y,
    locked: Boolean(info(item).locked),
    removed: Boolean(info(item).removed),
  });
  function putBack(item, spot) {
    Object.assign(info(item), { floor: spot.floor, removed: spot.removed });
    item.position.set(spot.x, 0, spot.z);
    item.rotation.y = spot.turn;
    if (spot.removed) item.parent?.remove(item);
    else floors[spot.floor].add(item);
  }
  const original = items.map(capture);

  function save() {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(items.map(capture)));
    } catch {
      // Trình duyệt chặn lưu: bố trí vẫn dùng được tới khi rời trang.
    }
  }
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    if (isLayout(saved, items.length)) {
      items.forEach((item, index) => {
        const spot = { ...saved[index], removed: Boolean(saved[index].removed) };
        putBack(item, spot);
        info(item).locked = Boolean(spot.locked);
        if (spot.removed) deleted.push(item);
      });
    }
  } catch {
    // Chưa lưu lần nào, hoặc dữ liệu hỏng: giữ bố trí gốc.
  }

  /** Món đang chọn, nếu được phép sửa. Không thì nói lý do. */
  function editable() {
    if (!selected) say("Bấm vào một món đồ để chọn trước");
    else if (info(selected).locked) say("Đồ vật đang khoá");
    else return selected;
    return null;
  }

  return {
    save,
    select(item) {
      selected = item;
    },
    selected: () => selected,
    moveTo(item, x, z) {
      if (info(item).locked) return;
      const spot = clampSpot({ floor: info(item).floor, x, z, hung: info(item).hung });
      item.position.x = spot.x;
      item.position.z = spot.z;
      if (spot.turn !== undefined) item.rotation.y = spot.turn;
    },
    rotate(angle = Math.PI / 4) {
      const item = editable();
      if (!item || info(item).hung) return;
      item.rotation.y += angle;
      save();
    },
    changeFloor(step) {
      const item = editable();
      const next = item && info(item).floor + step;
      if (!item || next < 0 || next >= OPEN_FLOORS) return;
      info(item).floor = next;
      floors[next].add(item);
      const spot = clampSpot({ floor: next, x: item.position.x, z: item.position.z, hung: info(item).hung });
      item.position.x = spot.x;
      item.position.z = spot.z;
      // Bắt đầu ở độ cao cũ, vòng vẽ sẽ đưa về mặt sàn mới.
      item.position.y -= step * FH;
      say(`${info(item).name}: đã chuyển ${step > 0 ? "lên" : "xuống"} tầng ${next + 1}`);
      save();
    },
    toggleLock() {
      if (!selected) return;
      info(selected).locked = !info(selected).locked;
      say(`${info(selected).name}: ${info(selected).locked ? "đã khoá" : "đã mở khoá"}`);
      save();
    },
    remove() {
      const item = editable();
      if (!item) return;
      info(item).removed = true;
      item.parent?.remove(item);
      deleted.push(item);
      selected = null;
      say(`Đã xoá ${info(item).name}. Có thể khôi phục trong menu`);
      save();
    },
    restore() {
      const item = deleted.pop();
      if (!item) return;
      info(item).removed = false;
      floors[info(item).floor].add(item);
      selected = item;
      say(`Đã khôi phục ${info(item).name}`);
      save();
    },
    toggleLockAll() {
      const lock = !present().every((item) => info(item).locked);
      present().forEach((item) => (info(item).locked = lock));
      say(lock ? "Đã khoá tất cả đồ vật" : "Đã mở khoá tất cả");
      save();
    },
    reset() {
      const loose = items.filter((item) => !info(item).locked);
      loose.forEach((item) => {
        putBack(item, original[items.indexOf(item)]);
        const index = deleted.indexOf(item);
        if (index >= 0) deleted.splice(index, 1);
      });
      say(`Đã đặt lại ${loose.length} đồ vật chưa khoá`);
      save();
    },
    state() {
      const shown = present();
      return {
        selected: selected && { name: info(selected).name, floor: info(selected).floor, locked: Boolean(info(selected).locked), hung: info(selected).hung },
        removed: deleted.length,
        allLocked: shown.length > 0 && shown.every((item) => info(item).locked),
      };
    },
  };
}
