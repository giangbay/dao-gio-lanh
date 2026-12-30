// Mô hình 3D của quán: đủ bốn tầng, đúng biển hiệu, và khách không xem 3D thì không phải tải.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import * as THREE from "three";
import { FLOORS, fromSide, intoFloor, SIDES, wholeHouse } from "../src/tour/floors.js";
import { DEEPEST, entryOf, floorAt, HIGHEST, poseAt, stopAt, STOPS } from "../src/tour/journey.js";
import { createFollower, createGlide } from "../src/tour/motion.js";
import { FH, frontAt, HW, OPEN_FLOORS, ZB } from "../src/tour/plan.js";
import { isFestive, newYearClock, newYearStage, untilNewYear } from "../src/tour/season.js";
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

test("phóng to là đi qua từng góc quán: từ ngoài phố vào tầng 1, theo cầu thang lên tầng 2, ra ban công rồi giao thừa", () => {
  assert.deepEqual(STOPS.map(({ floor }) => floor ?? 0), [0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 0]);
  assert.ok(STOPS.every(({ floor }) => !floor || floor <= OPEN_FLOORS), "không đi vào tầng còn để mờ");
  assert.deepEqual([entryOf(1), entryOf(2), floorAt(3.2), floorAt(8), floorAt(0), stopAt(99), stopAt(-1)], [2, 7, 1, 2, null, DEEPEST, 0]);
  for (const aspect of [0.5, 1, 1.8]) {
    const eyeOf = ({ x, y, z, radius, theta, phi }) => [x + radius * Math.sin(phi) * Math.sin(theta), y + radius * Math.cos(phi), z + radius * Math.sin(phi) * Math.cos(theta)];
    let last = null;
    for (let depth = 0; depth <= DEEPEST + 1e-9; depth += 0.01) {
      const pose = poseAt(depth, aspect);
      const eye = eyeOf(pose);
      const where = `độ sâu ${depth.toFixed(2)}, khung ${aspect}`;
      assert.ok([...eye, pose.fov, pose.night].every(Number.isFinite) && pose.fov >= 36 && pose.fov <= 86 && pose.night >= 0 && pose.night <= 1, where);
      if (pose.inside && eye[2] < 2.2) {
        assert.ok(Math.abs(eye[0]) < HW - 0.2 && eye[2] > ZB + 0.2 && eye[2] < frontAt(eye[0]), `${where}: máy quay ra ngoài tường`);
        assert.ok(eye[1] > 1.2 && eye[1] < OPEN_FLOORS * FH, `${where}: cao ${eye[1].toFixed(2)}`);
      }
      if (last) {
        assert.ok(Math.hypot(...eye.map((value, axis) => value - last.eye[axis])) < (pose.inside && last.inside ? 0.6 : 1.4), `${where}: máy quay nhảy`);
        const turned = Math.abs(Math.atan2(Math.sin(pose.theta - last.theta), Math.cos(pose.theta - last.theta)));
        assert.ok(turned < 0.16, `${where}: quay ngoắt ${turned.toFixed(2)}`);
      }
      last = { ...pose, eye };
    }
  }
  assert.ok(poseAt(HIGHEST, 1.8).radius > poseAt(0, 1.8).radius, "vẫn lùi ra xa thêm được");
  assert.ok(poseAt(0, 1.8).night === 0 && poseAt(DEEPEST, 1.8).night === 1, "đi từ ban ngày tới nửa đêm");
});

test("đồ trang trí năm mới tự cất sau rằm; số ngày còn lại tính theo giờ Hà Nội", () => {
  assert.equal(isFestive(Date.parse("2026-12-24T12:00:00+07:00")), true);
  assert.equal(isFestive(Date.parse("2027-02-21T23:00:00+07:00")), true);
  assert.equal(isFestive(Date.parse("2027-02-22T00:01:00+07:00")), false);
  assert.equal(untilNewYear(Date.parse("2026-12-24T22:00:00+07:00")), "Còn 7 ngày nữa tới 2027");
  assert.equal(untilNewYear(Date.parse("2026-12-31T20:30:00+07:00")), "Còn 3 giờ nữa tới 2027");
  assert.equal(untilNewYear(Date.parse("2026-12-31T23:50:00+07:00")), "Còn 10 phút nữa tới 2027");
  assert.equal(untilNewYear(Date.parse("2027-01-01T00:00:00+07:00")), "Chúc mừng năm mới 2027");
});

test("dải năm mới ở trang chủ đếm theo giờ Hà Nội, đúng 0 giờ thì chúc mừng, hết ngày 3/1 thì tự cất", () => {
  const at = (clock) => Date.parse(`${clock}+07:00`);
  assert.deepEqual(newYearClock(at("2026-12-31T04:35:55")), { hours: 19, minutes: 24, seconds: 5 });
  assert.deepEqual(newYearClock(at("2026-12-31T23:59:59")), { hours: 0, minutes: 0, seconds: 1 });
  assert.deepEqual(newYearClock(at("2027-01-01T00:00:01")), { hours: 0, minutes: 0, seconds: 0 });
  assert.deepEqual(["2026-12-31T23:59:59", "2027-01-01T00:00:00", "2027-01-03T23:59:59", "2027-01-04T00:00:00"].map((clock) => newYearStage(at(clock))), ["counting", "greeting", "greeting", "over"]);
});

test("mô hình có bốn tầng, cửa mở được, biển ghi Café 448 Tây Sơn", async () => {
  const words = [];
  globalThis.document = { createElement: () => fakeCanvas(words) };
  try {
    const { buildShop } = await import("../src/tour/building.js");
    const scene = new THREE.Scene();
    const { floors, doors, items, walls, fronts, roof } = buildShop(scene, { festive: true });
    assert.equal(floors.length, 4);
    const names = items.map((item) => item.userData.item.name);
    for (const name of ["Quầy bar", "Cây hoa đào", "Robot", "Bàn cao bên phải", "Góc chụp ảnh 2027", "Bàn tiệc năm mới", "Tủ đông 2", "Pallet hàng đi Nga"]) assert.ok(names.includes(name), name);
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
    assert.ok(words.includes("2027") && words.includes("Chúc mừng năm mới"));
    // Hết mùa thì không còn món trang trí nào, bàn ghế vẫn ở chỗ mới.
    words.length = 0;
    const plain = buildShop(new THREE.Scene(), { festive: false }).items.map((item) => item.userData.item.name);
    assert.ok(!plain.some((name) => /2027|năm mới/.test(name)) && plain.includes("Bàn cao bên phải"));
    assert.ok(!words.includes("2027"));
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
    assert.ok(after.meshes < 380, `sau: ${after.meshes}`);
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
    scene.add(shop.roof, shop.ghost);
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
    shell.settings.shown = [false, true, true, true];
    settle("front");
    assert.deepEqual(shop.floors.map((floor) => floor.visible), [false, true, false, false], "tầng 3, tầng 4 chỉ có hình mờ, không bao giờ hiện đồ đạc");
    assert.ok(shop.ghost.visible);
    shell.settings.shown = [true, true, true, true];
    shell.settings.cut = 1.5;
    shell.settings.ghost = false;
    settle("front");
    assert.deepEqual(shop.floors.map((floor) => floor.visible), [true, true, false, false], "tầng 2 đang tan một nửa");
    assert.ok(shop.floors[1].position.y > FH + 0.5, "tầng đang tan thì nhấc lên");
    assert.equal(shop.ghost.visible, false);
    shell.settings.cut = OPEN_FLOORS;
    shell.settings.walls = "none";
    settle("front");
    assert.ok(["left", "right", "back"].every((side) => height(side) < 0.1));
    shell.settings.inside = true;
    settle("front");
    assert.ok(["left", "right", "back"].every((side) => height(side) === 1) && shop.roof.visible, "đứng trong nhà thì tường và trần hiện đủ");
    shell.settings.inside = false;
    shell.settings.walls = "all";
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
