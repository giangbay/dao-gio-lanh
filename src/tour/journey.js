// Phóng to là đi một chuyến qua từng góc quán: từ ngoài phố, qua cửa, quanh tầng 1, theo cầu thang lên tầng 2, rồi ra ban công đón giao thừa.
// depth là chỗ đang đứng trên đường: 0 thấy cả căn nhà, mỗi số nguyên là một góc có tên. Không dùng three, nên kiểm thử được riêng.
import { fitRadius, wholeHouse } from "./floors.js";
import { FH } from "./plan.js";

/** Các góc theo thứ tự đi. floor: thuộc tầng nào. */
export const STOPS = [
  { id: "house", label: "Cả căn nhà", note: "Cuộn tiếp để vào quán" },
  { id: "street", label: "Trước cửa", note: "448 Tây Sơn, Đống Đa" },
  { id: "aisle", label: "Lối vào", note: "Đi thẳng là tới quầy", floor: 1 },
  { id: "bar", label: "Quầy bar", note: "Gọi món, xem pha chế", floor: 1 },
  { id: "photo", label: "Góc chụp ảnh", note: "Phông 2027 cạnh cửa kính", plain: "Cửa kính nhìn ra phố", floor: 1 },
  { id: "tables", label: "Bàn cao", note: "Ba bàn, mười hai ghế", floor: 1 },
  { id: "stairs", label: "Cầu thang", note: "Lối lên tầng 2", floor: 1 },
  { id: "sofa", label: "Sofa xanh", note: "Bốn dãy sofa, tường gạch", floor: 2 },
  { id: "blossom", label: "Cây hoa đào", note: "Cạnh bàn tiệc năm mới", plain: "Giữa tầng 2", floor: 2 },
  { id: "balcony", label: "Ban công", note: "Năm ghế nhìn xuống phố", floor: 2 },
  { id: "midnight", label: "Giao thừa 2027", note: "", plain: "Căn nhà lúc lên đèn" },
];
export const HIGHEST = -0.2; // lùi ra xa hết cỡ
export const DEEPEST = STOPS.length - 1;

/**
 * Các mốc của máy quay. at: đang ở góc số mấy; eye: chỗ đặt máy; look: chỗ nhìn vào; fov: góc nhìn khi khung nằm ngang;
 * inside: đứng trong nhà, tường và trần hiện đủ; night: 0 là ban ngày, 1 là nửa đêm; wide: nửa bề ngang phải lọt khung khi đứng ngoài nhà.
 */
const MARKS = [
  { at: 1, eye: [1.5, 1.75, 11.4], look: [0, 2.3, 3.8], fov: 40, night: 0.3, wide: 2.9 },
  { at: 1.55, eye: [0.1, 1.6, 6], look: [0, 1.35, 1], fov: 54, night: 0.38, inside: true },
  { at: 2, eye: [-0.2, 1.75, 3.3], look: [0.05, 1.05, -0.6], fov: 64, night: 0.45, inside: true },
  { at: 3, eye: [-0.85, 1.95, 1.75], look: [0.75, 1.15, -0.75], fov: 62, night: 0.45, inside: true },
  { at: 4, eye: [-1.2, 1.85, 0.95], look: [1.3, 1.1, 2.75], fov: 60, night: 0.5, inside: true },
  { at: 5, eye: [1.3, 2.12, 0.5], look: [-1.1, 0.8, 2.45], fov: 64, night: 0.5, inside: true },
  { at: 6, eye: [-0.72, 1.8, 1.05], look: [-1.12, 1.1, -2.4], fov: 58, night: 0.5, inside: true },
  { at: 6.32, eye: [-1.2, 2.3, -1.9], look: [-1.15, 1.75, -3.7], fov: 68, night: 0.5, inside: true },
  { at: 6.52, eye: [-1, 3.35, -3.35], look: [0.7, 3.5, -3.64], fov: 70, night: 0.52, inside: true },
  { at: 6.68, eye: [0.35, 4.5, -3.6], look: [1.6, 4.7, -2.5], fov: 68, night: 0.54, inside: true },
  { at: 6.84, eye: [1.2, 5.05, -3.1], look: [0.85, 4.7, -1.1], fov: 66, night: 0.55, inside: true },
  { at: 7, eye: [0.3, FH + 1.95, -1.95], look: [-0.5, FH + 0.85, 1.4], fov: 66, night: 0.55, inside: true },
  { at: 8, eye: [-1.05, FH + 1.72, -1.85], look: [1.2, FH + 1.2, 0.05], fov: 64, night: 0.62, inside: true },
  { at: 8.6, eye: [-0.15, FH + 1.7, -0.2], look: [0.4, FH + 1.4, 2.9], fov: 61, night: 0.72, inside: true },
  { at: 8.82, eye: [0.36, FH + 1.8, 1.9], look: [0.36, FH + 1.5, 5], fov: 62, night: 0.8, inside: true },
  { at: 9, eye: [0.4, FH + 1.85, 2.72], look: [-0.35, FH + 1.35, 6.4], fov: 68, night: 0.86, inside: true },
  { at: 9.25, eye: [0.4, FH + 1.95, 4.4], look: [0.1, FH + 1.95, 8], fov: 58, night: 0.92, inside: true },
  { at: 9.5, eye: [1.9, FH + 2.2, 7.6], look: [-1.4, FH + 4.4, 6.4], fov: 58, night: 0.97, wide: 1 },
  { at: 9.75, eye: [1.7, FH + 1.9, 10.8], look: [-0.3, FH + 1.6, 5.4], fov: 48, night: 1, wide: 2.2 },
  { at: 10, eye: [-4.2, 2.9, 15.6], look: [0.2, 5.3, 0.5], fov: 44, night: 1, wide: 4.2 },
];

const mix = (from, to, part) => from + (to - from) * part;
const smooth = (t) => t * t * (3 - 2 * t);
const rad = Math.PI / 180;

/** Khung dọc như điện thoại thì mở góc nhìn theo chiều cao, để bề ngang vẫn thấy gần như trên máy tính. */
function lens(fov, aspect) {
  const across = Math.tan((fov / 2) * rad) * 1.45;
  return Math.min(84, Math.max(fov, (2 * Math.atan(across / aspect)) / rad));
}
function houseMark(aspect) {
  const { x, y, z, radius, theta, phi } = wholeHouse(aspect);
  const flat = radius * Math.sin(phi);
  return { at: 0, eye: [x + flat * Math.sin(theta), y + radius * Math.cos(phi), z + flat * Math.cos(theta)], look: [x, y, z], fov: 40, night: 0 };
}
/** Đứng ngoài nhà mà khung hẹp thì lùi thẳng ra sau cho đủ bề ngang. */
function standBack(mark, aspect) {
  if (!mark.wide) return { ...mark, fov: lens(mark.fov, aspect) };
  const reach = Math.hypot(...mark.eye.map((value, axis) => value - mark.look[axis]));
  const far = Math.max(1, fitRadius(0, mark.wide, aspect) / reach);
  return { ...mark, eye: mark.eye.map((value, axis) => mix(mark.look[axis], value, far)) };
}
const prepared = new Map();
function marksFor(aspect) {
  const key = Math.round(aspect * 50);
  if (!prepared.has(key)) prepared.set(key, [houseMark(aspect), ...MARKS.map((mark) => standBack(mark, aspect))]);
  return prepared.get(key);
}

/** Đường cong đi qua đủ các mốc, không gãy khúc ở mốc nào. */
function curve(marks, index, part, read) {
  const [before, from, to, after] = [index - 1, index, index + 1, index + 2].map((i) => marks[Math.min(marks.length - 1, Math.max(0, i))]);
  const span = to.at - from.at;
  const slope = (a, b) => (b.at === a.at ? 0 : ((read(b) - read(a)) / (b.at - a.at)) * span);
  const [p, q] = [part * part, part * part * part];
  return (2 * q - 3 * p + 1) * read(from) + (q - 2 * p + part) * slope(before, to) + (3 * p - 2 * q) * read(to) + (q - p) * slope(from, after);
}

/** Máy quay ở độ sâu depth: chỗ nhìn vào, khoảng cách, hai góc xoay, góc nhìn, trời tối tới đâu, đang trong nhà hay ngoài. */
export function poseAt(depth, aspect) {
  const marks = marksFor(aspect);
  const clamped = Math.min(DEEPEST, Math.max(0, depth));
  // Qua mỗi góc thì chậm lại một nhịp để kịp nhìn.
  const whole = Math.min(DEEPEST - 1, Math.floor(clamped));
  const spot = whole + mix(clamped - whole, smooth(clamped - whole), 0.55);
  let index = marks.findIndex((mark) => mark.at > spot) - 1;
  if (index < 0) index = marks.length - 2;
  const [from, to] = [marks[index], marks[index + 1]];
  const part = (spot - from.at) / (to.at - from.at);
  const [eye, look] = ["eye", "look"].map((name) => [0, 1, 2].map((axis) => curve(marks, index, part, (mark) => mark[name][axis])));
  const [dx, dy, dz] = eye.map((value, axis) => value - look[axis]);
  const radius = Math.hypot(dx, dy, dz) * Math.exp(Math.max(0, -depth));
  const near = part < 0.5 ? from : to;
  return { x: look[0], y: look[1], z: look[2], radius, theta: Math.atan2(dx, dz), phi: Math.acos(dy / Math.hypot(dx, dy, dz)), fov: mix(from.fov, to.fov, part), night: mix(from.night, to.night, part), inside: Boolean(near.inside) };
}

export const stopAt = (depth) => Math.min(DEEPEST, Math.max(0, Math.round(depth)));
export const floorAt = (depth) => STOPS[stopAt(depth)].floor ?? null;
/** Góc đầu tiên của một tầng, để từ khung nhìn cả tầng đi tiếp vào chuyến tham quan. */
export const entryOf = (floor) => STOPS.findIndex((stop) => stop.floor === floor);
