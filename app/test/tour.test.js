// Mô hình 3D của quán: đủ bốn tầng, đúng biển hiệu, và khách không xem 3D thì không phải tải.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import * as THREE from "three";
import { TOUR_VIEWS, viewRadius } from "../src/tour/floors.js";
import { appRoot } from "./helpers.js";

/** Canvas giả: đủ để vẽ hoa văn trong Node và ghi lại mọi chữ được viết lên biển. */
function fakeCanvas(words) {
  const context = new Proxy({}, {
    get: (target, name) => (name === "fillText" ? (text) => words.push(text) : target[name] ?? (() => {})),
    set: (target, name, value) => { target[name] = value; return true; },
  });
  return { width: 0, height: 0, getContext: () => context };
}

test("có toàn cảnh và đủ bốn tầng, nói rõ tầng nào không dành cho khách", () => {
  assert.deepEqual(TOUR_VIEWS.map((view) => view.id), ["all", "1", "2", "3", "4"]);
  assert.deepEqual(TOUR_VIEWS.map((view) => view.label), ["Toàn cảnh", "Tầng 1", "Tầng 2", "Tầng 3", "Tầng 4"]);
  const note = (id) => TOUR_VIEWS.find((view) => view.id === id).note;
  assert.match(note("all"), /tầng 1 và tầng 2/);
  assert.match(note("3"), /khu riêng của quán/i);
  assert.match(note("4"), /kho/i);
  const heights = TOUR_VIEWS.slice(1).map((view) => view.target[1]);
  assert.deepEqual(heights, [...heights].sort((a, b) => a - b), "tầng cao hơn thì nhìn cao hơn");
});

test("khung hẹp như điện thoại thì lùi máy quay ra xa để không cắt mất hai bên", () => {
  for (const view of TOUR_VIEWS) {
    assert.equal(viewRadius(view, 16 / 9), view.radius);
    assert.ok(viewRadius(view, 0.8) > view.radius, view.id);
    assert.ok(viewRadius(view, 0.8) < view.radius * 2.2, view.id);
  }
});

test("mô hình có bốn tầng, cửa mở được, biển ghi Café 448 Tây Sơn", async () => {
  const words = [];
  globalThis.document = { createElement: () => fakeCanvas(words) };
  try {
    const { buildShop } = await import("../src/tour/building.js");
    const scene = new THREE.Scene();
    const { floors, doors, items, leftWall, roof } = buildShop(scene);
    assert.equal(floors.length, 4);
    const names = items.map((item) => item.userData.item.name);
    for (const name of ["Quầy bar", "Cây hoa đào", "Robot", "Bàn cao trước quầy", "Tủ đông 2", "Pallet hàng đi Nga"]) assert.ok(names.includes(name), name);
    assert.ok(names.every(Boolean), "món nào cũng có tên");
    assert.ok(leftWall.children.length === 4 && roof.children.length === 5);
    assert.ok(!leftWall.parent && !roof.parent, "mặc định ẩn tường trái và mái như ứng dụng");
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

test("phần 3D nằm ở file riêng: trang và máy chủ không kéo theo three", () => {
  const assets = join(appRoot, "build/client/assets");
  const has3d = (file) => readFileSync(file, "utf8").includes("WebGLRenderer");
  const scripts = readdirSync(assets).filter((file) => file.endsWith(".js"));
  assert.deepEqual(scripts.filter((file) => has3d(join(assets, file))).map((file) => file.split("-")[0]), ["tour"]);
  const server = readdirSync(join(appRoot, "build/server"), { recursive: true }).filter((file) => file.endsWith(".js"));
  assert.deepEqual(server.filter((file) => has3d(join(appRoot, "build/server", file))), []);
  assert.ok(existsSync(join(appRoot, "public/minh-hoa/tham-quan-3d.webp")), "ảnh tĩnh");
});
