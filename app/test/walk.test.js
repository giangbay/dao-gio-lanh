// Đi dạo trong mô hình: tìm được đường tới mọi chỗ, không đi xuyên đồ, lên xuống cầu thang đúng tầng.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import * as THREE from "three";
import { createNav, SPOTS } from "../src/tour/nav.js";
import { FH } from "../src/tour/plan.js";
import { createWalker } from "../src/tour/walker.js";

let shop;
let nav;
before(async () => {
  const context = new Proxy({}, { get: (target, name) => target[name] ?? (() => {}), set: (target, name, value) => { target[name] = value; return true; } });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  const { buildShop } = await import("../src/tour/building.js");
  shop = buildShop(new THREE.Scene());
  delete globalThis.document;
  nav = createNav(shop.items);
});
const near = (a, b, gap = 0.35) => Math.hypot(a.x - b.x, a.z - b.z) < gap;

test("không đứng được trong tường, quầy bar, nhà vệ sinh hay ô cầu thang; lối đi thì được", () => {
  assert.equal(nav.isFree(0, 0.55, -0.2), false, "quầy bar");
  assert.equal(nav.isFree(0, 1.3, -3.4), false, "nhà vệ sinh");
  assert.equal(nav.isFree(0, 1.9, 0), false, "tường phải");
  assert.equal(nav.isFree(1, -0.5, -3.7), false, "ô cầu thang");
  assert.equal(nav.isFree(1, 1, 2.3), false, "vách kính ban công");
  assert.equal(nav.isFree(0, 0, 3), true, "sau cửa chính");
  assert.equal(nav.isFree(1, 0, 0.9), true, "giữa tầng 2");
});

test("từ cửa chính tới được mọi điểm robot biết, đường đi không cắt qua đồ", () => {
  const door = { ...SPOTS.door, y: 0 };
  for (const [name, spot] of Object.entries(SPOTS)) {
    const path = nav.route(door, spot);
    assert.ok(path, `không có đường tới ${name}`);
    const end = path.at(-1) ?? door;
    assert.equal(end.floor, spot.floor, name);
    assert.ok(near(end, spot, 0.5), `${name}: dừng ở ${end.x.toFixed(2)}, ${end.z.toFixed(2)}`);
  }
  for (let floor = 0; floor < 4; floor++) {
    assert.ok(nav.route(door, { floor, x: 0, z: 1 }), `tầng ${floor + 1}`);
    assert.ok(nav.route({ floor, x: 0, y: 0, z: 1 }, SPOTS.door), `từ tầng ${floor + 1} về cửa`);
  }
  const flat = nav.route(door, SPOTS.bar);
  for (let i = 1; i < flat.length; i++) {
    for (let t = 0; t <= 1; t += 0.1) {
      const x = flat[i - 1].x + (flat[i].x - flat[i - 1].x) * t;
      const z = flat[i - 1].z + (flat[i].z - flat[i - 1].z) * t;
      assert.ok(nav.isFree(0, x, z), `cắt qua đồ ở ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
});

test("dời đồ chắn lối thì đường đi tính lại", () => {
  const box = shop.items.find((item) => item.userData.item.name === "Thùng hàng");
  const { x, z } = box.position;
  assert.equal(nav.isFree(3, 0.8, 1.5), true);
  box.position.set(0.8, 0, 1.5);
  nav.refresh();
  assert.equal(nav.isFree(3, 0.8, 1.5), false);
  box.position.set(x, 0, z);
  nav.refresh();
});

test("nhân vật đi từ cửa lên tầng 4 rồi quay về, luôn đứng trên sàn của đúng tầng", () => {
  const body = new THREE.Group();
  const walker = createWalker({ body, floors: shop.floors, nav, speed: 1.6, at: SPOTS.door });
  const run = (limit = 4000) => { let steps = 0; while (walker.step(1 / 30) && steps < limit) steps += 1; return steps; };
  assert.ok(walker.travel({ floor: 3, x: 0.5, z: 1 }));
  run();
  assert.equal(walker.at.floor, 3);
  assert.equal(body.parent, shop.floors[3]);
  assert.equal(body.position.y, 0);
  assert.ok(near(walker.at, { x: 0.5, z: 1 }));
  assert.ok(Math.abs(body.getWorldPosition(new THREE.Vector3()).y - 3 * FH) < 1e-6);
  assert.ok(walker.travel(SPOTS.door));
  run();
  assert.equal(walker.at.floor, 0);
  assert.ok(near(walker.at, SPOTS.door));
});

test("điều khiển bằng phím: chạm đồ thì trượt dọc theo, không xuyên qua; đang trên cầu thang thì đi hết cầu thang", () => {
  const walker = createWalker({ body: new THREE.Group(), floors: shop.floors, nav, speed: 1.6, at: SPOTS.door });
  for (let i = 0; i < 400; i++) {
    walker.push(1, -0.4, 1 / 30);
    assert.ok(nav.isFree(walker.at.floor, walker.at.x, walker.at.z));
  }
  assert.ok(walker.at.x > 0.3, "vẫn trượt đi được");
  walker.travel({ floor: 1, x: 0, z: 1 });
  while (walker.step(1 / 30) && !walker.onStairs());
  assert.ok(walker.onStairs());
  const before = { ...walker.at };
  walker.push(1, 0, 1 / 30);
  assert.deepEqual({ ...walker.at }, before);
});
