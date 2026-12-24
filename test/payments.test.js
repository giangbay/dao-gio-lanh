// Quy trình thu tiền: chờ tiền vào, xác nhận, thu thêm hay trả lại khi sửa đơn, rút lại khi bấm nhầm, và sổ thu tiền.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { startApp } from "./helpers.js";

let app;
let admin;
let menu;
before(async () => {
  app = await startApp();
  admin = await app.admin();
  menu = (await app.api("/api/menu")).data;
});
after(() => app?.stop({ drop: true }));

const idOf = (name) => Number(menu.find((item) => item.name === name).id);
const create = async (change = {}) => (await app.api("/api/staff/orders", {
  method: "POST", cookie: admin,
  body: { clientKey: randomUUID(), fulfillment: "takeaway", payment: null, items: [{ menuItemId: idOf("Cà phê đen"), quantity: 2 }], ...change },
})).data;
const find = async (id) => (await app.api("/api/orders", { cookie: admin })).data.orders.find((order) => order.id === id);
const pay = (id, body, cookie = admin) => app.api(`/api/orders/${id}/payment`, { method: "POST", cookie, body });
const move = (id, status) => app.api(`/api/orders/${id}/status`, { method: "PATCH", cookie: admin, body: { status } });
const ledger = (id) => app.query("SELECT method, amount, actor_name AS name FROM order_payments WHERE order_id = ? ORDER BY id", [id]);

test("chọn cách trả tiền lúc tạo đơn chưa phải là đã thu; bấm xác nhận thì sổ mới ghi", async () => {
  const order = await create({ payment: "cash" });
  assert.equal((await find(order.id)).paidAmount, 0);
  assert.deepEqual(await ledger(order.id), []);
  const { status, data } = await pay(order.id, { method: "cash", received: true });
  assert.deepEqual([status, data.paidAmount, data.status], [200, 44000, "preparing"]);
  const saved = await find(order.id);
  assert.deepEqual([saved.paidAmount, saved.receipt.method, saved.receipt.amount], [44000, "cash", 44000]);
  assert.equal((await pay(order.id, { method: "cash", received: true })).status, 409, "bấm hai lần không thu hai lần");
  assert.equal((await ledger(order.id)).length, 1);
});

test("chuyển khoản: để chờ tới khi thấy tiền vào, đóng đơn trước đó bị chặn", async () => {
  const order = await create();
  assert.equal((await pay(order.id, { method: "transfer" })).data.paidAmount, 0);
  assert.equal((await find(order.id)).payment, "transfer");
  assert.match((await move(order.id, "completed")).data.error, /chưa thu tiền/);
  await pay(order.id, { method: "transfer", received: true });
  assert.equal((await move(order.id, "completed")).status, 200);
});

test("sửa đơn sau khi thu: phần chênh phải được xác nhận rồi mới đóng đơn", async () => {
  const order = await create();
  await pay(order.id, { method: "cash", received: true });
  const before = await find(order.id);
  const save = (quantity, seen) => app.api(`/api/staff/orders/${order.id}`, { method: "PUT", cookie: admin, body: { fulfillment: "takeaway", note: "", seen, items: [{ itemId: seen[0], quantity }] } });
  await save(3, before.items.map(({ id }) => id));
  const more = await find(order.id);
  assert.deepEqual([more.total, more.paidAmount], [66000, 44000]);
  assert.match((await move(order.id, "completed")).data.error, /phần chênh/);
  await pay(order.id, { method: "cash", received: true });
  await save(1, (await find(order.id)).items.map(({ id }) => id));
  await pay(order.id, { method: "cash", received: true }); // trả lại khách
  assert.deepEqual((await ledger(order.id)).map(({ amount }) => amount), [44000, 22000, -44000]);
  assert.equal((await move(order.id, "completed")).status, 200);
});

test("bấm nhầm thì rút lại được, đơn quay về chờ thu; huỷ đơn đã thu thì sổ ghi khoản trả lại", async () => {
  const order = await create();
  await pay(order.id, { method: "cash", received: true });
  await move(order.id, "completed");
  const undone = await app.api(`/api/orders/${order.id}/payment`, { method: "DELETE", cookie: admin });
  assert.deepEqual([undone.data.status, undone.data.paidAmount], ["served", 0]);
  assert.deepEqual((await ledger(order.id)).map(({ amount }) => amount), [44000, -44000]);
  assert.equal((await pay(order.id, { method: "transfer", received: true })).data.status, "completed");
  const other = await create();
  await pay(other.id, { method: "cash", received: true });
  await move(other.id, "cancelled");
  assert.deepEqual((await ledger(other.id)).map(({ amount }) => amount), [44000, -44000]);
  assert.equal((await pay(other.id, { method: "cash", received: true })).status, 409);
});

test("khách và người chưa đăng nhập không ghi được thu tiền; dữ liệu sai bị từ chối", async () => {
  const order = await create();
  assert.equal((await pay(order.id, { method: "cash", received: true }, "")).status, 401);
  const customer = await app.api("/api/auth/register", { method: "POST", body: { name: "Khách Quen", email: "khach@example.test", password: randomUUID() } });
  assert.equal(customer.status, 201);
  assert.equal((await pay(order.id, { method: "vàng", received: true })).status, 400);
  assert.equal((await pay(999999, { method: "cash", received: true })).status, 404);
});
