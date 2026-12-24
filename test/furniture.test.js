// Sắp xếp đồ trong mô hình 3D: đồ không ra khỏi nhà, không đè cầu thang, khoá thì đứng yên, bố trí được nhớ lại.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Group } from "three";
import { clampSpot, createFurniture, STORAGE_KEY } from "../src/tour/furniture.js";
import { FH, frontAt, HW, ZB } from "../src/tour/plan.js";

function memory(start = {}) {
  const data = new Map(Object.entries(start));
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), data };
}
function room(storage = memory()) {
  const floors = [0, 1, 2, 3].map((index) => {
    const floor = new Group();
    floor.position.y = index * FH;
    return floor;
  });
  const put = (name, floor, x, z, hung = false) => {
    const item = new Group();
    item.position.set(x, 0, z);
    item.userData.item = { name, floor, hung };
    floors[floor].add(item);
    return item;
  };
  const items = [put("Bàn", 0, 0, 1), put("Kệ ly", 0, HW - 0.2, -0.7, true), put("Cây", 1, 1, 1)];
  const said = [];
  return { floors, items, said, storage, furniture: createFurniture({ floors, items, storage, say: (text) => said.push(text) }) };
}

test("đồ vật luôn nằm trong nhà, kể cả chỗ mặt tiền xiên", () => {
  for (const [x, z] of [[-99, -99], [99, 99], [-99, 99], [99, -99]]) {
    for (const floor of [0, 1, 2, 3]) {
      const spot = clampSpot({ floor, x, z });
      assert.ok(Math.abs(spot.x) <= HW - 0.3 + 1e-9, `x ${spot.x}`);
      assert.ok(spot.z >= ZB + 0.35 - 1e-9 && spot.z <= frontAt(spot.x) - 0.3 + 1e-9, `z ${spot.z}`);
    }
  }
});

test("không đặt đồ lên cầu thang hay ô trống sàn; chỗ trống thì giữ nguyên", () => {
  const onStairs = clampSpot({ floor: 0, x: -1, z: -3.2 });
  assert.ok(!(onStairs.x < 0.9 && onStairs.z < -2.2), JSON.stringify(onStairs));
  assert.deepEqual(clampSpot({ floor: 0, x: 0.2, z: 1.5 }), { x: 0.2, z: 1.5 });
});

test("đồ treo tường bám vào tường gần nhất và quay mặt vào phòng", () => {
  assert.deepEqual(clampSpot({ floor: 1, x: 1.4, z: 1, hung: true }), { x: HW - 0.2, z: 1, turn: -Math.PI / 2 });
  assert.deepEqual(clampSpot({ floor: 1, x: -1.4, z: 1, hung: true }), { x: -HW + 0.2, z: 1, turn: Math.PI / 2 });
});

test("khoá thì không dời, xoay, đổi tầng hay xoá được", () => {
  const { furniture, items: [table], said } = room();
  furniture.select(table);
  furniture.toggleLock();
  furniture.moveTo(table, 1, 2);
  furniture.rotate();
  furniture.changeFloor(1);
  furniture.remove();
  assert.deepEqual([table.position.x, table.position.z, table.rotation.y], [0, 1, 0]);
  assert.equal(furniture.state().selected.floor, 0);
  assert.equal(furniture.state().removed, 0);
  assert.equal(said[0], "Bàn: đã khoá");
});

test("đổi tầng: lên tới tầng 2, xuống tới tầng 1 rồi dừng; tầng 3, tầng 4 đang để mờ nên không đưa đồ lên", () => {
  const { furniture, floors, items: [table], said } = room();
  furniture.select(table);
  for (let i = 0; i < 6; i++) furniture.changeFloor(1);
  assert.equal(table.parent, floors[1]);
  assert.equal(said.at(-1), "Bàn: đã chuyển lên tầng 2");
  for (let i = 0; i < 6; i++) furniture.changeFloor(-1);
  assert.equal(table.parent, floors[0]);
});

test("xoá rồi khôi phục được; đặt lại chỉ đụng tới đồ chưa khoá", () => {
  const { furniture, floors, items: [table, , plant] } = room();
  furniture.select(plant);
  furniture.remove();
  assert.equal(plant.parent, null);
  assert.equal(furniture.state().selected, null);
  assert.equal(furniture.state().removed, 1);
  furniture.restore();
  assert.equal(plant.parent, floors[1]);
  furniture.moveTo(table, 1, 2);
  furniture.moveTo(plant, -1, 2);
  furniture.select(table);
  furniture.toggleLock();
  furniture.reset();
  assert.deepEqual([table.position.x, plant.position.x], [1, 1]);
});

test("bố trí được nhớ cho lần mở sau; dữ liệu hỏng hay bị chặn thì dùng bố trí gốc", () => {
  const first = room();
  first.furniture.moveTo(first.items[0], 1, 2);
  first.furniture.save();
  first.furniture.select(first.items[2]);
  first.furniture.remove();
  const again = room(first.storage);
  assert.deepEqual([again.items[0].position.x, again.items[0].position.z], [1, 2]);
  assert.equal(again.furniture.state().removed, 1);

  for (const bad of ["{", "null", "[1,2,3]", '[{"floor":9,"x":"a"}]', JSON.stringify([{ floor: 9, x: null, z: 1, turn: 0 }, {}, {}])]) {
    const { items } = room(memory({ [STORAGE_KEY]: bad }));
    assert.deepEqual(items.map((item) => [item.position.x, item.position.z]), [[0, 1], [HW - 0.2, -0.7], [1, 1]], bad);
  }
  const blocked = { getItem() { throw new Error("bị chặn"); }, setItem() { throw new Error("bị chặn"); } };
  room(blocked).furniture.save();
});
