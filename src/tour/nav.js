// Lối đi trong nhà: chỗ nào đứng được, đi từ đây tới kia theo đường nào, cầu thang nối tầng nào.
import { FH, frontAt, HW, OPEN_FLOORS, ZB } from "./plan.js";

const BODY = 0.11; // nửa bề ngang của người và robot, nhỏ hơn hình vẽ để lách được lối hẹp
const CELL = 0.05;
const COLUMNS = Math.ceil((2 * HW) / CELL);
const ROWS = Math.ceil((frontAt(-HW) - ZB) / CELL);

/** Chỗ robot biết dẫn tới. */
export const SPOTS = {
  door: { floor: 0, x: 0, z: 3.1 },
  bar: { floor: 0, x: -0.1, z: 0.62 },
  tables: { floor: 0, x: -0.6, z: 2.2 },
  photo: { floor: 0, x: 0.75, z: 2.75 },
  sofa: { floor: 1, x: 0.35, z: 0.5 },
  blossom: { floor: 1, x: 0.8, z: -0.95 },
  balcony: { floor: 1, x: 0.35, z: 2.86 },
};

// Phần cố định của từng tầng mà không ai đi qua được: [trái, phải, sau, trước].
const FIXED = [
  [[-HW, HW, ZB, -2.45]], // cầu thang, vách, nhà vệ sinh
  [[-HW, 0.66, ZB, -3.24], [-HW, 1.36, -3.24, -2.46]],
  [[-1.24, 1.36, -3.27, -2.43]],
  [[-1.24, 0.52, -3.27, -2.43]],
];
const hasBalcony = (floor) => floor === 1 || floor === 2;
const glassAt = (x) => frontAt(x) - 1.27;
const DOORWAY = [0.05, 0.67]; // ô cửa lùa để mở ra ban công

// Cầu thang từ tầng i lên tầng i + 1, tính từ mặt sàn tầng i.
const STAIRS = [
  [[-1.355, 0, -2.3], [-1.355, 0.83, -3.3], [-1.3, 1.24, -3.6], [-0.98, 1.44, -3.65], [0.64, FH, -3.65], [0.95, FH, -3.65]],
  [[1.55, 0, -2.85], [-1.22, FH, -2.85], [-1.5, FH, -2.85]],
  [[1.55, 0, -2.85], [-1.22, FH, -2.85], [-1.5, FH, -2.85]],
].map((points) => points.map(([x, y, z]) => ({ x, y, z })));

/** Đầu cầu thang trên tầng này: { up, down }, thiếu nếu không có hoặc tầng trên chưa vào được. */
export function stairEnds(floor) {
  const below = STAIRS[floor - 1];
  return { up: floor + 1 < OPEN_FLOORS ? STAIRS[floor]?.[0] : undefined, down: below?.at(-1) };
}

/** items: đồ vật từ buildShop. Gọi refresh() mỗi khi đồ đổi chỗ. */
export function createNav(items) {
  let grids = [];

  function blocked(floor, x, z) {
    if (Math.abs(x) > HW - 0.2 - BODY || z < ZB + 0.2 + BODY) return true;
    if (z > frontAt(x) - (floor === 1 || floor === 2 ? 0.12 : 0.2) - BODY) return true;
    if (FIXED[floor].some(([left, right, rear, front]) => x > left - BODY && x < right + BODY && z > rear - BODY && z < front + BODY)) return true;
    return hasBalcony(floor) && Math.abs(z - glassAt(x)) < 0.08 + BODY && !(x > DOORWAY[0] + BODY && x < DOORWAY[1] - BODY);
  }
  function hits(item, x, z) {
    const { cos, sin } = item;
    const dx = x - item.x;
    const dz = z - item.z;
    const localX = cos * dx - sin * dz;
    const localZ = sin * dx + cos * dz;
    return item.solids.some(([left, right, rear, front]) => localX > left - BODY && localX < right + BODY && localZ > rear - BODY && localZ < front + BODY);
  }
  function gridOf(floor) {
    if (grids[floor]) return grids[floor];
    const obstacles = items
      .filter(({ userData: { item, solids } }) => item.floor === floor && !item.removed && item.name !== "Robot" && solids.length)
      .map(({ position, rotation, userData }) => ({ x: position.x, z: position.z, cos: Math.cos(rotation.y), sin: Math.sin(rotation.y), solids: userData.solids }));
    const grid = new Uint8Array(COLUMNS * ROWS);
    for (let row = 0; row < ROWS; row++) {
      for (let column = 0; column < COLUMNS; column++) {
        const x = -HW + (column + 0.5) * CELL;
        const z = ZB + (row + 0.5) * CELL;
        if (!blocked(floor, x, z) && !obstacles.some((item) => hits(item, x, z))) grid[row * COLUMNS + column] = 1;
      }
    }
    return (grids[floor] = grid);
  }
  const cellOf = (x, z) => {
    const column = Math.floor((x + HW) / CELL);
    const row = Math.floor((z - ZB) / CELL);
    return column < 0 || row < 0 || column >= COLUMNS || row >= ROWS ? -1 : row * COLUMNS + column;
  };
  const centre = (cell) => ({ x: -HW + ((cell % COLUMNS) + 0.5) * CELL, z: ZB + (Math.floor(cell / COLUMNS) + 0.5) * CELL });
  const isFree = (floor, x, z) => {
    const cell = cellOf(x, z);
    return cell >= 0 && gridOf(floor)[cell] === 1;
  };

  /** Ô trống gần nhất quanh một điểm. */
  function nearestFree(floor, { x, z }) {
    if (isFree(floor, x, z)) return cellOf(x, z);
    const grid = gridOf(floor);
    let best = -1;
    let shortest = Infinity;
    for (let cell = 0; cell < grid.length; cell++) {
      if (!grid[cell]) continue;
      const spot = centre(cell);
      const far = Math.hypot(spot.x - x, spot.z - z);
      if (far < shortest) [best, shortest] = [cell, far];
    }
    return best;
  }
  function clearLine(floor, a, b) {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL / 2));
    for (let i = 1; i < steps; i++) {
      if (!isFree(floor, a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps)) return false;
    }
    return true;
  }
  /** Đường đi trên một tầng: loang từ đích về, rồi nắn thẳng những đoạn không vướng. */
  function walk(floor, from, to) {
    const grid = gridOf(floor);
    const start = nearestFree(floor, from);
    const goal = nearestFree(floor, to);
    if (start < 0 || goal < 0) return null;
    const next = new Int32Array(grid.length).fill(-1);
    next[goal] = goal;
    const queue = [goal];
    for (let head = 0; head < queue.length && next[start] < 0; head++) {
      const cell = queue[head];
      const column = cell % COLUMNS;
      const open = (step, edge) => !edge && grid[cell + step] === 1;
      const left = open(-1, column === 0);
      const right = open(1, column === COLUMNS - 1);
      const up = open(-COLUMNS, false);
      const down = open(COLUMNS, false);
      const around = [left && -1, right && 1, up && -COLUMNS, down && COLUMNS];
      // Đi chéo chỉ khi hai ô kề đều trống, để không cắt góc bàn.
      if (left && up) around.push(-COLUMNS - 1);
      if (right && up) around.push(-COLUMNS + 1);
      if (left && down) around.push(COLUMNS - 1);
      if (right && down) around.push(COLUMNS + 1);
      for (const step of around) {
        if (!step || grid[cell + step] !== 1 || next[cell + step] >= 0) continue;
        next[cell + step] = cell;
        queue.push(cell + step);
      }
    }
    if (next[start] < 0) return null;
    const cells = [centre(start)];
    for (let cell = start; cell !== goal; cell = next[cell]) cells.push(centre(next[cell]));
    const path = [cells[0]];
    for (let i = 0; i < cells.length - 1; ) {
      let reach = i + 1;
      for (let ahead = Math.min(cells.length - 1, i + 60); ahead > i + 1; ahead--) {
        if (!clearLine(floor, cells[i], cells[ahead])) continue;
        reach = ahead;
        break;
      }
      path.push(cells[reach]);
      i = reach;
    }
    return path.map(({ x, z }) => ({ floor, x, y: 0, z }));
  }

  return {
    isFree,
    refresh() {
      grids = [];
    },
    /** Các chặng từ chỗ này tới chỗ kia, qua cầu thang nếu khác tầng. null khi bị đồ chắn kín. */
    route(from, to) {
      const path = [];
      let here = from;
      while (here.floor !== to.floor) {
        const goesUp = to.floor > here.floor;
        const lower = goesUp ? here.floor : here.floor - 1;
        const flight = STAIRS[lower].map((point) => ({ floor: lower, ...point }));
        if (!goesUp) flight.reverse();
        const approach = walk(here.floor, here, flight[0]);
        if (!approach) return null;
        path.push(...approach, ...flight);
        here = { floor: goesUp ? lower + 1 : lower, x: flight.at(-1).x, y: 0, z: flight.at(-1).z };
        path.push(here);
      }
      const last = walk(here.floor, here, to);
      return last && [...path, ...last];
    },
  };
}
