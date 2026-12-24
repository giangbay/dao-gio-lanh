// Đi dạo trong mô hình: tìm được đường tới mọi chỗ, không đi xuyên đồ, lên xuống cầu thang đúng tầng.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import * as THREE from "three";
import { createNav, SPOTS, stairEnds } from "../src/tour/nav.js";
import { FH, frontAt, HW, OPEN_FLOORS, ZB } from "../src/tour/plan.js";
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
  for (let floor = 0; floor < OPEN_FLOORS; floor++) {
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

test("nhân vật đi từ cửa lên tầng 2 rồi quay về, luôn đứng trên sàn của đúng tầng; tầng 3 đang để mờ nên không có lối lên", () => {
  assert.equal(stairEnds(1).up, undefined);
  assert.ok(stairEnds(0).up && stairEnds(1).down);
  const body = new THREE.Group();
  const walker = createWalker({ body, floors: shop.floors, nav, speed: 1.6, at: SPOTS.door });
  const run = (limit = 4000) => { let steps = 0; while (walker.step(1 / 30) && steps < limit) steps += 1; return steps; };
  assert.ok(walker.travel(SPOTS.sofa));
  run();
  assert.equal(walker.at.floor, 1);
  assert.equal(body.parent, shop.floors[1]);
  assert.equal(body.position.y, 0);
  assert.ok(near(walker.at, SPOTS.sofa));
  assert.ok(Math.abs(body.getWorldPosition(new THREE.Vector3()).y - FH) < 1e-6);
  assert.ok(walker.travel(SPOTS.door));
  run();
  assert.equal(walker.at.floor, 0);
  assert.ok(near(walker.at, SPOTS.door));
});

/** Chỗ trống quanh từng điểm trên sàn, tính cả ghế, robot và thứ treo ngang tầm người. Trả về: có lối rộng width từ from tới to không. */
function hasAisle(floor, from, to, width) {
  const solids = [];
  shop.items.filter(({ userData: { item } }) => item.floor === floor && !item.hung).forEach((item) => item.traverse((part) => {
    if (!part.isMesh) return;
    const { min, max } = new THREE.Box3().setFromObject(part);
    if (max.y - floor * FH > 0.12 && min.y - floor * FH < 1.7) solids.push([min.x, max.x, min.z, max.z]);
  }));
  const reach = width / 2;
  const isClear = (x, z) => Math.abs(x) <= HW - 0.2 - reach && z >= ZB + 0.2 + reach && z <= frontAt(x) - 0.2 - reach
    && solids.every(([left, right, rear, front]) => Math.hypot(Math.max(left - x, 0, x - right), Math.max(rear - z, 0, z - front)) >= reach);
  const step = 0.03;
  const key = (x, z) => `${x},${z}`;
  const [goalX, goalZ] = to.map((value) => Math.round(value / step));
  const start = from.map((value) => Math.round(value / step));
  const seen = new Set([key(...start)]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const [x, z] = queue[head];
    if (x === goalX && z === goalZ) return true;
    for (const next of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) {
      if (seen.has(key(...next)) || !isClear(next[0] * step, next[1] * step)) continue;
      seen.add(key(...next));
      queue.push(next);
    }
  }
  return false;
}

test("lối đi thoáng, tính cả ghế: từ cửa thẳng tới quầy, vào cầu thang, và từ cầu thang tầng 2 ra ban công", () => {
  shop.floors[0].parent.updateMatrixWorld(true);
  assert.ok(hasAisle(0, [0, 2.6], [0, 0.9], 0.9), "cửa tới quầy bar: ít nhất 90 cm");
  assert.ok(hasAisle(0, [0, 0.9], [-1.3, -2.1], 0.48), "quầy tới chân cầu thang: gần nửa mét, hẹp nhất cạnh bàn thờ");
  assert.ok(hasAisle(1, [1.05, -1.7], [0.36, 1.9], 0.9), "tầng 2, từ cầu thang ra cửa ban công: ít nhất 90 cm");
});

test("điều khiển bằng phím: chạm đồ thì trượt dọc theo, không xuyên qua; đang trên cầu thang thì đi hết cầu thang", () => {
  const walker = createWalker({ body: new THREE.Group(), floors: shop.floors, nav, speed: 1.6, at: SPOTS.door });
  for (let i = 0; i < 400; i++) {
    walker.push(1, -0.4, 1 / 30);
    assert.ok(nav.isFree(walker.at.floor, walker.at.x, walker.at.z));
  }
  assert.ok(walker.at.x > 0.3, "vẫn trượt đi được");
  walker.travel(SPOTS.sofa);
  while (walker.step(1 / 30) && !walker.onStairs());
  assert.ok(walker.onStairs());
  const before = { ...walker.at };
  walker.push(1, 0, 1 / 30);
  assert.deepEqual({ ...walker.at }, before);
});

test("bàn ghế, robot và đồ trang trí không đặt chồng lên nhau, không chạm vách kính", () => {
  shop.floors[0].parent.updateMatrixWorld(true);
  // Phần chạm sàn hoặc ngang tầm bàn của từng món, theo từng ghế.
  const tight = (part) => {
    // Đo theo từng đỉnh: món xoay chéo không bị tính phình ra như hộp bao.
    const box = new THREE.Box3();
    const spot = new THREE.Vector3();
    part.traverse(({ isMesh, geometry, matrixWorld }) => {
      const points = isMesh ? geometry.attributes.position : { count: 0 };
      for (let i = 0; i < points.count; i++) box.expandByPoint(spot.fromBufferAttribute(points, i).applyMatrix4(matrixWorld));
    });
    return box;
  };
  const feet = shop.items.filter(({ userData: { item } }) => /^(Bàn|Ghế|Robot|Góc chụp|Cây$|Quầy bar)/.test(item.name) && item.floor < OPEN_FLOORS).flatMap((item) => {
    const seats = item.children.filter((part) => part.userData.light);
    const boxOf = (parts) => parts.reduce((all, part) => all.union(tight(part)), new THREE.Box3());
    const body = boxOf(item.children.filter((part) => !seats.includes(part) && tight(part).min.y - item.userData.item.floor * FH < 1));
    return [{ item, box: body }, ...seats.map((seat) => ({ item, box: boxOf([seat]) }))].map((part) => ({ ...part, floor: item.userData.item.floor, name: item.userData.item.name }));
  });
  for (const [index, one] of feet.entries()) {
    for (const two of feet.slice(index + 1)) {
      if (one.item === two.item || one.floor !== two.floor) continue;
      const deep = ["x", "z"].map((axis) => Math.min(one.box.max[axis], two.box.max[axis]) - Math.max(one.box.min[axis], two.box.min[axis]));
      assert.ok(Math.min(...deep) < 0.07, `tầng ${one.floor + 1}: ${one.name} và ${two.name} chồng nhau ${Math.min(...deep).toFixed(2)} m`);
    }
    if (one.floor === 1 && one.name === "Bàn ghế") {
      const glass = frontAt(one.box.max.x) - 1.27 - 0.05;
      assert.ok(one.box.max.z < glass + 0.01, `ghế chạm vách kính ${(one.box.max.z - glass).toFixed(2)} m`);
    }
  }
});
