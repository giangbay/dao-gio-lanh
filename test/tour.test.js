// Mô hình 3D của quán: đủ bốn tầng, đúng biển hiệu, và khách không xem 3D thì không phải tải.
import { DEEPEST, depthOf, diveAngles, diveView, floorAt, HIGHEST } from "../src/tour/dive.js";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import * as THREE from "three";
import { FLOORS, fromSide, intoFloor, SIDES, wholeHouse } from "../src/tour/floors.js";
import { createFollower, createGlide } from "../src/tour/motion.js";
import { FH } from "../src/tour/plan.js";
import { appRoot } from "./helpers.js";

/** Canvas giả: đủ để vẽ hoa văn trong Node và ghi lại mọi chữ được viết lên biển. */
function fakeCanvas(words) {
  const context = new Proxy({}, {
    get: (target, name) => (name === "fillText" ? (text) => words.push(text) : target[name] ?? (() => {})),
    set: (target, name, value) => { target[name] = value; return true; },
  });
  return { width: 0, height: 0, getContext: () => context };
}

test("đủ bốn tầng, nói rõ tầng nào không dành cho khách; đủ năm mặt, không có mặt đất", () => {
  assert.deepEqual(FLOORS.map(({ label }) => label), ["Tầng 1", "Tầng 2", "Tầng 3", "Tầng 4"]);
  assert.match(FLOORS[2].note, /khu riêng của quán/i);
  assert.match(FLOORS[3].note, /kho/i);
  assert.deepEqual(SIDES.map(({ label }) => label), ["Trước", "Phải", "Sau", "Trái", "Trên"]);
  assert.equal(new Set(SIDES.filter(({ id }) => id !== "top").map(({ theta }) => Math.round(Math.sin(theta) * 2) + Math.round(Math.cos(theta) * 9))).size, 4, "bốn hướng khác nhau");
});

test("khung hẹp như điện thoại thì lùi máy quay ra xa để không cắt mất hai bên", () => {
  for (const pose of [wholeHouse, (aspect) => intoFloor(2, aspect), ...SIDES.map((side) => (aspect) => fromSide(side, aspect))]) {
    assert.ok(pose(0.55).radius >= pose(1.8).radius);
    assert.ok(pose(0.55).radius < 45, `${pose(0.55).radius}`);
  }
  assert.ok(fromSide(SIDES[0], 1.8, 0, FH).radius < fromSide(SIDES[0], 1.8).radius, "chỉ còn một tầng thì nhìn gần hơn");
});

test("chuyển động bắt đầu và kết thúc chậm; đổi ý giữa chừng thì đi tiếp từ chỗ đang đứng", () => {
  const glide = createGlide(0);
  glide.to(1, 0, { duration: 1000 });
  const at = (time) => { glide.step(time); return glide.value; };
  assert.ok(at(100) < 0.02 && Math.abs(at(500) - 0.5) < 1e-9 && at(900) > 0.98);
  at(600);
  const middle = glide.value;
  glide.to(0, 600, { duration: 1000 });
  assert.ok(Math.abs(at(610) - middle) < 0.01, "không giật");
  assert.equal(at(1600), 0);
  assert.equal(glide.step(1700), false, "tới nơi thì thôi vẽ");

  for (const seconds of [1 / 60, 0.2]) {
    const eye = createFollower({ x: 0 });
    eye.goal.x = 10;
    let steps = 0;
    while (eye.step(seconds, 0.4) && steps < 2000) { steps += 1; assert.ok(eye.now.x <= 10.01, "không vọt quá đích"); }
    assert.equal(eye.now.x, 10);
    assert.ok(steps * seconds < 6);
  }
});

test("phóng to là bay từ cả nhà xuống tầng 4, 3, 2 rồi 1; tầng đã qua tan dần, khoảng cách không nhảy", () => {
  for (const aspect of [0.5, 1.8]) {
    const seen = [];
    let last = diveView(HIGHEST, aspect);
    for (let depth = HIGHEST; depth <= DEEPEST; depth += 0.01) {
      const view = diveView(depth, aspect);
      assert.ok(view.cut <= last.cut + 1e-9 && view.y <= last.y + 1e-9 + (depth < 0.62 ? 9 : 0), "chỉ đi xuống");
      assert.ok(Math.abs(view.radius - last.radius) < 0.6 && Math.abs(view.y - last.y) < 0.3 && last.cut - view.cut < 0.1, "đi êm, không nhảy");
      if (seen.at(-1) !== floorAt(depth)) seen.push(floorAt(depth));
      last = view;
    }
    assert.deepEqual(seen, [null, 4, 3, 2, 1]);
    assert.equal(last.cut, 1, "tầng 1 không bao giờ tan");
    for (const floor of [4, 3, 2, 1]) assert.deepEqual([floorAt(depthOf(floor)), Math.round(diveView(depthOf(floor), aspect).cut)], [floor, floor]);
  }
  // Đang nhìn ngang mà bay xuống hết thì gần như nhìn thẳng từ trên, đi theo vòng xoay gần nhất.
  let angles = { theta: 6, phi: 1.14 };
  for (let depth = 0.05; depth < 2; depth += 0.05) angles = diveAngles(angles, 0.05, depth, 0.5);
  assert.ok(angles.phi < 0.4 && Math.abs(angles.theta - 2 * Math.PI) < 0.1);
});

test("mô hình có bốn tầng, cửa mở được, biển ghi Café 448 Tây Sơn", async () => {
  const words = [];
  globalThis.document = { createElement: () => fakeCanvas(words) };
  try {
    const { buildShop } = await import("../src/tour/building.js");
    const scene = new THREE.Scene();
    const { floors, doors, items, walls, fronts, roof } = buildShop(scene);
    assert.equal(floors.length, 4);
    const names = items.map((item) => item.userData.item.name);
    for (const name of ["Quầy bar", "Cây hoa đào", "Robot", "Bàn cao trước quầy", "Tủ đông 2", "Pallet hàng đi Nga"]) assert.ok(names.includes(name), name);
    assert.ok(names.every(Boolean), "món nào cũng có tên");
    assert.deepEqual(walls.map(({ floor, side }) => `${floor}${side}`).sort(), [0, 1, 2, 3].flatMap((floor) => ["back", "left", "right"].map((side) => `${floor}${side}`)));
    assert.equal(fronts.length, 4);
    // Phần của tầng nào nằm trong tầng đó, thì ẩn tầng mới không sót lại mảng nào lơ lửng.
    scene.updateMatrixWorld(true);
    floors.forEach((floor, index) => {
      const { min, max } = new THREE.Box3().setFromObject(floor);
      assert.ok(min.y > index * FH - 0.3 && max.y < (index + 1) * FH + 1.3, `tầng ${index + 1}: ${min.y.toFixed(2)} tới ${max.y.toFixed(2)}`);
    });
    assert.ok(!roof.parent);
    assert.ok(floors[0].children.length > 10 && floors[1].children.length > 10 && floors[3].children.length > 3);
    assert.equal(doors.length, 3, "hai cánh cửa chính và cửa nhà vệ sinh");
    assert.ok(words.includes("Café") && words.includes("448") && words.includes("Tây Sơn"), words.join(" | "));
    assert.ok(!words.some((text) => /Anh Giang/i.test(text)));
    scene.traverse((object) => {
      assert.ok([object.position.x, object.position.y, object.position.z].every(Number.isFinite), object.name);
    });
  } finally {
    delete globalThis.document;
  }
});

test("gộp khối cho nhẹ máy: ít lượt vẽ hơn hẳn, hình không đổi, cửa vẫn mở riêng được", async () => {
  globalThis.document = { createElement: () => fakeCanvas([]) };
  try {
    const { buildShop } = await import("../src/tour/building.js");
    const { mergeStill } = await import("../src/tour/merge.js");
    const measure = (scene) => {
      let meshes = 0;
      let triangles = 0;
      scene.updateMatrixWorld(true);
      scene.traverse(({ isMesh, geometry }) => {
        if (!isMesh) return;
        meshes += 1;
        triangles += (geometry.index ?? geometry.attributes.position).count / 3;
      });
      const box = new THREE.Box3().setFromObject(scene);
      return { meshes, triangles, size: [...box.min.toArray(), ...box.max.toArray()].map((value) => Math.round(value * 100) / 100) };
    };
    const scene = new THREE.Scene();
    const { doors, items } = buildShop(scene);
    const before = measure(scene);
    const doorParts = doors.map((door) => door.children.length);
    items.forEach((item) => mergeStill(item));
    mergeStill(scene, [...doors, ...items]);
    const after = measure(scene);
    assert.ok(items.every((item) => item.parent && item.children.length), "đồ vật vẫn dời riêng được");
    assert.ok(before.meshes > 700, `trước: ${before.meshes}`);
    assert.ok(after.meshes < 320, `sau: ${after.meshes}`);
    assert.equal(after.triangles, before.triangles);
    assert.deepEqual(after.size, before.size);
    assert.deepEqual(doors.map((door) => door.children.length), doorParts);
  } finally {
    delete globalThis.document;
  }
});

test("tường che tầm nhìn thì hạ, đồ treo trên đó ẩn theo; ẩn tầng thì chỉ tầng đó biến mất", async () => {
  globalThis.document = { createElement: () => fakeCanvas([]) };
  try {
    const { buildShop } = await import("../src/tour/building.js");
    const { createShell } = await import("../src/tour/shell.js");
    const scene = new THREE.Scene();
    const shop = buildShop(scene);
    scene.add(shop.roof);
    const shell = createShell(shop);
    let clock = 0;
    const settle = (side) => { let steps = 0; const { theta, phi } = SIDES.find(({ id }) => id === side); while (shell.step((clock += 40), { theta, phi, calm: false }) && steps < 200) steps += 1; assert.ok(steps < 100, "phải dừng lại"); };
    const height = (side, floor = 0) => shop.walls.find((wall) => wall.side === side && wall.floor === floor).mesh.scale.y;
    settle("right");
    assert.ok(height("right") === 1 && shop.roof.visible, "nhà còn đóng kín thì tường nào cũng đứng");
    shell.settings.closed = false;
    settle("right");
    assert.ok(height("right") < 0.1 && height("left") === 1 && height("back") === 1 && !shop.roof.visible);
    const shelf = shop.items.find((item) => item.userData.item.name === "Kệ ly");
    assert.equal(shelf.visible, false);
    settle("left");
    assert.ok(height("left") < 0.1 && height("right") === 1 && shelf.visible);
    settle("top");
    assert.ok(["left", "right", "back"].every((side) => height(side) === 1), "nhìn từ trên thì không tường nào che");
    shell.settings.shown = [true, true, false, true];
    settle("front");
    assert.deepEqual(shop.floors.map((floor) => floor.visible), [true, true, false, true]);
    shell.settings.shown = [true, true, true, true];
    shell.settings.cut = 2.5;
    settle("front");
    assert.deepEqual(shop.floors.map((floor) => floor.visible), [true, true, true, false], "đang bay qua tầng 3");
    assert.ok(shop.floors[2].position.y > 2 * 3.3 + 0.5, "tầng đang tan thì nhấc lên");
    shell.settings.cut = 4;
    shell.settings.walls = "none";
    settle("front");
    assert.ok(["left", "right", "back"].every((side) => height(side) < 0.1));
    shell.settings.walls = "all";
    shell.settings.shown = [true, true, true, true];
    settle("back");
    assert.ok(height("back") === 1 && shop.roof.visible);
  } finally {
    delete globalThis.document;
  }
});

test("phần 3D nằm ở file riêng: trang và máy chủ không kéo theo three", () => {
  const assets = join(appRoot, "build/client/assets");
  const has3d = (file) => readFileSync(file, "utf8").includes("WebGLRenderer");
  const scripts = readdirSync(assets).filter((file) => file.endsWith(".js"));
  assert.deepEqual(scripts.filter((file) => has3d(join(assets, file))).map((file) => file.split("-")[0]), ["tour"]);
  const server = readdirSync(join(appRoot, "build/server"), { recursive: true }).filter((file) => file.endsWith(".js"));
  assert.deepEqual(server.filter((file) => has3d(join(appRoot, "build/server", file))), []);
  assert.ok(existsSync(join(appRoot, "public/minh-hoa/tham-quan-3d.webp")), "ảnh tĩnh");
});
