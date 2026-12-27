// Khung "Quán lúc này" ở trang tổng quan chỉ vẽ người có thật.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { GUEST_LOOKS, placeGuests, placeStaff, STAFF_LOOKS, staffLook, stepOf, STEPS, VIEW } from "../src/pages/admin/dashboard/places.js";
import { appRoot } from "./helpers.js";

const order = (id, more) => ({ id, status: "preparing", channel: "counter", fulfillment: "dine_in", tableNumber: null, ...more });
const spots = (people) => people.map(({ x, y }) => `${x},${y}`);

test("đơn đã xong, đã huỷ thì không còn khách trong tranh; không có đơn thì quán trống", () => {
  assert.deepEqual(placeGuests([]), []);
  assert.deepEqual(placeGuests([order(1, { status: "completed" }), order(2, { status: "cancelled" })]), []);
});

test("đơn đặt trên web chưa có bàn: khách chưa ở quán nên không vẽ thành người", () => {
  const web = { channel: "web", status: "pending" };
  assert.deepEqual(placeGuests([order(1, web), order(2, { ...web, fulfillment: "takeaway" })]), []);
  assert.equal(placeGuests([order(3, { ...web, tableNumber: "4" })]).length, 1);
});

test("mỗi khách một chỗ, ngồi đúng tầng theo tên bàn, đông quá thì không chồng lên nhau", () => {
  const floor2 = placeGuests([order(1, { tableNumber: "T2-05" }), order(2, { tableNumber: "Ban công 1" })]);
  assert.ok(floor2.every(({ y }) => y < -200));
  assert.ok(floor2[1].x < 0);
  assert.ok(placeGuests([order(3, { tableNumber: "2" })])[0].y > -200, "bàn số 2 không phải tầng 2");
  const crowd = placeGuests(Array.from({ length: 40 }, (_, index) => order(index + 1, { fulfillment: index % 3 ? "dine_in" : "takeaway" })));
  assert.equal(new Set(spots(crowd)).size, crowd.length);
  for (const { x, y } of crowd) assert.ok(x > VIEW.x && x < VIEW.x + VIEW.width && y > VIEW.y && y < VIEW.y + VIEW.height);
});

test("chỉ nhân viên đã bấm vào ca mới đứng quầy, có đơn đang làm thì đang pha", () => {
  const shifts = [{ id: 1, name: "Lan", working: true }, { id: 2, name: "Đức", working: false }];
  assert.deepEqual(placeStaff(shifts, []).map(({ name, image }) => [name, image.includes("stand")]), [["Lan", true]]);
  assert.match(placeStaff(shifts, [order(1)])[0].image, /brew/);
  assert.equal(staffLook("Lan"), staffLook("Lan"));
});

test("trạng thái đơn nào đang mở cũng thuộc một bước, và ảnh nào cũng có sẵn", () => {
  for (const status of ["awaiting_payment", "pending", "preparing", "ready", "served"]) assert.ok(STEPS.some(({ key }) => key === stepOf({ status })), status);
  const names = [
    ...["quan-ngay", "quan-toi", "quay"].flatMap((name) => [`${name}-800`, `${name}-1880`]), "chu-quan-mat",
    ...Array.from({ length: GUEST_LOOKS }, (_, index) => ["stand", "sit", "sip", "phone"].map((pose) => `khach-${index + 1}-${pose}`)).flat(),
    ...Array.from({ length: STAFF_LOOKS }, (_, index) => ["stand", "brew", "mat"].map((pose) => `nhan-vien-${index + 1}-${pose}`)).flat(),
  ];
  for (const name of names) assert.ok(existsSync(join(appRoot, "public/quan-ly", `${name}.webp`)), name);
});
