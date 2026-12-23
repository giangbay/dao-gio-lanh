// Mô hình 3D của quán: đủ bốn tầng, đúng biển hiệu, và khách không xem 3D thì không phải tải.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { TOUR_VIEWS, viewRadius } from "../src/tour/floors.js";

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
    const { floors, doors } = buildShop(scene);
    assert.equal(floors.length, 4);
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
