// Căn nhà 448 Tây Sơn bằng hình khối 3D: bốn tầng, đồ đạc và biển hiệu.
// Dựng lại từ mô hình "Tham quan 3D" của Giang. Đơn vị là mét; x là bề ngang, y là chiều cao, z hướng ra phố.
import * as THREE from "three";
import { dressTable, layCarpet, midnightClock, newYearScreen, partyHat, trimBlossom, trimHouse } from "./party.js";
import { FH, HW, OPEN_FLOORS, TH, ZB, ZF0, ZF1 } from "./plan.js";
import { isFestive } from "./season.js";
import { add, box, cyl, drawTexture, group, matte, onWall, place, plate, random, seeThrough, sph, textured } from "./shapes.js";

// Đổi toạ độ milimét trên bản vẽ mặt bằng sang toạ độ trong mô hình.
function P(xm, ym) {
  return [xm / 1000 - HW, ym / 1000 + ZB];
}

// Biển hiệu, vẽ theo biển thật ở mặt tiền.
function signCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 220;
  const c = canvas.getContext("2d");
  const r = random(9);
  c.fillStyle = "#6a4529";
  c.fillRect(0, 0, 1024, 220);
  for (let i = 0; i < 14; i++) {
    c.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.15})`;
    c.fillRect(0, i * 16, 1024, 2);
  }
  c.textAlign = "left";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.font = '700 172px "Bricolage Grotesque Variable", Arial, sans-serif';
  c.strokeStyle = "#b8453a";
  c.lineWidth = 8;
  c.strokeText("Café", 44, 116);
  c.fillStyle = "#f3f6fb";
  c.fillText("Café", 44, 116);
  c.fillStyle = "#d9c3a0";
  c.fillRect(600, 18, 376, 114);
  c.fillStyle = "#4a2c18";
  [
    [640, 44],
    [672, 96],
    [704, 50],
    [930, 48],
    [900, 100],
    [944, 100],
    [660, 70],
  ].forEach((b) => {
    c.beginPath();
    c.ellipse(b[0], b[1], 17, 11, 0.6, 0, Math.PI * 2);
    c.fill();
  });
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.ellipse(800, 106, 82, 17, 0, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.arc(800, 66, 48, 0, Math.PI);
  c.fill();
  c.lineWidth = 9;
  c.strokeStyle = "#ffffff";
  c.beginPath();
  c.arc(850, 80, 17, -1.5, 1.7);
  c.stroke();
  c.fillStyle = "#3a2316";
  c.beginPath();
  c.ellipse(800, 66, 42, 11, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#f3f6fb";
  c.font = '700 78px "Bricolage Grotesque Variable", Arial, sans-serif';
  c.fillText("448", 600, 178);
  c.font = '600 46px "Bricolage Grotesque Variable", Arial, sans-serif';
  c.fillText("Tây Sơn", 762, 184);
  return canvas;
}

/** Phần chắn lối đi của một món đồ, theo toạ độ của chính nó: [trái, phải, sau, trước]. Bỏ qua ghế và thứ treo cao. */
function solidsOf(item) {
  item.updateWorldMatrix(true, true);
  const toItem = item.matrixWorld.clone().invert();
  const solids = [];
  (function visit(part) {
    if (part.userData.light) return;
    if (part.isMesh) {
      part.geometry.computeBoundingBox();
      const { min, max } = part.geometry.boundingBox.clone().applyMatrix4(part.matrixWorld.clone().premultiply(toItem));
      if (max.y > 0.12 && min.y < 1.3) solids.push([min.x, max.x, min.z, max.z]);
    }
    part.children.forEach(visit);
  })(item);
  return solids;
}

/**
 * Dựng cả căn nhà vào scene, chia theo tầng để ẩn, hiện từng phần.
 * walls: tường từng tầng theo phía; fronts: mặt tiền từng tầng; items: đồ dời được.
 * roof: tấm trần đậy tầng cao nhất vào xem được, ghost: hình mờ của các tầng trên nữa; hai thứ này chưa nằm trong scene.
 * festive: có đồ trang trí đón năm mới hay không.
 */
export function buildShop(scene, { festive = isFestive() } = {}) {
  // ---------- textures ----------
  const tWood = drawTexture(256, 256, (c, w, h) => {
    const r = random(7);
    for (let i = 0; i < 8; i++) {
      // Nan gỗ óc chó tối như tường thật: đậm nhạt khác nhau, cùng một tông nâu.
      const tone = 0.82 + r() * 0.36;
      c.fillStyle = `rgb(${(66 * tone) | 0},${(41 * tone) | 0},${(31 * tone) | 0})`;
      c.fillRect(i * 32, 0, 32, h);
      c.fillStyle = "rgba(0,0,0,.4)";
      c.fillRect(i * 32, 0, 2, h);
      c.fillStyle = "rgba(255,255,255,.05)";
      c.fillRect(i * 32 + 8, 0, 1, h);
    }
  });
  const tBrick = drawTexture(256, 256, (c, w, h) => {
    const r = random(11);
    c.fillStyle = "#cdb9a6";
    c.fillRect(0, 0, w, h);
    for (let y = 0; y < 16; y++) {
      for (let x = -1; x < 4; x++) {
        const ox = (y % 2) * 32;
        c.fillStyle = `rgb(${(170 + r() * 34) | 0},${(78 + r() * 22) | 0},${(58 + r() * 14) | 0})`;
        c.fillRect(x * 64 + ox + 2, y * 16 + 2, 60, 12);
      }
    }
  });
  const tFloorL = drawTexture(256, 256, (c, w, h) => {
    const r = random(3);
    for (let i = 0; i < 8; i++) {
      const o = r() * 256;
      for (let k = 0; k < 2; k++) {
        c.fillStyle = `rgb(${(198 + r() * 18) | 0},${(158 + r() * 14) | 0},${(108 + r() * 12) | 0})`;
        c.fillRect(o + k * 256 - 256, i * 32, 256, 32);
        c.fillStyle = "rgba(60,30,10,.35)";
        c.fillRect(o + k * 256 - 256, i * 32, 256, 1);
        c.fillRect(o + k * 256 - 256, i * 32, 1, 32);
      }
    }
  });
  const tFloorD = drawTexture(256, 256, (c, w, h) => {
    const r = random(5);
    for (let i = 0; i < 8; i++) {
      const o = r() * 256;
      for (let k = 0; k < 2; k++) {
        c.fillStyle = `rgb(${(118 + r() * 16) | 0},${(60 + r() * 10) | 0},${(34 + r() * 8) | 0})`;
        c.fillRect(o + k * 256 - 256, i * 32, 256, 32);
        c.fillStyle = "rgba(20,8,0,.4)";
        c.fillRect(o + k * 256 - 256, i * 32, 256, 1);
        c.fillRect(o + k * 256 - 256, i * 32, 1, 32);
      }
    }
  });
  const tTile = drawTexture(256, 256, (c, w, h) => {
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        c.fillStyle = (x + y) % 2 ? "#c4c1ba" : "#b3b0a9";
        c.fillRect(x * 64, y * 64, 64, 64);
        c.strokeStyle = "#8f8c85";
        c.lineWidth = 2;
        c.strokeRect(x * 64, y * 64, 64, 64);
      }
  });
  const tSkirt = drawTexture(128, 128, (c, w, h) => {
    c.fillStyle = "#efe9dc";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#3f6e9c";
    [
      [32, 32],
      [96, 96],
      [96, 32],
      [32, 96],
    ].forEach((p) => {
      c.beginPath();
      c.moveTo(p[0], p[1] - 22);
      c.lineTo(p[0] + 22, p[1]);
      c.lineTo(p[0], p[1] + 22);
      c.lineTo(p[0] - 22, p[1]);
      c.closePath();
      c.fill();
    });
    c.fillStyle = "#c9803f";
    c.fillRect(60, 60, 8, 8);
  });
  const kinds = {
    wood(L, h) {
      return textured(tWood, L, h / 1, { roughness: 0.7 });
    },
    brick(L, h) {
      return textured(tBrick, L, h);
    },
    terra() {
      return matte(0xcf8454, 0.9);
    },
    teal() {
      return matte(0x2f6f6c, 0.9);
    },
    cream() {
      return matte(0xe4dac8, 0.9);
    },
    plaster() {
      return matte(0xe3d8c2, 0.9);
    },
  };

  // ---------- lights, ground ----------
  const air = new THREE.HemisphereLight(0xfff4e0, 0x8a7a66, 0.55);
  scene.add(air);
  const sun = new THREE.DirectionalLight(0xfff0d0, 0.6);
  sun.position.set(-10, 22, 16);
  sun.target.position.set(0, 3, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  const sc = sun.shadow.camera;
  sc.left = -15;
  sc.right = 15;
  sc.top = 15;
  sc.bottom = -15;
  sc.near = 1;
  sc.far = 80;
  scene.add(sun);
  scene.add(sun.target);
  // Mặt đất phẳng màu, chỉ nhận bóng đổ: đèn trong nhà không hắt thành vệt trắng ra ngoài.
  const flat = (color, y, depth, z) => {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(500, depth).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    sheet.position.set(0, y, z);
    scene.add(sheet);
    return sheet;
  };
  const ground = [flat(0xcddaf0, -0.42, 500, 0), flat(0xa9b8d2, -0.4, 15, 14)];
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x1b2c55, opacity: 0.2, depthWrite: false }));
  shade.position.y = -0.39;
  shade.receiveShadow = true;
  scene.add(shade);
  box(scene, 40, 0.34, 3.4, matte(0xc8c6bf, 0.9), 0, -0.27, 5.6);
  function tree(x, z) {
    const g = group(scene, x, -0.1, z);
    cyl(g, 0.15, 0.2, 1.8, matte(0x6b4a30), 0, 0.9, 0, 8);
    sph(g, 1.2, matte(0x4c9a58), 0, 2.5, 0);
    sph(g, 0.85, matte(0x5aa862), 0.6, 3.2, 0.2);
  }
  tree(9, 6.2);

  // ---------- floors ----------
  const floors = [group(scene, 0, 0, 0), group(scene, 0, FH, 0), group(scene, 0, 2 * FH, 0), group(scene, 0, 3 * FH, 0)];
  floors.forEach((floor, index) => (floor.userData.floor = index));
  const HOLE = { x0: -1.73, x1: 0.64, z0: -4.025, z1: -3.275 };
  const HOLE_B = { x0: -1.22, x1: 0.5, z0: -3.25, z1: -2.45 };
  function outline(hole) {
    const sh = new THREE.Shape();
    sh.moveTo(-HW, -ZF0);
    sh.lineTo(HW, -ZF1);
    sh.lineTo(HW, -ZB);
    sh.lineTo(-HW, -ZB);
    sh.closePath();
    if (hole) {
      const h = new THREE.Path();
      h.moveTo(hole.x0, -hole.z0);
      h.lineTo(hole.x1, -hole.z0);
      h.lineTo(hole.x1, -hole.z1);
      h.lineTo(hole.x0, -hole.z1);
      h.closePath();
      sh.holes.push(h);
    }
    return sh;
  }
  function slab(i, hole, finish) {
    const sh = outline(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, matte(0xd8d0c2, 0.9));
    m.position.y = -0.2;
    m.castShadow = true;
    m.receiveShadow = true;
    floors[i].add(m);
    if (finish) {
      const fg = new THREE.ShapeGeometry(sh);
      fg.rotateX(-Math.PI / 2);
      const f = new THREE.Mesh(fg, finish);
      f.position.y = 0.006;
      f.receiveShadow = true;
      floors[i].add(f);
    }
  }
  function balconyTile(i) {
    const sh = new THREE.Shape();
    sh.moveTo(-HW, -ZF0);
    sh.lineTo(HW, -ZF1);
    sh.lineTo(HW, -(ZF1 - 1.27));
    sh.lineTo(-HW, -(ZF0 - 1.27));
    sh.closePath();
    const g = new THREE.ShapeGeometry(sh);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, textured(tTile, 1, 1, { roughness: 0.6 }));
    m.position.y = 0.014;
    m.receiveShadow = true;
    floors[i].add(m);
  }
  slab(0, false, textured(tFloorL, 1, 1, { roughness: 0.55 }));
  slab(1, HOLE, textured(tFloorD, 1, 1, { roughness: 0.3 }));
  balconyTile(1);
  slab(2, HOLE_B, matte(0x9aa5a8, 0.95));
  balconyTile(2);
  slab(3, HOLE_B, matte(0xaaa69d, 0.95));
  function wall(g, x1, z1, x2, z2, h, t, kind, y0 = 0) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const L = Math.hypot(dx, dz);
    const th = Math.atan2(-dz, dx);
    const nx = -dz / L;
    const nz = dx / L;
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;
    const inward = (0 - mx) * nx + (0 - mz) * nz > 0;
    const mi = kinds[kind](L, h);
    const me = matte(0xe3d8c2, 0.9);
    const shape = new THREE.BoxGeometry(L, h, t).translate(0, h / 2, 0);
    const m = new THREE.Mesh(shape, [me, me, me, me, inward ? mi : me, inward ? me : mi]);
    m.position.set(mx, y0, mz);
    m.rotation.y = th;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  }
  // Mỗi bức tường là một khối riêng, để hạ xuống khi nó che mất bên trong.
  const roof = new THREE.Group();
  const walls = [];
  const kl = ["wood", "terra", "cream", "plaster"];
  const kr = ["wood", "brick", "cream", "plaster"];
  const kb = ["wood", "brick", "teal", "plaster"];
  floors.forEach((floor, i) => {
    walls.push({ floor: i, side: "left", mesh: wall(floor, -HW + 0.1, ZB, -HW + 0.1, ZF0, FH, 0.2, kl[i]) });
    walls.push({ floor: i, side: "right", mesh: wall(floor, HW - 0.1, ZB, HW - 0.1, ZF1, FH, 0.2, kr[i]) });
    walls.push({ floor: i, side: "back", mesh: wall(floor, -HW + 0.2, ZB + 0.1, HW - 0.2, ZB + 0.1, FH, 0.2, kb[i]) });
  });
  const fronts = floors.map((floor) => group(floor, 0, 0, 0));
  const lights = [];
  function lamp(i, color, power, reach, x, y, z) {
    if (i >= OPEN_FLOORS) return;
    const light = new THREE.PointLight(color, power, reach);
    light.position.set(x, i * FH + y, z);
    scene.add(light);
    lights.push({ floor: i, light, power });
  }

  // ---------- facade tầng 1 (cửa chính ở mặt tiền, vát chéo) ----------
  const glassM = matte(0xbfe3ea, 0.1, { transparent: true, opacity: 0.28, depthWrite: false });
  const frameM = matte(0x2a2e33, 0.5);
  const fac = group(fronts[0], 0, 0, (ZF0 + ZF1) / 2, TH);
  const LF = Math.hypot(2 * HW, ZF0 - ZF1);
  const doors = [];
  [-1, 1].forEach((s) => {
    box(fac, 0.2, 2.4, 0.24, matte(0xe3d8c2, 0.9), s * (LF / 2 - 0.1), 1.2, 0);
  });
  box(fac, LF - 0.4, 0.3, 0.12, textured(tSkirt, 3, 1), 0, 0.15, 0.02);
  [
    [-1.6, -0.9],
    [0.9, 1.6],
  ].forEach((r) => {
    const w = r[1] - r[0];
    const c = (r[0] + r[1]) / 2;
    seeThrough(box(fac, w, 2.0, 0.03, glassM, c, 1.3, 0));
    box(fac, w, 0.05, 0.06, frameM, c, 2.3, 0);
  });
  box(fac, 1.8, 0.05, 0.06, frameM, 0, 2.3, 0);
  box(fac, 0.08, 2.0, 0.06, frameM, -0.9, 1.3, 0);
  box(fac, 0.08, 2.0, 0.06, frameM, 0.9, 1.3, 0);
  [-1, 1].forEach((s) => {
    const pv = group(fac, s * 0.88, 0, 0);
    pv.userData.door = { key: "main", open: 1.3 * s };
    doors.push(pv);
    box(pv, 0.86, 2.0, 0.03, glassM, -s * 0.43, 1.3, 0);
    box(pv, 0.86, 0.05, 0.05, frameM, -s * 0.43, 2.3, 0);
    box(pv, 0.86, 0.05, 0.05, frameM, -s * 0.43, 0.3, 0);
    box(pv, 0.05, 2.0, 0.05, frameM, -s * 0.86, 1.3, 0);
    box(pv, 0.03, 0.5, 0.05, matte(0xc9c9c9, 0.3), -s * 0.1, 1.2, 0.04);
  });
  box(fac, 1.9, 0.12, 0.5, matte(0xb59d85, 0.8), 0, 0.06, 0.45);
  const signT = new THREE.CanvasTexture(signCanvas());
  signT.anisotropy = 4;
  box(
    fac,
    3.7,
    0.8,
    0.1,
    [
      matte(0x4a2f1c),
      matte(0x4a2f1c),
      matte(0x4a2f1c),
      matte(0x4a2f1c),
      new THREE.MeshStandardMaterial({ map: signT, roughness: 0.6, emissive: 0x302010, emissiveMap: signT }),
      matte(0x4a2f1c),
    ],
    0,
    2.7,
    0.14,
  );
  const bulbM = new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false });
  for (let b = 0; b < 12; b++) {
    add(fac, new THREE.SphereGeometry(0.035, 8, 6), bulbM, -1.7 + b * 0.31, 2.18 - 0.04 * Math.sin(b * 0.9), 0.3).castShadow =
      false;
  }
  lamp(0, 0xffc070, 0.55, 4.5, 0.15, 2, 4.63);

  // ---------- facade tầng 2, 3: cửa lùa kính + ban công ----------
  function balconyFront(i) {
    const g = group(fronts[i], 0, 0, (ZF0 + ZF1) / 2 - 1.27, TH);
    [-1, 1].forEach((s) => {
      box(g, 0.2, FH, 0.2, matte(0xe3d8c2, 0.9), s * (LF / 2 - 0.1), FH / 2, 0);
    });
    box(g, LF - 0.4, 0.08, 0.1, frameM, 0, 0.04, 0);
    box(g, LF - 0.4, 0.08, 0.1, frameM, 0, 2.25, 0);
    box(g, LF - 0.4, 0.08, 0.1, frameM, 0, FH - 0.04, 0);
    for (let k = -2; k <= 2; k++) box(g, 0.06, FH - 0.1, 0.08, frameM, k * 0.72, FH / 2, 0);
    // Ô kính giữa các thanh đứng. Ô [0; 0,72] là cửa lùa ra ban công, để mở sang ô bên cạnh.
    [[-1.6, 0.33], [-1.08, 0.7], [-0.36, 0.7], [1.08, 0.7], [1.6, 0.33], [1.08, 0.7, 0.05]].forEach(([x, width, z = 0]) => {
      seeThrough(box(g, width, FH - 0.1, 0.03, glassM, x, FH / 2, z));
    });
    const rl = group(fronts[i], 0, 0, (ZF0 + ZF1) / 2 - 0.08, TH);
    box(rl, LF - 0.3, 0.05, 0.06, frameM, 0, 1.0, 0);
    box(rl, LF - 0.3, 0.04, 0.05, frameM, 0, 0.12, 0);
    for (let k = 0; k <= 30; k++) box(rl, 0.02, 0.9, 0.02, frameM, -LF / 2 + 0.15 + k * ((LF - 0.3) / 30), 0.55, 0);
  }
  balconyFront(1);
  balconyFront(2);

  // ---------- cầu thang gỗ chữ U ----------
  function stairs(i) {
    const g = group(floors[i], 0, 0, 0);
    const dk = matte(0x3f2619, 0.6);
    const wd = matte(0x5a3826, 0.6);
    const r = FH / 16;
    const xL = -1.73;
    const xW = -0.98;
    const zF = -2.475;
    const zW = -3.275;
    const zB = -4.025;
    const td = 0.2;
    const t2 = 0.18;
    const xe = xW + 9 * t2;
    const wl = xW - xL;
    // đoạn 1: dọc tường trái, 4 bậc đi về phía sau
    for (let k = 1; k <= 4; k++) {
      box(g, wl, 0.045, td + 0.02, wd, (xL + xW) / 2, k * r - 0.0225, zF - td * (k - 0.5));
      box(g, wl, r, 0.02, dk, (xL + xW) / 2, (k - 0.5) * r, zF - td * (k - 1) - 0.01);
    }
    // 3 bậc quạt ở góc
    for (let j = 0; j < 3; j++) {
      const pts = [[xW, zW]];
      function hit(th) {
        const t = Math.min(wl / Math.max(Math.cos(th), 1e-6), (zW - zB) / Math.max(Math.sin(th), 1e-6));
        return [xW - Math.cos(th) * t, zW - Math.sin(th) * t];
      }
      const a0 = (j * Math.PI) / 6;
      const a1 = ((j + 1) * Math.PI) / 6;
      pts.push(hit(a0));
      if (j === 1) pts.push([xL, zB]);
      pts.push(hit(a1));
      const sh = new THREE.Shape();
      pts.forEach((p, n) => {
        n ? sh.lineTo(p[0], -p[1]) : sh.moveTo(p[0], -p[1]);
      });
      sh.closePath();
      const top = (5 + j) * r;
      const gm = new THREE.ExtrudeGeometry(sh, { depth: top, bevelEnabled: false });
      gm.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(gm, j % 2 ? dk : wd);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
    // đoạn 2: dọc tường sau, 9 bậc đi sang phải
    for (let k = 1; k <= 9; k++) {
      box(g, t2 + 0.03, 0.045, wl, wd, xW + t2 * (k - 0.5), (7 + k) * r - 0.0225, (zW + zB) / 2);
      if (k > 1) box(g, 0.02, r, wl, dk, xW + t2 * (k - 1) - 0.01, (6.5 + k) * r, (zW + zB) / 2);
    }
    const a1 = Math.atan2(r, td);
    const L1 = Math.hypot(4 * td, 4 * r);
    const a2 = Math.atan2(r, t2);
    const L2 = Math.hypot(9 * t2, 9 * r);
    const s1 = box(g, 0.04, 0.22, L1, dk, xW, 2 * r - 0.12, (zF + zW) / 2);
    s1.rotation.x = a1;
    const s2 = box(g, L2, 0.22, 0.04, dk, (xW + xe) / 2, 11.5 * r - 0.12, zW);
    s2.rotation.z = a2;
    const h1 = box(g, 0.05, 0.05, L1, dk, xW, 2 * r + 0.95, (zF + zW) / 2);
    h1.rotation.x = a1;
    for (let k = 1; k <= 4; k++) cyl(g, 0.016, 0.016, 0.85, wd, xW, k * r + 0.45, zF - td * (k - 0.5), 6);
    const h2 = box(g, L2, 0.05, 0.05, dk, (xW + xe) / 2, 11.5 * r + 0.95, zW);
    h2.rotation.z = a2;
    for (let k = 1; k <= 9; k++) cyl(g, 0.016, 0.016, 0.85, wd, xW + t2 * (k - 0.5), (7 + k) * r + 0.45, zW, 6);
    box(g, 0.08, 1.1, 0.08, dk, xW, 0.55, zF);
    box(g, 0.08, 1.2, 0.08, dk, xW, 5.5 * r + 0.6, zW);
    box(g, 0.08, 1.1, 0.08, dk, xe - 0.04, 16 * r + 0.55 - 0.1, zW);
  }
  function guard(i, x0, x1, z) {
    const g = group(floors[i], 0, 0, 0);
    const dk = matte(0x3f2619, 0.6);
    const wd = matte(0x5a3826, 0.6);
    box(g, x1 - x0, 0.05, 0.06, dk, (x0 + x1) / 2, 1.0, z);
    const n = Math.max(2, Math.round((x1 - x0) / 0.12));
    for (let k = 0; k <= n; k++) cyl(g, 0.015, 0.015, 0.95, wd, x0 + (k * (x1 - x0)) / n, 0.5, z, 6);
    [x0, x1].forEach((x) => {
      box(g, 0.08, 1.1, 0.08, dk, x, 0.55, z);
    });
  }
  // cầu thang thẳng ở giữa nhà, từ tầng 2 trở lên (đi từ phải sang trái, sau vách ngăn)
  function stairsM(i) {
    const g = group(floors[i], 0, 0, 0);
    const dk = matte(0x3f2619, 0.6);
    const wd = matte(0x5a3826, 0.6);
    const r = FH / 16;
    const t2 = 0.17;
    const x0 = 1.5;
    const zc = -2.85;
    const wz = 0.72;
    const N = 16;
    for (let k = 1; k <= N; k++) {
      const cx = x0 - t2 * (k - 0.5);
      box(g, t2 + 0.02, 0.045, wz, wd, cx, k * r - 0.0225, zc);
      box(g, 0.02, r, wz, dk, x0 - t2 * (k - 1) - 0.01, (k - 0.5) * r, zc);
    }
    const a = Math.atan2(r, t2);
    const L = Math.hypot(N * t2, N * r);
    // Tầng trên còn để mờ thì tay vịn dừng dưới trần, không chọc qua.
    const M = i + 1 < OPEN_FLOORS ? N : 10;
    [-1, 1].forEach((sd) => {
      const z = zc + (sd * wz) / 2;
      const sb = box(g, L, 0.22, 0.04, dk, x0 - (N * t2) / 2, (N * r) / 2 - 0.12, z);
      sb.rotation.z = -a;
      const hr = box(g, (L * M) / N, 0.05, 0.05, dk, x0 - (M * t2) / 2, (M * r) / 2 + 0.95, z);
      hr.rotation.z = -a;
      for (let k = 1; k <= M; k++) cyl(g, 0.016, 0.016, 0.85, wd, x0 - t2 * (k - 0.5), k * r + 0.45, z, 6);
      box(g, 0.08, 1.1, 0.08, dk, x0, 0.55, z);
      box(g, 0.08, 1.1, 0.08, dk, x0 - M * t2 + 0.05, M * r + 0.55, z);
    });
  }
  stairs(0);
  stairsM(1);
  stairsM(2);
  guard(1, -1.73, 0.64, -3.275);
  [2, 3].forEach((i) => {
    guard(i, -1.22, 0.5, -3.25);
    guard(i, -1.22, 0.5, -2.45);
  });

  // ---------- vách ngăn tầng 1 & 2, chỗ tựa, quầy bar... ----------
  function pendant(p, x, z, y) {
    const g = place(p, x, z, 0, "Đèn thả");
    cyl(g, 0.006, 0.006, FH - y, matte(0x222), 0, (FH + y) / 2, 0, 4);
    add(
      g,
      new THREE.ConeGeometry(0.2, 0.16, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x222222, side: THREE.DoubleSide, roughness: 0.5 }),
      0,
      y,
      0,
    ).castShadow = false;
    add(g, new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false }), 0, y - 0.04, 0);
    return g;
  }
  function stool(p, x, z, h, col) {
    const g = group(p, x, 0, z);
    g.userData.light = true;
    cyl(g, 0.19, 0.19, 0.05, matte(col || 0x3a2a22, 0.6), 0, h, 0, 16);
    cyl(g, 0.02, 0.02, h, matte(0x2a2a2a), 0, h / 2, 0, 6);
    cyl(g, 0.17, 0.17, 0.03, matte(0x2a2a2a), 0, 0.02, 0, 12);
    cyl(g, 0.15, 0.15, 0.015, matte(0x2a2a2a), 0, h * 0.35, 0, 12);
    return g;
  }
  function chair(p, x, z, ry, col) {
    const g = group(p, x, 0, z, ry);
    g.userData.light = true;
    const m = matte(col || 0x4a2e22, 0.7);
    const d = matte(0x2b1c14, 0.6);
    box(g, 0.42, 0.04, 0.42, m, 0, 0.45, 0);
    box(g, 0.42, 0.3, 0.03, m, 0, 0.7, -0.2);
    [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ].forEach((s) => {
      box(g, 0.03, 0.45, 0.03, d, s[0] * 0.18, 0.225, s[1] * 0.18);
    });
    return g;
  }
  function tableSet(p, x, z, w, d, ry, ch, top) {
    const g = place(p, x, z, ry, "Bàn ghế");
    box(g, w, 0.04, d, matte(top || 0x3a2418, 0.4), 0, 0.74, 0);
    [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ].forEach((s) => {
      box(g, 0.04, 0.72, 0.04, matte(0x222), s[0] * (w / 2 - 0.05), 0.36, s[1] * (d / 2 - 0.05));
    });
    ch.forEach((c) => {
      chair(g, c[0], c[1], c[2], c[3]);
    });
    box(g, 0.1, 0.07, 0.1, matte(0xf2f2f2, 0.4), 0, 0.8, 0);
    return g;
  }
  function plant(p, x, z, s, pot) {
    const g = place(p, x, z, 0, "Cây");
    s = s || 1;
    cyl(g, 0.25 * s, 0.18 * s, 0.45 * s, matte(pot || 0xe9dfcf), 0, 0.22 * s, 0);
    [
      [0, 0.85, 0, 0.34],
      [0.18, 0.65, 0.08, 0.22],
      [-0.16, 0.7, -0.1, 0.24],
    ].forEach((q) => {
      sph(g, q[3] * s, matte(0x4c9a58), q[0] * s, q[1] * s, q[2] * s);
    });
    return g;
  }
  function booth(p, x, z, len, col) {
    const g = place(p, x, z, Math.PI / 2, "Ghế booth");
    const f = matte(col, 0.95);
    box(g, len, 0.4, 0.5, f, 0, 0.22, 0.05);
    box(g, len, 0.95, 0.12, f, 0, 0.5, -0.2);
    return g;
  }
  function dolls(p, x, y, z, ry) {
    const g = group(p, x, y, z, ry);
    [
      [0, 0.12, 0.1],
      [0.22, 0.1, 0.09],
      [-0.2, 0.14, 0.12],
    ].forEach((q) => {
      sph(g, q[2], matte(0xc62828, 0.5), q[0], q[1] * 0.5 + 0.06, 0, 1, 1.25, 1);
      sph(g, q[2] * 0.7, matte(0xf1c6a5), q[0], q[1] * 0.5 + q[2] * 1.3 + 0.04, 0);
    });
  }
  const f0 = floors[0];
  // ----- tầng 1 -----
  const tSlat = drawTexture(256, 256, (c, w, h) => {
    c.fillStyle = "#f4f2ec";
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = "rgba(120,110,95,.5)";
      c.fillRect(0, i * 32, w, 2);
      c.fillStyle = "rgba(255,255,255,.7)";
      c.fillRect(0, i * 32 + 2, w, 1);
    }
  });
  function highTable(name, x, z, w, d, sts) {
    const g = place(f0, x, z, 0, name);
    box(g, w, 0.05, d, matte(0x3a1c18, 0.35), 0, 1.0, 0);
    cyl(g, 0.04, 0.04, 0.98, matte(0x1d1d20), 0, 0.5, 0, 8);
    [0, 1.57].forEach((a) => {
      box(g, 0.55, 0.03, 0.05, matte(0x1d1d20), 0, 0.03, 0).rotation.y = a;
    });
    sts.forEach((s) => {
      stool(g, s[0], s[1], 0.72, 0x3a1c18);
    });
    return g;
  }
  function wallFan(name, z, w) {
    const g = onWall(f0, z, w, name);
    const f = group(g, 0, 2.2, 0.1);
    cyl(f, 0.2, 0.2, 0.04, matte(0x2a2a2d, 0.5), 0, 0, 0, 20).rotation.x = Math.PI / 2;
    add(f, new THREE.TorusGeometry(0.22, 0.012, 6, 24), matte(0x111), 0, 0, 0.03);
    box(f, 0.05, 0.12, 0.05, matte(0x2a2a2d), 0, -0.2, -0.05);
    return g;
  }
  // vách gỗ tối đóng gầm cầu thang + kệ gỗ đặt TV
  (function () {
    const wl = group(f0, 0, 0, 0);
    box(wl, 1.62, 2.2, 0.08, textured(tWood, 2, 1, { roughness: 0.7 }), -0.17, 1.1, -2.515);
    const g = place(f0, -0.17, -2.275, 0, "Kệ TV");
    const dkw = matte(0x4a2e22, 0.65);
    const lw = matte(0x6a4430, 0.6);
    box(g, 1.45, 0.9, 0.38, dkw, 0, 0.45, 0);
    box(g, 1.49, 0.04, 0.4, lw, 0, 0.92, 0);
    seeThrough(box(g, 1.2, 0.62, 0.02, glassM, -0.1, 0.5, 0.2));
    [0.22, 0.5, 0.78].forEach((y) => {
      box(g, 1.3, 0.02, 0.34, lw, -0.05, y, 0);
    });
    [
      [0.04, 0.34],
      [0.3, 0.62],
      [0.58, 0.5],
    ].forEach((q, i) => {
      cyl(g, 0.05, 0.04, 0.1, matte([0xd4a640, 0xe9dfcf, 0x8d6e63][i], 0.4), -0.4 + i * 0.35, q[1] + 0.05, 0, 10);
    });
    [-0.62, 0.62].forEach((x) => {
      box(g, 0.18, 0.3, 0.2, matte(0x15171a, 0.5), x, 1.1, 0.02);
      cyl(g, 0.05, 0.05, 0.02, matte(0x333), x, 1.1, 0.13, 12).rotation.x = Math.PI / 2;
    });
    box(g, 1.0, 0.58, 0.04, matte(0x15171a, 0.3), 0, 1.58, -0.15);
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.52), festive ? new THREE.MeshBasicMaterial({ map: newYearScreen(), toneMapped: false }) : new THREE.MeshBasicMaterial({ color: 0x4fa8c4 }));
    sc.position.set(0, 1.58, -0.128);
    g.add(sc);
    cyl(g, 0.16, 0.16, 0.02, matte(0xe9e6df, 0.4), 0.8, 1.9, -0.19, 24).rotation.x = Math.PI / 2;
  })();
  // bàn thờ + tủ kính cạnh cầu thang
  (function () {
    const g = place(f0, -1.5, -1.1, Math.PI / 2, "Bàn thờ");
    const wd = matte(0x5b3a29, 0.6);
    box(g, 0.9, 0.8, 0.45, wd, 0, 0.4, 0);
    box(g, 0.92, 0.04, 0.47, matte(0x4a2e22, 0.6), 0, 0.82, 0);
    box(g, 0.55, 0.55, 0.04, matte(0x8a1c1c, 0.5), 0, 1.12, -0.2);
    const rl = new THREE.MeshBasicMaterial({ color: 0xff3a2a });
    [-0.2, 0.2].forEach((x) => {
      add(g, new THREE.SphereGeometry(0.03, 8, 6), rl, x, 0.9, 0.12);
    });
    cyl(g, 0.07, 0.06, 0.06, matte(0xd4a640, 0.3), 0, 0.87, 0, 10);
    sph(g, 0.05, matte(0xd4a640, 0.3), 0.22, 0.88, -0.05);
  })();
  // Bàn cao quay đầu vào tường, ghế ở hai bên bàn: giữa nhà chừa một lối thẳng từ cửa tới quầy bar.
  const facing = [[-0.2, -0.5], [0.2, -0.5], [-0.2, 0.5], [0.2, 0.5]];
  [
    highTable("Bàn cao bên trái 1", -1.33, 1.52, 0.8, 0.6, facing),
    highTable("Bàn cao bên trái 2", -1.33, 2.92, 0.8, 0.6, facing),
    highTable("Bàn cao bên phải", 1.33, 1.5, 0.8, 0.6, facing),
  ].forEach((table) => festive && dressTable(table, 1.025, 0.8, 0.6));
  if (festive) layCarpet(f0);
  // quầy bar chữ L trắng ốp nan ngang
  (function () {
    const g = place(f0, 0.55, -0.2, 0, "Quầy bar");
    const cm = matte(0xeee8da, 0.7);
    const top = matte(0xfbfaf6, 0.25);
    box(g, 2.3, 1.0, 0.6, [cm, cm, cm, cm, textured(tSlat, 2.3, 1, { roughness: 0.6 }), cm], 0, 0.5, 0);
    box(g, 2.4, 0.05, 0.7, top, 0, 1.025, 0);
    box(g, 0.6, 0.9, 0.6, cm, 0.865, 0.45, -0.6);
    box(g, 0.66, 0.05, 0.66, top, 0.865, 0.925, -0.6);
    const gr = group(g, -0.9, 1.05, 0);
    box(gr, 0.24, 0.1, 0.24, matte(0x3a2a25, 0.6), 0, 0.05, 0);
    cyl(gr, 0.12, 0.12, 0.22, matte(0x2b2b2e, 0.4), 0, 0.24, 0, 14).rotation.z = Math.PI / 2;
    add(gr, new THREE.CylinderGeometry(0.15, 0.045, 0.26, 14), matte(0xc3c7cb, 0.3), 0, 0.5, 0);
    cyl(gr, 0.09, 0.09, 0.16, matte(0xc3c7cb, 0.3), 0, 0.1, 0.17, 12);
    const pos = group(g, -0.4, 1.05, 0);
    box(pos, 0.26, 0.04, 0.2, matte(0x1c1c1f, 0.4), 0, 0.02, 0);
    const t = box(pos, 0.24, 0.16, 0.015, matte(0x2a2e33, 0.3), 0, 0.12, -0.06);
    t.rotation.x = -0.4;
    box(pos, 0.12, 0.12, 0.1, matte(0x222), 0.17, 0.06, 0.1);
    [0.0, 0.28].forEach((x) => {
      const b = group(g, x, 1.05, -0.05);
      box(b, 0.15, 0.16, 0.15, matte(0x222), 0, 0.08, 0);
      cyl(b, 0.065, 0.075, 0.3, matte(0xcfe8f2, 0.1, { transparent: true, opacity: 0.5 }), 0, 0.3, 0, 12);
      cyl(b, 0.07, 0.07, 0.04, matte(0x111), 0, 0.47, 0, 12);
    });
    [
      [0.62, 0.12],
      [0.78, 0.05],
      [0.94, 0.15],
      [0.7, -0.1],
      [0.9, -0.12],
    ].forEach((q, i) => {
      cyl(g, 0.04, 0.04, 0.1, matte([0xb7791f, 0xc0392b, 0x8d6e63, 0xd4a640, 0x6d4c41][i], 0.5), q[0], 1.1, q[1], 10);
      cyl(g, 0.042, 0.042, 0.02, matte(0xd4a640, 0.3), q[0], 1.16, q[1], 10);
    });
    cyl(g, 0.05, 0.06, 0.08, matte(0xd4a640, 0.3), 1.08, 1.1, -0.05, 10);
    sph(g, 0.045, matte(0xd4a640, 0.3), 1.08, 1.18, -0.05);
    const mn = box(g, 0.2, 0.28, 0.01, matte(0xffffff, 0.5), 0.25, 1.2, 0.25);
    mn.rotation.x = -0.3;
    const em = group(g, 0.865, 0.95, -0.6);
    box(em, 0.5, 0.32, 0.4, matte(0x1f2125, 0.4), 0, 0.16, 0);
    box(em, 0.52, 0.04, 0.42, matte(0xc9ced2, 0.3), 0, 0.34, 0);
    [-0.13, 0.13].forEach((x) => {
      box(em, 0.07, 0.08, 0.1, matte(0xc9ced2, 0.3), x, 0.2, 0.22);
      cyl(em, 0.04, 0.035, 0.06, matte(0xffffff, 0.3), x, 0.04, 0.26, 10);
    });
    box(g, 0.4, 0.04, 0.4, matte(0xc9ced2, 0.3), 0.865, 0.945, -0.95);
  })();
  // tủ mát + hai tủ đông
  (function () {
    const g = place(f0, 1.42, -0.62, -Math.PI / 2, "Tủ mát");
    box(g, 0.62, 1.9, 0.62, matte(0xf3f3f3, 0.5), 0, 0.95, 0);
    seeThrough(box(g, 0.54, 1.6, 0.02, glassM, 0, 0.95, 0.31));
    [0.3, 0.75, 1.2, 1.65].forEach((y, i) => {
      box(g, 0.54, 0.02, 0.5, matte(0xcfcfcf, 0.4), 0, y, 0);
      for (let k = 0; k < 4; k++)
        box(
          g,
          0.09,
          0.14,
          0.09,
          matte([0xe85d4a, 0xf2c14e, 0x6fbf73, 0xf08fb0][(k + i) % 4], 0.6),
          -0.2 + k * 0.13,
          y + 0.08,
          0.05,
        );
    });
    box(g, 0.62, 0.2, 0.62, matte(0x5aa0d0, 0.5), 0, 2.0, 0);
  })();
  (function () {
    const g = place(f0, 1.45, -1.55, -Math.PI / 2, "Tủ quầy espresso");
    const wh = matte(0xf1efe9, 0.45);
    const st = matte(0xc9ced2, 0.3);
    box(g, 1.0, 0.85, 0.5, wh, 0, 0.425, 0);
    box(g, 1.04, 0.04, 0.54, st, 0, 0.87, 0);
    [-0.25, 0.25].forEach((x) => {
      box(g, 0.46, 0.7, 0.02, matte(0xe3e0d8, 0.5), x, 0.42, 0.26);
      box(g, 0.04, 0.12, 0.03, matte(0xaaaaaa, 0.4), x + (x < 0 ? 0.18 : -0.18), 0.5, 0.28);
    });
    const em = group(g, 0, 0.89, 0);
    box(em, 0.6, 0.32, 0.4, matte(0x1f2125, 0.4), 0, 0.16, 0);
    box(em, 0.62, 0.04, 0.42, st, 0, 0.34, 0);
    [-0.15, 0.15].forEach((x) => {
      box(em, 0.07, 0.08, 0.1, st, x, 0.2, 0.22);
      cyl(em, 0.04, 0.035, 0.06, matte(0xffffff, 0.3), x, 0.04, 0.26, 10);
    });
    [-0.2, -0.1, 0, 0.1, 0.2].forEach((x) => {
      cyl(em, 0.04, 0.035, 0.06, matte(0xffffff, 0.4), x, 0.38, 0, 10);
    });
    box(g, 0.5, 0.02, 0.4, matte(0xd9d6cf, 0.5), 0, 0.2, 0);
  })();
  // Dạt sang phải 22 cm để lối ra cầu thang rộng hơn nửa mét.
  [-0.28, 0.7].forEach((x, index) => {
    const fz = place(f0, x, -1.3, 0, `Tủ đông ${index + 1}`);
    box(fz, 0.95, 0.82, 0.6, matte(0xf6f6f4, 0.4), 0, 0.41, 0);
    box(fz, 0.93, 0.04, 0.58, matte(0xe0e0de, 0.4), 0, 0.84, 0);
    [-0.2, 0.2].forEach((dx) => {
      box(fz, 0.12, 0.05, 0.05, matte(0xaaaaaa, 0.4), dx, 0.7, 0.31);
    });
  });
  // kệ ly + kệ ô vuông có búp bê đỏ
  (function () {
    const g = onWall(f0, -0.7, "r", "Kệ ly");
    box(g, 0.8, 0.04, 0.28, matte(0xf2f0ea, 0.5), 0, 1.55, 0.16);
    for (let k = 0; k < 5; k++)
      cyl(g, 0.03, 0.025, 0.1, matte(0xdfeef2, 0.1, { transparent: true, opacity: 0.7 }), -0.32 + k * 0.16, 1.62, 0.16, 8);
  })();
  (function () {
    const g = onWall(f0, -1.0, "r", "Kệ búp bê");
    const wm = matte(0xe9e6df, 0.5);
    const c = group(g, 0, 2.0, 0);
    box(c, 1.7, 0.04, 0.3, wm, 0, 0, 0.15);
    box(c, 1.7, 0.04, 0.3, wm, 0, 0.52, 0.15);
    [-0.85, -0.28, 0.28, 0.85].forEach((x) => {
      box(c, 0.03, 0.52, 0.3, wm, x, 0.26, 0.15);
    });
    box(c, 1.7, 0.52, 0.03, wm, 0, 0.26, 0.015);
    [-0.56, 0, 0.56].forEach((x) => {
      dolls(c, x, 0.02, 0.15, 0);
      if (festive) partyHat(c, x, 0.27, 0.15, 0.09, x ? 0x17356f : 0xe6b54a);
    });
  })();
  wallFan("Quạt tường phải", 0.8, "r");
  wallFan("Quạt tường trái", -0.2, "l");
  [
    [-0.28, -1.1],
    [0.7, -0.9],
    [1.33, 1.5],
    [-1.33, 1.52],
    [-1.33, 2.92],
  ].forEach((q) => {
    pendant(f0, q[0], q[1], 2.5);
  });
  lamp(0, 0xffcd8a, 1.0, 7.5, 0, 2.6, 1.2);
  lamp(0, 0xffcd8a, 0.6, 5.5, 0, 2.6, -1.3);
  // Cây và robot đứng nép hai bên, để trước quầy trống chỗ đứng gọi món.
  plant(f0, -1.5, 0.12, 0.8);
  // nhà vệ sinh (sau cầu thang, bên phải)
  (function () {
    const g = group(f0, 0, 0, 0);
    const x0 = 0.72;
    const x1 = HW - 0.2;
    const zb = ZB + 0.2;
    const zn = -2.475;
    const zf = -2.72;
    const h = 2.2;
    const wt = matte(0xe9f1f2, 0.4);
    const wo = matte(0x4a2e22, 0.7);
    box(g, 0.06, h, zn - zb, [wt, wo, wt, wt, wt, wt], x0, h / 2, (zb + zn) / 2);
    box(g, 0.2, h, 0.06, wt, x0 + 0.1, h / 2, zf);
    box(g, 0.11, h, 0.06, wt, x1 - 0.055, h / 2, zf);
    box(g, 0.7, 0.2, 0.06, wt, 1.27, h - 0.1, zf);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, zf - zb), textured(tTile, 1, 1, { roughness: 0.5 }));
    fl.rotation.x = -Math.PI / 2;
    fl.position.set((x0 + x1) / 2, 0.012, (zb + zf) / 2);
    fl.receiveShadow = true;
    g.add(fl);
    const wc = group(g, 1.3, 0, -3.78);
    box(wc, 0.4, 0.42, 0.2, matte(0xffffff, 0.3), 0, 0.55, -0.12);
    add(wc, new THREE.CylinderGeometry(0.19, 0.15, 0.4, 20), matte(0xffffff, 0.3), 0, 0.22, 0.1, 1, 1, 1.35);
    add(wc, new THREE.TorusGeometry(0.17, 0.02, 6, 20), matte(0xf3f3f3, 0.3), 0, 0.43, 0.1, 1, 1.35, 1).rotation.x = Math.PI / 2;
    const sk = group(g, x1 - 0.02, 0, -3.35);
    sk.rotation.y = -Math.PI / 2;
    box(sk, 0.45, 0.12, 0.32, matte(0xffffff, 0.3), 0, 0.85, 0);
    cyl(sk, 0.015, 0.015, 0.12, matte(0xbcbcbc, 0.3), 0, 0.97, -0.1, 8);
    box(sk, 0.4, 0.5, 0.01, matte(0xb7c9d1, 0.1), 0, 1.5, -0.15);
    const pv = group(g, 0.92, 0, zf);
    pv.userData.door = { key: "wc", open: -1.4 };
    doors.push(pv);
    const fr = matte(0xdfe3e5, 0.4);
    const fg = matte(0xd4eaf2, 0.2, { transparent: true, opacity: 0.88 });
    box(pv, 0.7, 2.0, 0.035, fg, 0.35, 1.0, 0);
    box(pv, 0.7, 0.05, 0.05, fr, 0.35, 2.0, 0);
    box(pv, 0.7, 0.05, 0.05, fr, 0.35, 0.03, 0);
    box(pv, 0.05, 2.0, 0.05, fr, 0.02, 1.0, 0);
    box(pv, 0.05, 2.0, 0.05, fr, 0.68, 1.0, 0);
    const wp = plate("WC", 0.22, 0.12);
    wp.position.set(0.35, 1.55, 0.025);
    pv.add(wp);
  })();
  // ----- tầng 2 -----
  const f1 = floors[1];
  (function () {
    const g = place(f1, -0.4, -2.35, 0, "Vách ngăn");
    const w = 2.6;
    const wd = matte(0x5a3826, 0.7);
    const dk = matte(0x3f2619, 0.6);
    box(g, w, 1.0, 0.08, wd, 0, 0.5, 0);
    box(g, w + 0.04, 0.05, 0.12, dk, 0, 1.025, 0);
    for (let k = 0; k <= 24; k++) box(g, 0.03, 1.2, 0.05, dk, -w / 2 + 0.06 + (k * (w - 0.12)) / 24, 1.65, 0);
    seeThrough(
      box(g, w - 0.1, 1.2, 0.02, matte(0xf3ede0, 0.4, { transparent: true, opacity: 0.35, depthWrite: false }), 0, 1.65, 0),
    );
    box(g, w + 0.04, 0.06, 0.1, dk, 0, 2.28, 0);
    [-1, 1].forEach((sx) => {
      box(g, 0.07, 2.3, 0.1, dk, (sx * w) / 2, 1.15, 0);
    });
    if (festive) midnightClock(g, 1.62, 0.07);
  })();
  const bl = [
    [1950, 3100],
    [3200, 4550],
    [4650, 5850],
    [5950, 7000],
  ];
  bl.forEach((r, i) => {
    const zc = (r[0] + r[1]) / 2000 + ZB;
    const len = (r[1] - r[0]) / 1000;
    booth(f1, -HW + 0.2 + 0.25, zc, len, 0x1f3a73);
    tableSet(
      f1,
      -HW + 0.2 + 0.5 + 0.45,
      zc,
      0.6,
      len - 0.3,
      0,
      [
        // Dãy cuối sát vách kính ban công: hai ghế dịch vào trong cho khỏi chạm kính.
        [0.45, -len / 4 - (i === 3 ? 0.08 : 0), -Math.PI / 2],
        [0.45, len / 4 - (i === 3 ? 0.17 : 0), -Math.PI / 2],
      ].map((c) => {
        return [c[0], c[1], c[2], 0x4a2e22];
      }),
    );
  });
  // Bên phải chỉ còn một bàn đôi sát tường gạch; chỗ kia để bàn tiệc, nên từ cầu thang ra ban công đi thẳng một mạch.
  const pair = [[0, -0.55, 0, 0x4a2e22], [0, 0.55, Math.PI, 0x4a2e22]];
  tableSet(f1, 1.4, 1.45, 0.6, 0.7, 0, pair);
  if (!festive) tableSet(f1, 1.4, 0.02, 0.6, 0.7, 0, pair);
  // cây hoa đào
  (function () {
    const p = P(3500, 3440);
    const g = place(f1, p[0] - 0.1, p[1], 0, "Cây hoa đào");
    cyl(g, 0.08, 0.12, 2.0, matte(0x4a2e22, 0.8), 0, 1, 0, 8).rotation.z = 0.12;
    // Hoa mọc thành chùm nhỏ theo ba cành, như cây thật ở quán; chất liệu hơi tự sáng để mặt dưới tán không xỉn đi.
    const pk = [0xf7a8c6, 0xf08cb4, 0xfcc6da, 0xf59abc].map((color) => matte(color, 0.9, { emissive: 0x4a1c30 }));
    [[-0.55, 2.35, 0.3, 0.7], [-0.45, 2.4, -0.42, -0.75], [-0.75, 2.15, 0, 0.1]].forEach(([x, y, z]) => {
      const limb = cyl(g, 0.02, 0.045, Math.hypot(x, y - 1.75, z), matte(0x4a2e22, 0.8), x / 2 - 0.05, (1.75 + y) / 2, z / 2, 6);
      limb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y - 1.75, z).normalize());
    });
    const r = random(21);
    for (let k = 0; k < 92; k++) {
      const a = r() * 6.28;
      const rad = 0.12 + Math.sqrt(r()) * 0.7;
      const size = 0.09 + r() * 0.1;
      // Cây đứng sát tường phải: tán lệch vào phòng, không đâm xuyên tường.
      const x = Math.min(Math.cos(a) * rad - 0.36, 0.24 - size);
      const rise = 1 - rad / 0.95;
      const petal = add(g, new THREE.SphereGeometry(size, 7, 5), pk[k % 4], x, 1.96 + r() * 0.26 + r() * rise * 1, Math.sin(a) * rad * 1.05, 1, 0.85, 1);
      petal.castShadow = k % 4 === 0;
    }
    if (festive) trimBlossom(g);
  })();
  [P(1600, 2500), P(2900, 5200)].forEach((q) => {
    pendant(f1, q[0], q[1], 2.5);
  });
  lamp(1, 0xffc27c, 0.95, 7.5, 0, 2.6, 0.6);

  // ban công tầng 2: quầy tựa lan can + 5 ghế đẩu
  (function () {
    const g = place(f1, 0, (ZF0 + ZF1) / 2 - 0.5, TH, "Quầy ban công");
    box(g, 3.0, 0.05, 0.4, matte(0x3a2a22, 0.5), 0, 1.0, 0);
    box(g, 3.0, 0.95, 0.08, matte(0x2a2a2e, 0.6), 0, 0.5, 0.18);
    for (let k = 0; k < 5; k++) stool(g, -1.2 + k * 0.6, -0.42, 0.68);
  })();

  // ----- tầng 3: văn phòng thu gọn -----
  lamp(2, 0xffe7c0, 0.9, 11, 0, 2.8, -0.5);
  // ----- tầng 4: kho hàng -----
  const f3 = floors[3];
  (function () {
    const g = group(fronts[3], 0, 0, (ZF0 + ZF1) / 2 - 0.1, TH);
    box(g, LF, FH, 0.2, matte(0xe3d8c2, 0.9), 0, FH / 2, 0);
    const gy = matte(0xa9b0b5, 0.5);
    const dg = matte(0x6e757b, 0.5);
    box(g, 2.6, 2.5, 0.05, gy, 0, 1.3, 0.12);
    for (let k = 0; k < 12; k++) box(g, 2.6, 0.015, 0.06, dg, 0, 0.2 + k * 0.2, 0.13);
    box(g, 2.8, 0.12, 0.1, dg, 0, 2.6, 0.12);
    [-1, 1].forEach((s) => {
      box(g, 0.06, 2.5, 0.08, dg, s * 1.4, 1.25, 0.12);
    });
    box(g, 1.0, 0.34, 0.04, matte(0xf2c94c, 0.6), 1.4, 2.0, 0.11);
    box(g, 0.12, 0.12, 1.2, matte(0x2a2e33, 0.5), -1.2, 3.0, 0.65);
    cyl(g, 0.06, 0.06, 0.1, matte(0x555a60, 0.4), -1.2, 2.9, 1.1, 12).rotation.z = Math.PI / 2;
    cyl(g, 0.012, 0.012, 0.7, matte(0x333), -1.2, 2.55, 1.1, 6);
    box(g, 0.1, 0.12, 0.04, matte(0xf2c94c, 0.5), -1.2, 2.18, 1.1);
    const lp = sph(g, 0.07, new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), 1.4, 2.75, 0.3);
    lp.castShadow = false;
  })();
  const kraft2 = [0xc9a06a, 0xbf9660, 0xd2aa74, 0xb98f5c];
  function cartonBox(p, w, h, d, x, y, z, c) {
    const b = box(p, w, h, d, matte(c, 0.85), x, y, z);
    box(p, w * 0.12, 0.004, d + 0.002, matte(0xe8dcc0, 0.6), x, y + h / 2 + 0.003, z);
    return b;
  }
  function palletStack(x, z, ry, layers) {
    const g = place(f3, x, z, ry, "Pallet hàng đi Nga");
    [-0.5, 0, 0.5].forEach((zz) => {
      box(g, 1.0, 0.1, 0.1, matte(0xb48a58, 0.8), 0, 0.05, zz);
    });
    box(g, 1.0, 0.03, 1.2, matte(0xc4995f, 0.8), 0, 0.115, 0);
    for (let l = 0; l < layers; l++)
      for (let a = 0; a < 2; a++)
        for (let b = 0; b < 2; b++)
          cartonBox(g, 0.46, 0.38, 0.54, -0.25 + a * 0.5, 0.13 + l * 0.39 + 0.19, -0.28 + b * 0.56, kraft2[(l + a + b) % 4]);
    box(g, 1.0, 0.004, 1.2, matte(0xffffff, 0.2, { transparent: true, opacity: 0.18 }), 0, 0.13 + layers * 0.39 + 0.003, 0);
    return g;
  }
  palletStack(-1.1, -1.0, 0, 3);
  (function () {
    const g = place(f3, -1.1, 0.5, 0, "Thùng hàng");
    cartonBox(g, 0.4, 0.22, 0.3, -0.2, 0.11, 0, kraft2[0]);
    cartonBox(g, 0.4, 0.24, 0.3, 0.25, 0.12, 0, kraft2[2]);
    cartonBox(g, 0.4, 0.24, 0.3, 0, 0.34, 0, kraft2[1]);
  })();
  // Khu đóng hàng dọn từ lối vào tầng 1 lên kho, để cửa vào thoáng.
  (function () {
    const g = place(f3, 0, 2.2, 0, "Vạch khu đóng hàng");
    const d = plate("KHU ĐÓNG HÀNG", 2.4, 0.5, "#f2c94c", "#3a2a10");
    d.rotation.x = -Math.PI / 2;
    d.position.set(0, 0.014, 0);
    g.add(d);
    box(g, 3.2, 0.004, 0.06, matte(0xf2c94c, 0.6), 0, 0.012, -0.4);
  })();
  (function () {
    const g = onWall(f3, 2.4, "r", "Biển đóng hàng đi Nga");
    const nt = plate("ĐÓNG HÀNG ĐI NGA", 1.3, 0.3, "#f6efe0", "#8a1c1c");
    nt.position.set(0, 1.7, 0.012);
    g.add(nt);
  })();
  (function () {
    const g = place(f3, 1.28, 2.55, 0, "Bàn đóng hàng");
    box(g, 0.8, 0.05, 1.4, matte(0xc9ced2, 0.35), 0, 0.9, 0);
    [-1, 1].forEach((sx) => {
      [-1, 1].forEach((sz) => {
        box(g, 0.05, 0.88, 0.05, matte(0x555a60, 0.5), sx * 0.36, 0.44, sz * 0.62);
      });
    });
    box(g, 0.7, 0.03, 1.3, matte(0xb8a58a, 0.6), 0, 0.3, 0);
    cyl(g, 0.06, 0.06, 0.05, matte(0xb78a4a), -0.2, 0.96, -0.45, 14).rotation.x = Math.PI / 2;
    cyl(g, 0.07, 0.07, 0.3, matte(0xf2f2f2, 0.3, { transparent: true, opacity: 0.85 }), 0.25, 1.08, -0.5, 14);
    box(g, 0.32, 0.04, 0.3, matte(0x7a7f85, 0.4), 0, 0.945, 0.05);
    box(g, 0.18, 0.1, 0.04, matte(0x1c1c1f, 0.3), 0, 1.0, -0.12);
  })();
  // robot phục vụ tầng 1
  (function () {
    const g = place(f0, 1.41, 0.46, -0.55, "Robot");
    const wh = matte(0xf2f2ee, 0.35);
    const dk = matte(0x2a2e33, 0.4);
    const ac = matte(0x1f6f6b, 0.5);
    const ey = new THREE.MeshBasicMaterial({ color: 0x6fe3ff });
    cyl(g, 0.26, 0.3, 0.12, dk, 0, 0.06, 0, 20);
    cyl(g, 0.2, 0.24, 0.55, wh, 0, 0.4, 0, 20);
    box(g, 0.26, 0.1, 0.02, ac, 0, 0.5, 0.215);
    cyl(g, 0.03, 0.03, 0.08, dk, 0, 0.71, 0, 8);
    box(g, 0.36, 0.26, 0.3, wh, 0, 0.87, 0);
    box(g, 0.3, 0.17, 0.01, dk, 0, 0.88, 0.155);
    [-0.07, 0.07].forEach((x) => {
      sph(g, 0.03, ey, x, 0.9, 0.162, 1, 1, 0.3);
    });
    box(g, 0.08, 0.015, 0.005, ey, 0, 0.83, 0.162);
    cyl(g, 0.01, 0.01, 0.12, dk, 0, 1.06, 0, 6);
    sph(g, 0.03, matte(0xd64545, 0.4), 0, 1.13, 0);
    if (festive) partyHat(g, 0.09, 1.0, 0, 0.13, 0x17356f);
    [-1, 1].forEach((s) => {
      const a = box(g, 0.06, 0.32, 0.06, wh, s * 0.25, 0.5, 0);
      a.rotation.z = s * 0.15;
      sph(g, 0.04, dk, s * 0.275, 0.33, 0);
    });
  })();
  // đèn huỳnh quang trần
  (function () {
    const tm = new THREE.MeshBasicMaterial({ color: 0xf4fff8 });
    [-2.4, -0.6, 1.2].forEach((z) => {
      const t = box(f3, 1.4, 0.05, 0.1, tm, 0, FH - 0.2, z);
      t.castShadow = false;
      box(f3, 1.5, 0.03, 0.14, matte(0xcfd3d6, 0.5), 0, FH - 0.17, z);
    });
  })();
  lamp(3, 0xf4f8ff, 0.9, 11, 0, 2.8, 0.2);

  if (festive) trimHouse({ floors, fronts });

  // ---------- trần tầng trên cùng và hai tầng mờ phía trên ----------
  const lid = new THREE.ExtrudeGeometry(outline(null), { depth: 0.14, bevelEnabled: false });
  lid.rotateX(-Math.PI / 2);
  add(roof, lid, matte(0x7a4a2e, 0.7));
  const ghost = new THREE.Group();
  const mist = new THREE.MeshBasicMaterial({ color: 0x8fabd6, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide });
  const edge = new THREE.LineBasicMaterial({ color: 0x5377b4, transparent: true, opacity: 0.5, depthWrite: false });
  for (let i = OPEN_FLOORS; i < 4; i++) {
    const shape = new THREE.ExtrudeGeometry(outline(null), { depth: FH - 0.16, bevelEnabled: false });
    shape.rotateX(-Math.PI / 2);
    const volume = seeThrough(new THREE.Mesh(shape, mist));
    volume.position.y = i * FH + 0.15;
    volume.add(new THREE.LineSegments(new THREE.EdgesGeometry(shape), edge));
    ghost.add(volume);
  }

  const items = floors.flatMap((floor) => floor.children.filter((child) => child.userData.item));
  items.forEach((item) => (item.userData.solids = solidsOf(item)));
  return { floors, doors, items, walls, fronts, roof, ghost, lights, air, sun, ground };
}
