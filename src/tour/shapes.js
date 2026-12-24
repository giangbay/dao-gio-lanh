// Khối cơ bản để dựng mô hình: hộp, trụ, cầu, chất liệu, hoa văn vẽ bằng canvas, và cách đặt một món đồ vào nhà.
import * as THREE from "three";
import { HW } from "./plan.js";

export function random(s) {
  return function () {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
export function drawTexture(w, h, fn) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  fn(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
export function textured(tex, rx, ry, o) {
  const t = tex.clone();
  t.needsUpdate = true;
  t.repeat.set(rx, ry);
  const p = { map: t, roughness: 0.8 };
  if (o) for (const k in o) p[k] = o[k];
  return new THREE.MeshStandardMaterial(p);
}
export function plate(tx, w, h, bg, fg, fs) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = Math.max(32, Math.round((512 * h) / w));
  const g = c.getContext("2d");
  g.fillStyle = bg || "#f6efe0";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg || "#1f4f4c";
  g.font = `700 ${fs || Math.round(c.height * 0.5)}px "Hanken Grotesk Variable", Arial, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(tx, c.width / 2, c.height / 2 + 2, c.width * 0.92);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}

export function matte(c, r, o) {
  const p = { color: c, roughness: r == null ? 0.8 : r };
  if (o) for (const k in o) p[k] = o[k];
  return new THREE.MeshStandardMaterial(p);
}
export function add(p, g, m, x, y, z, sx, sy, sz) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x || 0, y || 0, z || 0);
  if (sx) o.scale.set(sx, sy, sz);
  o.castShadow = true;
  o.receiveShadow = true;
  p.add(o);
  return o;
}
export function box(p, w, h, d, m, x, y, z) {
  return add(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);
}
export function cyl(p, rt, rb, h, m, x, y, z, sg) {
  return add(p, new THREE.CylinderGeometry(rt, rb, h, sg || 16), m, x, y, z);
}
export function sph(p, r, m, x, y, z, sx, sy, sz) {
  return add(p, new THREE.SphereGeometry(r, 16, 12), m, x, y, z, sx, sy, sz);
}
export function group(p, x, y, z, ry) {
  const g = new THREE.Group();
  g.position.set(x || 0, y || 0, z || 0);
  g.rotation.y = ry || 0;
  p.add(g);
  return g;
}

// Đặt một món đồ có tên lên sàn của tầng p. Khách dời được món này khi bật chế độ sắp xếp.
export function place(p, x, z, ry, name) {
  const g = group(p, x, 0, z, ry);
  g.userData.item = { name, floor: p.userData.floor, hung: false };
  return g;
}
// Treo một món đồ lên tường trái ('l') hoặc tường phải ('r'). Dời đi đâu cũng bám tường.
export function onWall(p, z, side, name) {
  const g = side === "l" ? place(p, -HW + 0.2, z, Math.PI / 2, name) : place(p, HW - 0.2, z, -Math.PI / 2, name);
  g.userData.item.hung = true;
  return g;
}
// Kính: bấm xuyên qua được để mở cửa phía sau.
export function seeThrough(o) {
  o.userData.seeThrough = true;
  return o;
}
