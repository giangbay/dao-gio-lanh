import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { io } from "socket.io-client";
import { asRevision } from "../src/utils/ticket.js";
import { startApp } from "./helpers.js";

// Đơn nhân viên hoặc quản trị viên tạo tại quầy (POST /api/staff/orders).
let app;
let menu;
let admin;
let staff;
let customer;
before(async () => {
  app = await startApp({ env: { TEST_MAIL_OUTBOX: "outbox.jsonl", ORDER_NOTIFY_TO: "quan@example.test" } });
  menu = (await app.api("/api/menu")).data;
  admin = await app.admin();
  const password = "mat-khau-nhan-vien-448";
  await app.api("/api/admin/staff", { method: "POST", cookie: admin, body: { name: "Lan", email: "lan@example.test", password } });
  staff = await app.login("lan@example.test", password);
  await app.api("/api/auth/register", { method: "POST", body: { name: "Khách Quen", email: "khach@example.test", password } });
  customer = await app.login("khach@example.test", password);
});
after(() => app.stop());

const id = (name) => menu.find((item) => item.name === name).id;
const ticket = (changes = {}) => ({
  clientKey: randomUUID(), fulfillment: "takeaway", payment: "cash",
  items: [{ menuItemId: id("Cà phê muối"), quantity: 2 }], ...changes,
});
const create = (body, cookie = staff) => app.api("/api/staff/orders", { method: "POST", cookie, body });
const listed = async (orderId) => (await app.api("/api/orders", { cookie: admin })).data.orders.find((order) => order.id === orderId);

test("nhân viên tạo đơn tại quầy: vào thẳng cột Đang làm, giá lấy từ menu, ghi ai tạo và cách trả tiền", async () => {
  const { status, data } = await create(ticket({ total: 1, toppings: 2, note: " ít đường ", items: [{ menuItemId: id("Cà phê muối"), quantity: 2, price: 1 }, { menuItemId: id("Hướng dương"), quantity: 1 }] }));
  assert.equal(status, 201, JSON.stringify(data));
  assert.deepEqual([data.status, data.total, data.payment], ["preparing", 100000, "cash"]);
  const order = await listed(data.id);
  assert.deepEqual(
    [order.channel, order.createdBy, order.payment, order.customerName, order.customerPhone, order.tableNumber, order.note, order.mailStatus],
    ["counter", "Lan", "cash", "Khách lẻ", "", null, "ít đường", "off"],
  );
  assert.deepEqual(order.items.map((item) => [item.name, item.quantity, item.unitPrice]), [["Cà phê muối", 2, 35000], ["Hướng dương", 1, 20000], ["Topping", 2, 5000]]);
});

test("quản trị viên cũng tạo được; ghi được bàn, tên, số điện thoại; chưa thu tiền thì để trống", async () => {
  const { status, data } = await create(ticket({ fulfillment: "dine_in", tableNumber: " 4 ", customerName: " Chị Thu ", customerPhone: "0912 345 678", payment: null }), admin);
  assert.equal(status, 201, JSON.stringify(data));
  const order = await listed(data.id);
  assert.deepEqual([order.fulfillment, order.tableNumber, order.customerName, order.customerPhone, order.payment], ["dine_in", "4", "Chị Thu", "0912 345 678", null]);
  // Khách ngồi tại quán nhưng quán không đánh số bàn.
  const noTable = (await create(ticket({ fulfillment: "dine_in" }))).data;
  assert.equal((await listed(noTable.id)).tableNumber, null);
});

test("khách và người chưa đăng nhập không tạo được đơn tại quầy", async () => {
  assert.equal((await app.api("/api/staff/orders", { method: "POST", body: ticket() })).status, 401);
  assert.equal((await create(ticket(), customer)).status, 403);
});

test("bấm hai lần hoặc gửi lại sau khi rớt mạng chỉ có một đơn", async () => {
  const body = ticket();
  const [first, second] = await Promise.all([create(body), create(body)]);
  const third = await create(body);
  assert.equal(new Set([first.data.id, second.data.id, third.data.id]).size, 1);
  assert.equal(third.data.total, 70000);
  assert.equal((await create(ticket({ clientKey: undefined }))).status, 400);
});

test("rớt mạng, thêm món rồi bấm lại: báo đơn nào đã lưu, và ghi phần thêm vào đúng đơn đó", async () => {
  const [salt, seeds] = [id("Cà phê muối"), id("Hướng dương")];
  const body = ticket({ items: [{ menuItemId: salt, quantity: 1 }], toppings: 1 });
  const first = (await create(body)).data;
  const changed = { ...body, items: [...body.items, { menuItemId: seeds, quantity: 1 }], toppings: 2 };
  const refused = await create(changed);
  assert.equal(refused.status, 409, JSON.stringify(refused.data));
  assert.match(refused.data.error, new RegExp(`#${first.id}`));
  assert.equal(refused.data.sentOrder.id, first.id);

  // Máy quầy làm tiếp như dưới đây (useCounterOrder): sửa đơn đã lưu cho khớp tờ đơn.
  const lines = changed.items.map(({ menuItemId, quantity }) => ({ id: menuItemId, quantity }));
  const revision = asRevision(await listed(first.id), { lines, toppings: 2 });
  const saved = await app.api(`/api/staff/orders/${first.id}`, { method: "PUT", cookie: staff, body: { fulfillment: "takeaway", ...revision } });
  assert.deepEqual([saved.status, saved.data.total], [200, 65000], JSON.stringify(saved.data));
  assert.deepEqual(Object.fromEntries((await listed(first.id)).items.map(({ name, quantity }) => [name, quantity])), { "Cà phê muối": 1, "Hướng dương": 1, Topping: 2 });

  const again = await create({ ...changed, payment: "transfer" });
  assert.deepEqual([again.status, again.data.id, again.data.total], [200, first.id, 65000], "gửi lại y nguyên thì trả về đơn đó");
  const [{ count }] = await app.query("SELECT COUNT(*) AS count FROM orders WHERE client_key = ?", [body.clientKey]);
  assert.equal(Number(count), 1);
});

test("quầy vẫn bán khi web ngừng nhận đơn; khách trên web thì không đặt được", async () => {
  const set = (enabled) => app.api("/api/admin/ordering", { method: "PUT", cookie: admin, body: { enabled } });
  await set(false);
  try {
    assert.equal((await create(ticket())).status, 201);
    const web = await app.api("/api/orders", { method: "POST", body: { ...ticket(), customerName: "Khách", customerPhone: "0912345678" } });
    assert.equal(web.status, 409);
  } finally {
    await set(true);
  }
});

test("món hết và dữ liệu sai bị từ chối, nói rõ lý do", async () => {
  await app.query("UPDATE menu_items SET status = 'soldout' WHERE name = 'Trà gừng'");
  const soldout = await create(ticket({ items: [{ menuItemId: id("Trà gừng"), quantity: 1 }] }));
  assert.equal(soldout.status, 409);
  assert.match(soldout.data.error, /Trà gừng/);
  assert.deepEqual(soldout.data.unavailable, [id("Trà gừng")]);
  for (const change of [
    { items: [] }, { items: [{ menuItemId: id("Cà phê muối"), quantity: 0 }] }, { items: [{ menuItemId: id("Cà phê muối"), quantity: 100 }] },
    { payment: "bitcoin" }, { fulfillment: "ship" }, { toppings: -1 }, { toppings: 1.5 }, { note: "x".repeat(301) },
    { tableNumber: "x".repeat(21), fulfillment: "dine_in" }, { customerPhone: "abc" }, { customerName: "x".repeat(121) },
  ]) assert.equal((await create(ticket(change))).status, 400, JSON.stringify(change));
  assert.equal((await create(ticket({ items: [{ menuItemId: id("Cà phê muối"), quantity: 99 }] }))).status, 201);
});

test("các máy khác thấy đơn ngay nhưng không reo chuông đơn mới, không gửi email", { timeout: 8000 }, async () => {
  const socket = io(app.url, { transports: ["websocket"], extraHeaders: { Cookie: admin } });
  await new Promise((done, fail) => { socket.once("connect", done); socket.once("connect_error", fail); });
  const seen = new Promise((done) => socket.once("orders:changed", done));
  try {
    const { data } = await create(ticket());
    assert.deepEqual(await seen, { id: data.id, reason: "counter" });
  } finally {
    socket.close();
  }
  assert.equal(existsSync(join(app.dataDir, "outbox.jsonl")), false);
});

test("đơn tại quầy giao xong được tính vào doanh thu, tách riêng quầy và web; topping không lên bảng món bán nhiều", async () => {
  await app.query("DELETE FROM orders");
  const patch = (orderId, status) => app.api(`/api/orders/${orderId}/status`, { method: "PATCH", cookie: staff, body: { status } });
  const counter = (await create(ticket({ toppings: 1 }))).data.id;
  const cancelled = (await create(ticket())).data.id;
  const web = (await app.api("/api/orders", { method: "POST", body: { ...ticket(), customerName: "Khách", customerPhone: "0912345678" } })).data.id;
  const pay = (orderId) => app.api(`/api/orders/${orderId}/payment`, { method: "POST", cookie: staff, body: { method: "cash", received: true } });
  assert.equal((await patch(counter, "completed")).status, 409, "chưa xác nhận tiền thì chưa đóng đơn");
  await pay(counter);
  assert.equal((await patch(counter, "completed")).status, 200);
  assert.equal((await patch(cancelled, "cancelled")).status, 200);
  await patch(web, "preparing");
  await pay(web);
  await patch(web, "completed");
  await app.query("UPDATE orders SET created_at = '2026-12-22 03:00:00'");
  const { data } = await app.api("/api/admin/dashboard?range=7d", { cookie: admin });
  assert.equal(data.current.revenue, 145000);
  assert.deepEqual(data.channels, { counter: 1, web: 1 });
  assert.deepEqual(data.topItems.map(({ name }) => name), ["Cà phê muối"]);
  assert.equal((await listed(web)).channel, "web");
});

test("cơ sở dữ liệu của bản trước được thêm cột mới, đơn cũ giữ nguyên và tính là đơn web", async () => {
  const old = await startApp({ keep: true });
  await old.query("INSERT INTO orders (customer_name, customer_phone, fulfillment, status, total) VALUES ('Khách cũ', '0912345678', 'takeaway', 'completed', 35000)");
  await old.query("ALTER TABLE orders DROP FOREIGN KEY orders_creator_fk");
  await old.query("ALTER TABLE orders DROP COLUMN channel, DROP COLUMN payment, DROP COLUMN created_by");
  await old.stop();
  const upgraded = await startApp({ database: old.database, dataDir: old.dataDir });
  try {
    const { data } = await upgraded.api("/api/orders", { cookie: await upgraded.admin() });
    assert.deepEqual(data.orders.map((order) => [order.customerName, order.channel, order.payment, order.createdBy]), [["Khách cũ", "web", null, null]]);
  } finally {
    await upgraded.stop({ drop: true });
  }
});
