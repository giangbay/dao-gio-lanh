// Một người (hoặc robot) đi lại trong nhà. Không biết gì về hình dáng hay nút bấm.
import { FH } from "./plan.js";

const TURN = 12;

/** body: khối 3D được dời theo. at: chỗ bắt đầu { floor, x, z }. speed: mét mỗi giây. */
export function createWalker({ body, floors, nav, speed, at: start }) {
  const at = { floor: start.floor, x: start.x, y: 0, z: start.z };
  let path = [];
  let heading = body.rotation.y;
  let pending = null;
  const onStairs = () => at.y !== 0;

  function changeFloor(floor) {
    at.y += (at.floor - floor) * FH;
    if (Math.abs(at.y) < 1e-6) at.y = 0;
    at.floor = floor;
  }
  function place() {
    if (body.parent !== floors[at.floor]) floors[at.floor].add(body);
    body.position.set(at.x, at.y, at.z);
  }
  function face(dx, dz) {
    if (dx || dz) heading = Math.atan2(dx, dz);
  }
  function turnBody(seconds) {
    const gap = Math.atan2(Math.sin(heading - body.rotation.y), Math.cos(heading - body.rotation.y));
    if (Math.abs(gap) < 0.01) return false;
    body.rotation.y += gap * Math.min(1, seconds * TURN);
    return true;
  }
  place();

  return {
    at,
    onStairs,
    isWalking: () => path.length > 0,
    face,
    stop() {
      if (!onStairs()) path = [];
      pending = null;
    },
    jump(spot) {
      path = [];
      pending = null;
      Object.assign(at, { floor: spot.floor, x: spot.x, y: 0, z: spot.z });
      place();
    },
    /** Tự đi tới một chỗ. Đang giữa cầu thang thì đi hết cầu thang rồi mới tính đường. */
    travel(spot) {
      if (onStairs()) {
        pending = spot;
        return true;
      }
      const found = nav.route(at, spot);
      if (!found) return false;
      path = found;
      return true;
    },
    /** Bước theo hướng (dx, dz) do người chơi bấm. Vướng đồ thì trượt dọc theo. */
    push(dx, dz, seconds) {
      if (onStairs()) return false;
      path = [];
      pending = null;
      const length = Math.hypot(dx, dz);
      if (length < 0.05) return false;
      const step = (speed * seconds * Math.min(1, length)) / length;
      face(dx, dz);
      const x = at.x + dx * step;
      const z = at.z + dz * step;
      if (nav.isFree(at.floor, x, z)) Object.assign(at, { x, z });
      else if (nav.isFree(at.floor, x, at.z)) at.x = x;
      else if (nav.isFree(at.floor, at.x, z)) at.z = z;
      place();
      turnBody(seconds);
      return true;
    },
    /** Đi tiếp trên đường đã tính. Trả về true khi còn chuyển động. */
    step(seconds) {
      let left = speed * seconds * (onStairs() ? 0.8 : 1);
      while (path.length && left > 0) {
        const [next] = path;
        if (next.floor !== at.floor) changeFloor(next.floor);
        const dx = next.x - at.x;
        const dy = next.y - at.y;
        const dz = next.z - at.z;
        const far = Math.hypot(dx, dy, dz);
        if (Math.hypot(dx, dz) > 0.02) face(dx, dz);
        if (far <= left) {
          Object.assign(at, { x: next.x, y: next.y, z: next.z });
          path.shift();
          left -= far;
        } else {
          at.x += (dx / far) * left;
          at.y += (dy / far) * left;
          at.z += (dz / far) * left;
          left = 0;
        }
      }
      place();
      const turning = turnBody(seconds);
      if (!path.length && pending) {
        const spot = pending;
        pending = null;
        path = nav.route(at, spot) ?? [];
      }
      return path.length > 0 || turning;
    },
  };
}
