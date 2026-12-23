import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { startApp } from "./helpers.js";

// Sửa đơn đã tạo (PUT /api/staff/orders/:id).
let app;
let menu;
let cookie;
before(async () => {
  app = await startApp();
  cookie = await app.admin();
  menu = (await app.api("/api/menu")).data;
});
after(() => app.stop());

const id = (name) => menu.find((item) => item.name === name).id;
const find = async (orderId) => (await app.api("/api/orders", { cookie })).data.orders.find((order) => order.id === orderId);
const setStatus = (orderId, status) => app.api(`/api/orders/${orderId}/status`, { method: "PATCH", cookie, body: { status } });
const save = (orderId, body, as = cookie) => app.api(`/api/staff/orders/${orderId}`, { method: "PUT", cookie: as, body });
async function create(changes = {}) {
  const { data } = await app.api("/api/staff/orders", {
    method: "POST", cookie,
    body: { clientKey: randomUUID(), fulfillment: "dine_in", tableNumber: "4", payment: "cash", toppings: 1, items: [{ menuItemId: id("Cà phê muối"), quantity: 2 }, { menuItemId: id("Trà gừng"), quantity: 1 }], ...changes },
  });
  return find(data.id);
}
/** Thân yêu cầu giữ nguyên đơn; mỗi bài chỉ đổi phần cần thử. */
const keep = (order, changes = {}) => ({
  seen: order.items.map((item) => item.id), toppings: 0, note: order.note, fulfillment: order.fulfillment, tableNumber: order.tableNumber ?? "",
  items: order.items.map((item) => ({ itemId: item.id, quantity: item.quantity })), ...changes,
});
const names = (order) => order.items.map((item) => `${item.quantity} ${item.name}`);

test("thêm món, bớt món, đổi bàn: tính lại tiền và ghi rõ ai sửa gì", async () => {
  const order = await create();
  assert.equal(order.total, 100000);
  const [coffee, tea, topping] = order.items;
  assert.equal(coffee.menuItemId, id("Cà phê muối"));
  const { status, data } = await save(order.id, keep(order, {
    items: [{ itemId: coffee.id, quantity: 1 }, { itemId: topping.id, quantity: 1 }, { menuItemId: id("Bạc xỉu"), quantity: 2 }], tableNumber: "7", note: "ít đá",
  }));
  assert.equal(status, 200, JSON.stringify(data));
  assert.deepEqual([data.previousTotal, data.total, data.payment], [100000, 100000, "cash"]);
  const edited = await find(order.id);
  assert.deepEqual(names(edited), ["1 Cà phê muối", "1 Topping", "2 Bạc xỉu"]);
  assert.deepEqual([edited.tableNumber, edited.note, edited.status], ["7", "ít đá", "preparing"]);
  assert.equal(edited.change.by, "Quản trị viên");
  assert.equal(edited.change.summary, "thêm 2 Bạc xỉu, bớt 1 Cà phê muối, bớt 1 Trà gừng");
  assert.equal(tea.quantity, 1);
});

test("món đã gọi giữ giá lúc gọi, món thêm sau theo giá mới", async () => {
  const order = await create({ toppings: 0, items: [{ menuItemId: id("Coldbrew"), quantity: 1 }] });
  await app.query("UPDATE menu_items SET price = 99000 WHERE name IN ('Coldbrew', 'Trà chanh')");
  const { data } = await save(order.id, keep(order, { items: [{ itemId: order.items[0].id, quantity: 2 }, { menuItemId: id("Trà chanh"), quantity: 1 }] }));
  assert.equal(data.total, 25000 * 2 + 99000);
});

test("món đã hết vẫn giữ được trong đơn, nhưng không gọi thêm được", async () => {
  const order = await create({ toppings: 0, items: [{ menuItemId: id("Trà Thái đỏ"), quantity: 1 }] });
  await app.query("UPDATE menu_items SET status = 'soldout' WHERE name = 'Trà Thái đỏ'");
  assert.equal((await save(order.id, keep(order, { note: "mang ra sau" }))).status, 200);
  const latest = await find(order.id);
  const more = await save(order.id, keep(latest, { items: [{ itemId: latest.items[0].id, quantity: 2 }] }));
  assert.equal(more.status, 409);
  assert.match(more.data.error, /Trà Thái đỏ/);
});

test("đơn đã xong mà thêm món thì quay lại Đang làm; bớt món thì vẫn chờ giao", async () => {
  const order = await create({ toppings: 0 });
  await setStatus(order.id, "ready");
  await save(order.id, keep(order, { items: [{ itemId: order.items[0].id, quantity: 1 }] }));
  const fewer = await find(order.id);
  assert.equal(fewer.status, "ready");
  await save(order.id, keep(fewer, { items: [{ itemId: fewer.items[0].id, quantity: 3 }] }));
  assert.equal((await find(order.id)).status, "preparing");
});

test("hai người cùng sửa một đơn: người lưu sau được báo, không ghi đè", async () => {
  const order = await create();
  assert.equal((await save(order.id, keep(order, { note: "người thứ nhất" }))).status, 200);
  const second = await save(order.id, keep(order, { note: "người thứ hai" }));
  assert.equal(second.status, 409);
  assert.match(second.data.error, /người khác/);
  assert.equal((await find(order.id)).note, "người thứ nhất");
});

test("không sửa được đơn đã giao hay đã huỷ, không để đơn trống, khách không sửa được", async () => {
  const order = await create();
  assert.equal((await save(order.id, keep(order, { items: [] }))).status, 400);
  assert.equal((await save(order.id, keep(order, { items: [{ itemId: order.items[2].id, quantity: 1 }] }))).status, 400); // chỉ còn topping
  assert.equal((await save(order.id, keep(order, { items: [{ itemId: 999999, quantity: 1 }] }))).status, 400);
  assert.equal((await app.api(`/api/staff/orders/${order.id}`, { method: "PUT", body: keep(order) })).status, 401);
  await setStatus(order.id, "completed");
  assert.equal((await save(order.id, keep(await find(order.id)))).status, 409);
  assert.equal((await save(999999, keep(order))).status, 404);
});
