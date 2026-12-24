// Đồ trang trí đón năm mới 2027. Tách riêng để hết mùa thì cả nhà trở lại như thường, bàn ghế và lối đi giữ nguyên.
import * as THREE from "three";
import { HW, TH, ZF0, ZF1 } from "./plan.js";
import { add, box, cyl, drawTexture, group, matte, onWall, place, random, sph } from "./shapes.js";

const NAVY = 0x17356f;
const GOLD = 0xe6b54a;
const CREAM = 0xf7e6bf;
const PINK = 0xf08fb0;
const RED = 0xb3202c;
const WHITE = 0xfaf6ec;
const PALETTE = [NAVY, GOLD, CREAM, WHITE, GOLD, PINK];

const glow = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
const quiet = (mesh) => Object.assign(mesh, { castShadow: false });

/** Nét của từng chữ số trong khung rộng 0,64, cao 1. Mỗi nét là một dãy điểm, uốn cong hoặc thẳng. */
const STROKES = {
  0: [{ bend: true, closed: true, at: [[0, 1], [0.27, 0.8], [0.3, 0.5], [0.27, 0.2], [0, 0], [-0.27, 0.2], [-0.3, 0.5], [-0.27, 0.8]] }],
  2: [{ bend: true, at: [[-0.28, 0.74], [-0.17, 0.95], [0.08, 1], [0.27, 0.83], [0.22, 0.58], [0, 0.32], [-0.29, 0]] }, { at: [[-0.29, 0], [0.3, 0]] }],
  7: [{ at: [[-0.29, 1], [0.3, 1]] }, { bend: true, at: [[0.3, 1], [0.1, 0.62], [-0.02, 0.3], [-0.06, 0]] }],
};

/** Chữ số phồng như bóng kiếng. size là chiều cao. */
export function digits(parent, text, size, material, x = 0, y = 0, z = 0) {
  const line = group(parent, x, y, z);
  [...text].forEach((letter, index) => {
    const left = (index - (text.length - 1) / 2) * size * 0.8;
    for (const { at, bend, closed } of STROKES[letter]) {
      const points = at.map(([px, py]) => new THREE.Vector3(left + px * size, py * size, 0));
      const path = bend ? new THREE.CatmullRomCurve3(points, Boolean(closed), "centripetal") : new THREE.LineCurve3(...points);
      add(line, new THREE.TubeGeometry(path, bend ? 22 : 2, size * 0.085, 8, Boolean(closed)), material);
      if (!closed) [points[0], points.at(-1)].forEach((end) => add(line, new THREE.SphereGeometry(size * 0.085, 8, 6), material, end.x, end.y, end.z));
    }
  });
  return line;
}

/** Dây bóng bay chạy theo một dãy điểm, dày vừa phải, to nhỏ xen nhau. */
function balloons(parent, path, count, seed, colors = PALETTE, big = 0.13) {
  const r = random(seed);
  const curve = new THREE.CatmullRomCurve3(path.map((point) => new THREE.Vector3(...point)));
  const paints = colors.map((color) => matte(color, 0.32));
  for (let i = 0; i < count; i++) {
    const { x, y, z } = curve.getPoint(i / (count - 1));
    const size = big * (0.5 + r() * 0.55);
    const ball = add(parent, new THREE.SphereGeometry(size, 12, 9), paints[(i + Math.floor(r() * 2)) % paints.length], x + (r() - 0.5) * big, y + (r() - 0.5) * big, z + (r() - 0.5) * big, 1, 1.12, 1);
    ball.castShadow = i % 3 === 0;
  }
}

/** Dây đèn võng giữa hai điểm. */
function festoon(parent, from, to, sag, bulbs, color = 0xffd98a, size = 0.03) {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const middle = a.clone().add(b).multiplyScalar(0.5);
  middle.y -= sag * 2;
  const curve = new THREE.QuadraticBezierCurve3(a, middle, b);
  quiet(add(parent, new THREE.TubeGeometry(curve, 10, 0.006, 3), glow(0x3b2a20)));
  const light = glow(color);
  for (let i = 1; i <= bulbs; i++) {
    const { x, y, z } = curve.getPoint(i / (bulbs + 1));
    quiet(add(parent, new THREE.SphereGeometry(size, 6, 5), light, x, y - size, z));
  }
}

/** Đèn lồng đỏ viền vàng. */
function lantern(parent, x, y, z, size = 0.13) {
  const g = group(parent, x, y, z);
  quiet(add(g, new THREE.SphereGeometry(size, 14, 10), new THREE.MeshStandardMaterial({ color: 0xd8392f, emissive: 0xa3200f, roughness: 0.6, toneMapped: false }), 0, 0, 0, 1, 0.82, 1));
  [-1, 1].forEach((side) => quiet(cyl(g, size * 0.45, size * 0.45, size * 0.16, matte(GOLD, 0.4), 0, side * size * 0.8, 0, 10)));
  quiet(cyl(g, 0.008, 0.02, size * 0.9, matte(GOLD, 0.5), 0, -size * 1.4, 0, 5));
  quiet(cyl(g, 0.004, 0.004, size * 1.2, matte(0x3b2a20), 0, size * 1.45, 0, 4));
}

/** Mũ giấy hình nón. */
export function partyHat(parent, x, y, z, size = 0.09, color = NAVY) {
  quiet(add(parent, new THREE.ConeGeometry(size * 0.55, size * 1.5, 12), matte(color, 0.5), x, y + size * 0.75, z));
  quiet(add(parent, new THREE.SphereGeometry(size * 0.2, 6, 5), matte(GOLD, 0.4), x, y + size * 1.55, z));
}

/** Đèn nến và mũ giấy trên mặt bàn cao y. */
export function dressTable(parent, y, width, depth) {
  box(parent, Math.max(width, depth) === width ? 0.2 : width, 0.006, Math.max(width, depth) === width ? depth : 0.2, matte(GOLD, 0.5), 0, y + 0.004, 0).castShadow = false;
  cyl(parent, 0.045, 0.045, 0.1, matte(WHITE, 0.4), 0, y + 0.05, 0, 12);
  quiet(add(parent, new THREE.SphereGeometry(0.026, 8, 6), glow(0xffc765), 0, y + 0.125, 0, 1, 1.5, 1));
  partyHat(parent, -width * 0.3, y, depth * 0.18, 0.08, RED);
  partyHat(parent, width * 0.3, y, -depth * 0.18, 0.08, NAVY);
}

/** Màn hình treo ở cuối tầng 1. */
export const newYearScreen = () => drawTexture(512, 284, (c, w, h) => {
  c.fillStyle = "#12244f";
  c.fillRect(0, 0, w, h);
  const r = random(17);
  for (let i = 0; i < 70; i++) {
    c.fillStyle = ["#e6b54a", "#f7e6bf", "#f08fb0"][i % 3];
    c.fillRect(r() * w, r() * h, 4, 4);
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#ffd36b";
  c.font = '800 150px "Be Vietnam Pro", Arial, sans-serif';
  c.fillText("2027", w / 2, h * 0.42);
  c.fillStyle = "#ffffff";
  c.font = '600 38px "Be Vietnam Pro", Arial, sans-serif';
  c.fillText("Chúc mừng năm mới", w / 2, h * 0.82);
});

/** Góc chụp ảnh ở tường phải, ngay cạnh cửa: phông vòm xanh, số 2027 bóng kiếng, bục tròn thấp. */
function photoCorner(floor) {
  const g = onWall(floor, 2.8, "r", "Góc chụp ảnh 2027");
  g.userData.item.hung = false;
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, 0);
  shape.lineTo(-0.5, 1.7);
  shape.absarc(0, 1.7, 0.5, Math.PI, 0, true);
  shape.lineTo(0.5, 0);
  shape.closePath();
  add(g, new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false, curveSegments: 20 }), matte(NAVY, 0.7), 0, 0.02, 0.01);
  const rim = new THREE.CurvePath();
  rim.add(new THREE.LineCurve3(new THREE.Vector3(-0.5, 0, 0), new THREE.Vector3(-0.5, 1.7, 0)));
  rim.add(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => new THREE.Vector3(-Math.cos((i / 12) * Math.PI) * 0.5, 1.7 + Math.sin((i / 12) * Math.PI) * 0.5, 0))));
  rim.add(new THREE.LineCurve3(new THREE.Vector3(0.5, 1.7, 0), new THREE.Vector3(0.5, 0, 0)));
  add(g, new THREE.TubeGeometry(rim, 60, 0.022, 6), matte(GOLD, 0.35), 0, 0.02, 0.07);
  const foil = matte(0xe2a02c, 0.3, { emissive: 0x7a4c0c });
  digits(g, "20", 0.44, foil, 0, 1.28, 0.12);
  digits(g, "27", 0.44, foil, 0, 0.72, 0.12);
  cyl(g, 0.46, 0.48, 0.07, matte(WHITE, 0.5), 0, 0.035, 0.26, 28);
  cyl(g, 0.465, 0.465, 0.012, matte(GOLD, 0.4), 0, 0.076, 0.26, 28);
  balloons(g, [[-0.42, 0.12, 0.16], [-0.46, 0.7, 0.14], [-0.47, 1.4, 0.14], [-0.38, 2.02, 0.14], [0.05, 2.3, 0.13]], 26, 5);
  balloons(g, [[0.42, 0.1, 0.18], [0.45, 0.45, 0.14], [0.42, 0.8, 0.12]], 9, 9);
}

/** Bàn tiệc tầng 2: khăn xanh, tháp ly nước ép, khay trái cây. */
function buffet(floor) {
  const g = place(floor, 1.5, 0.08, -Math.PI / 2, "Bàn tiệc năm mới");
  box(g, 1.12, 0.74, 0.42, matte(NAVY, 0.85), 0, 0.37, 0);
  box(g, 1.16, 0.03, 0.46, matte(WHITE, 0.5), 0, 0.755, 0);
  for (let i = 0; i < 7; i++) sph(g, 0.055, matte(GOLD, 0.5), -0.48 + i * 0.16, 0.66, 0.215, 1.5, 0.9, 0.35).castShadow = false;
  const glass = matte(0xeaf6fb, 0.1, { transparent: true, opacity: 0.45 });
  const juices = [0xf4a024, 0xe85d4a, 0xf2c14e, 0x9ccc65].map((color) => matte(color, 0.3));
  [[3, 0.77], [2, 0.88], [1, 0.99]].forEach(([side, y], level) => {
    for (let a = 0; a < side; a++) {
      for (let b = 0; b < side; b++) {
        const [x, z] = [(a - (side - 1) / 2) * 0.1, (b - (side - 1) / 2) * 0.1];
        quiet(cyl(g, 0.038, 0.03, 0.1, glass, x, y + 0.05, z, 10));
        quiet(cyl(g, 0.033, 0.028, 0.07, juices[(a + b + level) % 4], x, y + 0.045, z, 10));
      }
    }
  });
  [[-0.38, 0xe85d4a], [0.38, 0xf4a024]].forEach(([x, color], side) => {
    cyl(g, 0.02, 0.05, 0.12, matte(GOLD, 0.4), x, 0.83, 0, 10);
    cyl(g, 0.15, 0.15, 0.015, matte(WHITE, 0.4), x, 0.895, 0, 20);
    const r = random(31 + side);
    for (let i = 0; i < 9; i++) sph(g, 0.036, matte(i % 3 ? color : 0x7cb342, 0.45), x + (r() - 0.5) * 0.18, 0.93 + (i > 5 ? 0.05 : 0), (r() - 0.5) * 0.18).castShadow = false;
  });
}

/** Trang trí cố định: thảm, dây đèn, đèn lồng, bóng bay, mặt tiền. */
export function trimHouse({ floors, fronts }) {
  const [one, two] = floors;
  photoCorner(one);
  buffet(two);

  // ----- tầng 1 -----
  for (let i = 0; i < 5; i++) {
    const [z, next] = [-0.35 + i * 0.75, 0.05 + i * 0.75];
    festoon(one, [i % 2 ? 1.7 : -1.7, 2.95, z], [i % 2 ? -1.7 : 1.7, 2.95, next], 0.16, 13);
  }
  // Cờ dây chữ nhật nhỏ trên quầy bar.
  const flags = [RED, GOLD, NAVY, CREAM].map((color) => matte(color, 0.7, { side: THREE.DoubleSide }));
  for (let i = 0; i < 13; i++) {
    const t = (i + 0.5) / 13;
    const flag = new THREE.Shape([new THREE.Vector2(-0.075, 0), new THREE.Vector2(0.075, 0), new THREE.Vector2(0, -0.17)]);
    quiet(add(one, new THREE.ShapeGeometry(flag), flags[i % 4], -0.62 + t * 2.3, 2.42 - Math.sin(t * Math.PI) * 0.16, 0.2));
  }
  balloons(one, [[-1.66, 2.1, 3.55], [-1.6, 2.6, 3.4], [-1.1, 2.78, 3.62], [-0.5, 2.82, 3.6]], 20, 13);

  // ----- tầng 2 -----
  for (let i = 0; i < 4; i++) festoon(two, [i % 2 ? 1.7 : -1.7, 2.98, -1.9 + i * 1.05], [i % 2 ? -1.7 : 1.7, 2.98, -1.35 + i * 1.05], 0.14, 12);
  [[0.35, -1.3], [0.35, 0.35], [0.35, 1.7]].forEach(([x, z], index) => lantern(two, x, 2.5 - (index % 2) * 0.12, z, 0.16));
  balloons(two, [[-1.72, 2.35, -2.2], [-1.1, 2.5, -2.24], [-0.4, 2.42, -2.22], [0.3, 2.5, -2.24], [0.85, 2.3, -2.2]], 26, 23);

  // ----- mặt tiền và ban công -----
  const middle = (ZF0 + ZF1) / 2;
  const length = Math.hypot(2 * HW, ZF0 - ZF1);
  const door = group(fronts[0], 0, 0, middle, TH);
  [-1, 1].forEach((side) => {
    balloons(door, [[side * 1.86, 0.1, 0.3], [side * 1.82, 0.8, 0.3], [side * 1.86, 1.5, 0.28], [side * 1.78, 2.15, 0.3]], 20, side > 0 ? 41 : 43, PALETTE, 0.15);
    // Chậu cây hai bên bậc cửa.
    cyl(door, 0.15, 0.11, 0.3, matte(RED, 0.6), side * 1.3, 0.02, 0.62, 14);
    [0.5, 0.36, 0.22].forEach((size, i) => add(door, new THREE.ConeGeometry(size * 0.42, 0.34, 12), matte(0x2f7d4b, 0.9), side * 1.3, 0.32 + i * 0.2, 0.62));
    quiet(add(door, new THREE.SphereGeometry(0.04, 8, 6), glow(0xffd36b), side * 1.3, 0.96, 0.62));
  });
  const rail = group(fronts[1], 0, 0, middle, TH);
  digits(rail, "2027", 0.72, new THREE.MeshStandardMaterial({ color: 0xd98a1a, emissive: 0xc9780f, roughness: 0.5 }), 0, 0.17, 0.08);
  festoon(rail, [-length / 2 + 0.1, 1.06, 0], [0, 1.06, 0.02], 0.08, 11);
  festoon(rail, [0, 1.06, 0.02], [length / 2 - 0.1, 1.06, 0], 0.08, 11);
  festoon(rail, [-length / 2 + 0.1, 2.95, -0.1], [length / 2 - 0.1, 2.95, -0.1], 0.1, 0);
  [-1.45, -0.72, 0, 0.72, 1.45].forEach((x) => lantern(rail, x, 2.55 - (1 - Math.abs(x) / 1.5) * 0.1, -0.1, 0.15));
}

/** Dây đèn, bao lì xì và đèn lồng nhỏ trên cây hoa đào (gốc cây ở giữa g). */
export function trimBlossom(g) {
  const r = random(77);
  const light = glow(0xffe2a0);
  for (let i = 0; i < 34; i++) {
    const angle = r() * 6.28;
    const out = 0.35 + r() * 0.42;
    quiet(add(g, new THREE.SphereGeometry(0.022, 6, 5), light, Math.min(Math.cos(angle) * out - 0.3, 0.1), 1.8 + r() * 0.95, Math.sin(angle) * out));
  }
  const red = matte(0xc8202f, 0.5);
  const seal = matte(GOLD, 0.4);
  // Treo sát thân cây, không thò ra lối đi ngang tầm mặt khách.
  [[-0.36, 1.34, 0.2], [-0.3, 1.22, -0.3], [-0.42, 1.46, -0.08], [-0.16, 1.3, 0.4], [-0.24, 1.14, 0.12]].forEach(([x, y, z], i) => {
    const envelope = group(g, x, y, z, 0.5 + i * 1.1);
    quiet(box(envelope, 0.085, 0.14, 0.006, red, 0, 0, 0));
    quiet(cyl(envelope, 0.018, 0.018, 0.008, seal, 0, 0.01, 0, 10)).rotation.x = Math.PI / 2;
    quiet(cyl(envelope, 0.003, 0.003, 0.32, seal, 0, 0.23, 0, 3));
  });
}

/** Đồng hồ lớn trên vách gỗ tầng 2, kim chỉ năm phút trước nửa đêm. */
export function midnightClock(g, y, z) {
  const face = group(g, 0.35, y, z);
  cyl(face, 0.44, 0.44, 0.03, matte(NAVY, 0.6), 0, 0, 0, 40).rotation.x = Math.PI / 2;
  add(face, new THREE.TorusGeometry(0.44, 0.028, 8, 44), matte(GOLD, 0.35), 0, 0, 0.015);
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    quiet(box(face, 0.018, i % 3 ? 0.05 : 0.09, 0.01, matte(CREAM, 0.4), Math.sin(angle) * 0.36, Math.cos(angle) * 0.36, 0.022)).rotation.z = -angle;
  }
  const hand = (length, width, turn) => {
    const pivot = group(face, 0, 0, 0.032);
    pivot.rotation.z = turn;
    quiet(box(pivot, width, length, 0.008, matte(GOLD, 0.35), 0, length / 2 - 0.03, 0));
  };
  hand(0.24, 0.03, 0.04);
  hand(0.34, 0.02, Math.PI / 6);
}

/** Thảm đỏ viền vàng chỉ lối đi: [trái, phải, sau, trước]. */
export const CARPET = [[-0.45, 0.45, 0.62, 3.42], [-1.24, 0.45, 0.42, 0.86], [-1.24, -0.78, -2.36, 0.86]];
export function layCarpet(floor) {
  const strips = [[CARPET, 0.05, 0.009, 0xb98a35], [CARPET, 0, 0.014, 0x6c1019]];
  strips.forEach(([areas, grow, top, color]) => areas.forEach(([left, right, rear, front]) => {
    const mesh = add(floor, new THREE.PlaneGeometry(right - left + grow * 2, front - rear + grow * 2).rotateX(-Math.PI / 2), matte(color, 0.95), (left + right) / 2, top, (rear + front) / 2);
    mesh.castShadow = false;
  }));
}
