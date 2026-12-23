// Phóng to khi đang xem cả nhà là bay thẳng từ trên xuống: qua tầng 4, tầng 3, tầng 2 rồi dừng ở tầng 1.
// depth là độ sâu: 0 là thấy cả căn nhà, càng lớn càng xuống thấp. Không dùng three, nên kiểm thử được riêng.
import { fitRadius, wholeHouse } from "./floors.js";
import { FH } from "./plan.js";

const TOP = 0.6; // từ cả căn nhà tới sát tầng 4
const STEP = 0.5; // mỗi tầng tiếp theo
export const HIGHEST = -0.2; // lùi ra xa hết cỡ
export const GROUND = TOP + 3 * STEP; // đã xuống tới tầng 1
export const DEEPEST = GROUND + 1.2; // sát mặt sàn tầng 1
const DOWNWARD = 0.3; // hướng nhìn khi bay xuống, gần như thẳng từ trên
const TURN = 2 * Math.PI;

const mix = (from, to, part) => from + (to - from) * part;
const smooth = (t) => t * t * (3 - 2 * t);

export const depthOf = (floor) => TOP + (4 - floor) * STEP;

/** Tầng đang ở trước mặt, hoặc null khi còn thấy cả căn nhà. */
export function floorAt(depth) {
  if (depth < TOP * 0.55) return null;
  return Math.max(1, 4 - Math.round(Math.max(0, depth - TOP) / STEP));
}

/** Chỗ máy quay nhìn vào, khoảng cách, và cut: các tầng cao hơn cut đã tan đi (cut 2,5 là tầng 3 đang tan một nửa). */
export function diveView(depth, aspect) {
  const whole = wholeHouse(aspect);
  if (depth <= 0) return { y: whole.y, radius: whole.radius * Math.exp(-depth), cut: 4 };
  // Nhà dài 8,4 m, rộng 3,9 m: màn hình dọc thì nhà nằm dọc, màn hình ngang thì nhà nằm ngang.
  const near = aspect < 1 ? fitRadius(4.5, 2.4, aspect) : fitRadius(2.5, 4.8, aspect);
  if (depth < TOP) {
    const part = smooth(depth / TOP);
    return { y: mix(whole.y, 3 * FH + 0.9, part), radius: mix(whole.radius, near, part), cut: 4 };
  }
  const passed = Math.min(3, (depth - TOP) / STEP);
  const floor = Math.floor(passed);
  const gone = floor + smooth(passed - floor);
  return { y: (3 - gone) * FH + 0.9, radius: Math.max(3, near * Math.exp(-Math.max(0, depth - GROUND))), cut: 4 - gone };
}

/** Khi bay xuống thì nghiêng dần về phía nhìn từ trên và xoay căn nhà cho khớp khung hình; bay lên thì ngẩng lại. Khách tự xoay thêm vẫn được. */
export function diveAngles({ theta, phi }, change, depth, aspect) {
  if (depth <= 0 || depth > GROUND) return { theta, phi };
  const part = 1 - Math.exp(-1.9 * Math.abs(change));
  const whole = wholeHouse(aspect);
  if (change <= 0) return { theta, phi: mix(phi, whole.phi, part) };
  const facing = aspect < 1 ? 0 : -Math.PI / 2;
  return { theta: mix(theta, facing + Math.round((theta - facing) / TURN) * TURN, part), phi: mix(phi, DOWNWARD, part) };
}
