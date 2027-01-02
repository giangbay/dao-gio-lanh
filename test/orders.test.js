import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { io } from "socket.io-client";
import { startApp } from "./helpers.js";

let app;
let menu;
before(async () => {
  app = await startApp({ keep: true, env: { TEST_MAIL_OUTBOX: "outbox.jsonl", ORDER_NOTIFY_TO: "quan@example.test" } });
  menu = (await app.api("/api/menu")).data;
});
after(() => app.stop({ drop: true }));

const find = (name) => menu.find((item) => item.name === name);
const order = (changes = {}) => ({
  customerName: "Khách Thử", customerPhone: "0912 345 678", fulfillment: "takeaway", clientKey: randomUUID(),
  items: [{ menuItemId: find("Cà phê muối").id, quantity: 2 }], ...changes,
});
const place = (body, options = {}) => (options.app ?? app).api("/api/orders", { method: "POST", body, ...options });
const outbox = () => {
  const file = join(app.dataDir, "outbox.jsonl");
  return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)) : [];
};
async function waitFor(check, message, limit = 4000) {
  const deadline = Date.now() + limit;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > deadline) assert.fail(message);
    await new Promise((done) => setTimeout(done, 40));
  }
}

test("đặt món: máy chủ tính tiền theo giá trong menu, đơn vào trạng thái mới", async () => {
  const result = await place(order({ total: 1, note: "  ít đá  ", items: [{ menuItemId: find("Cà phê muối").id, quantity: 2, price: 1 }, { menuItemId: find("Hướng dương").id, quantity: 1 }] }));
  assert.equal(result.status, 201, JSON.stringify(result.data));
  assert.equal(result.data.total, 90000);
  assert.equal(result.data.status, "pending");
  const { data } = await app.api("/api/orders", { cookie: await app.admin() });
  assert.equal(data.orders[0].id, result.data.id);
  assert.equal(data.orders[0].note, "ít đá");
  assert.deepEqual(data.orders[0].items.map((item) => [item.name, item.quantity, item.unitPrice]), [["Cà phê muối", 2, 35000], ["Hướng dương", 1, 20000]]);
});

test("gui lai cung khoa: bấm hai lần hoặc gửi lại sau khi rớt mạng chỉ có một đơn", async () => {
  const body = order();
  const [first, second] = await Promise.all([place(body), place(body)]);
  const third = await place(body);
  assert.deepEqual(new Set([first.data.id, second.data.id, third.data.id]).size, 1);
  const [{ count }] = await app.query("SELECT COUNT(*) AS count FROM orders WHERE client_key = ?", [body.clientKey]);
  assert.equal(Number(count), 1);
  assert.equal((await place(order({ clientKey: "khoa-sai" }))).status, 400);
});

test("gửi lại cùng khoá mà đã đổi món: báo đơn nào đã nhận, không lặng lẽ bỏ phần khách vừa thêm", async () => {
  const [brown, salt] = [find("Cà phê nâu").id, find("Cà phê muối").id];
  const body = order({ items: [{ menuItemId: brown, quantity: 1 }], toppings: 1, note: "ít đá" });
  const first = (await place(body)).data;
  const changed = { ...body, items: [...body.items, { menuItemId: salt, quantity: 1 }] };
  const result = await place(changed);
  assert.equal(result.status, 409, JSON.stringify(result.data));
  assert.match(result.data.error, new RegExp(`#${first.id}`));
  assert.deepEqual(result.data.sentOrder, {
    id: first.id, status: "pending", total: 30000, fulfillment: "takeaway", table: "",
    items: [{ menuItemId: brown, quantity: 1 }], toppings: 1,
  });
  for (const change of [{ toppings: 2 }, { note: "không đường" }, { fulfillment: "dine_in", tableNumber: "4" }, { items: [{ menuItemId: brown, quantity: 2 }] }]) {
    assert.equal((await place({ ...body, ...change })).status, 409, JSON.stringify(change));
  }
  assert.equal((await place({ ...body, note: "  ít đá " })).data.id, first.id, "gửi lại y nguyên thì vẫn trả về đơn cũ");
  const [{ count }] = await app.query("SELECT COUNT(*) AS count FROM orders WHERE client_key = ?", [body.clientKey]);
  assert.equal(Number(count), 1);
});

test("khách theo dõi đơn bằng khoá của mình, người khác không đoán được", async () => {
  const clientKey = randomUUID();
  const { data } = await app.api("/api/orders", { method: "POST", body: order({ clientKey }) });
  const tracked = await app.api(`/api/orders/track/${clientKey}`);
  assert.deepEqual(tracked.data, { id: data.id, status: "pending", total: data.total });
  assert.equal((await app.api(`/api/orders/track/${data.id}`)).status, 404);
  assert.equal((await app.api(`/api/orders/track/${randomUUID()}`)).status, 404);
});

test("mon het: từ chối và nói rõ tên món", async () => {
  await app.query("UPDATE menu_items SET status = 'soldout' WHERE name = 'Trà gừng'");
  await app.query("UPDATE menu_items SET status = 'hidden' WHERE name = 'Trà dâu'");
  const soldout = await place(order({ items: [{ menuItemId: find("Trà gừng").id, quantity: 1 }, { menuItemId: find("Cà phê muối").id, quantity: 1 }] }));
  assert.equal(soldout.status, 409);
  assert.match(soldout.data.error, /Trà gừng/);
  assert.deepEqual(soldout.data.unavailable, [find("Trà gừng").id]);
  assert.equal((await place(order({ items: [{ menuItemId: find("Trà dâu").id, quantity: 1 }] }))).status, 409);
});

test("dữ liệu sai bị từ chối", async () => {
  for (const change of [
    { customerName: "" }, { customerPhone: "abc" }, { fulfillment: "ship" }, { fulfillment: "dine_in", tableNumber: "" },
    { items: [] }, { items: [{ menuItemId: find("Cà phê muối").id, quantity: 0 }] }, { note: "x".repeat(301) },
  ]) assert.equal((await place(order(change))).status, 400, JSON.stringify(change));
});

test("số điện thoại phải gọi lại được: nhận số Việt Nam và số nước ngoài có dấu +, từ chối số thiếu hay số bừa", async () => {
  for (const customerPhone of ["1234567", "0000000", "1111111111", "0123456789", "091234567", "09123456789", "12345678901234567890", "912345678", ".......", "+1", "+"]) {
    const { status, data } = await place(order({ customerPhone }));
    assert.equal(status, 400, customerPhone);
    assert.match(data.error, /[Ss]ố điện thoại/, customerPhone);
  }
  for (const customerPhone of ["0912345678", "0348 211 711", "09.1234.5678", "+84 912 345 678", "84912345678", "+84 (0)912 345 678", "(024) 3852 1234", "+1 415 555 0132", "+82 10-1234-5678"]) {
    assert.equal((await place(order({ customerPhone }))).status, 201, customerPhone);
  }
});

test("khách không xem được đơn; nhân viên đổi trạng thái và huỷ đơn; đơn huỷ không tính doanh thu", async () => {
  assert.equal((await app.api("/api/orders")).status, 401);
  const cookie = await app.admin();
  const patch = (id, status, headers = cookie) => app.api(`/api/orders/${id}/status`, { method: "PATCH", cookie: headers, body: { status } });
  const done = (await place(order())).data.id;
  assert.equal((await patch(done, "completed")).status, 409);
  assert.equal((await patch(done, "preparing")).status, 200);
  assert.equal((await patch(done, "completed")).status, 409, "chưa thu tiền");
  await app.api(`/api/orders/${done}/payment`, { method: "POST", cookie, body: { method: "cash", received: true } });
  assert.equal((await patch(done, "completed")).status, 200);
  assert.equal((await patch(done, "cancelled")).status, 409);
  const cancelled = (await place(order())).data.id;
  assert.equal((await patch(cancelled, "cancelled")).status, 200);
  assert.equal((await patch(cancelled, "preparing")).status, 409);
  const { data } = await app.api("/api/orders", { cookie });
  assert.equal(data.revenue.completedOrders, 1);
  assert.equal(data.revenue.total, 70000);
  assert.equal((await app.api(`/api/orders/${done}/status`, { method: "PATCH", body: { status: "completed" } })).status, 401);
});

test("món xong thì báo khách ra lấy trước khi giao: đang làm, xong, rồi mới giao và tính doanh thu", async () => {
  const cookie = await app.admin();
  const patch = (id, status) => app.api(`/api/orders/${id}/status`, { method: "PATCH", cookie, body: { status } });
  const revenue = async () => (await app.api("/api/orders", { cookie })).data.revenue.total;
  const clientKey = randomUUID();
  const { id } = (await place(order({ clientKey }))).data;
  const tracked = async () => (await app.api(`/api/orders/track/${clientKey}`)).data.status;
  const before = await revenue();
  assert.equal((await patch(id, "ready")).status, 409);
  await patch(id, "preparing");
  assert.equal(await tracked(), "preparing");
  assert.equal((await patch(id, "ready")).status, 200);
  assert.equal(await tracked(), "ready");
  assert.equal((await app.api("/api/orders", { cookie })).data.orders.find((entry) => entry.id === id).status, "ready");
  assert.equal(await revenue(), before);
  assert.equal((await patch(id, "ready")).status, 409);
  assert.equal((await patch(id, "preparing")).status, 409);
  // Giao món trước rồi khách mới trả tiền: khách thấy đã giao, quán vẫn thấy đơn chờ thu, thu xong mới tính doanh thu.
  assert.equal((await patch(id, "served")).status, 200);
  assert.equal(await tracked(), "completed");
  assert.equal(await revenue(), before);
  const paid = await app.api(`/api/orders/${id}/payment`, { method: "POST", cookie, body: { method: "transfer", received: true } });
  assert.equal(paid.data.status, "completed");
  assert.equal(await revenue(), before + 70000);
  // Đơn đã xong mà khách không tới thì vẫn huỷ được.
  const late = (await place(order())).data.id;
  await patch(late, "preparing");
  await patch(late, "ready");
  assert.equal((await patch(late, "cancelled")).status, 200);
  assert.equal(await revenue(), before + 70000);
});

test("đơn mới báo ngay cho nhân viên, không báo cho khách, không kèm thông tin khách", async () => {
  const connect = (cookie) => new Promise((done, fail) => {
    const socket = io(app.url, { transports: ["websocket"], extraHeaders: cookie ? { Cookie: cookie } : {} });
    socket.once("connect", () => done(socket));
    socket.once("connect_error", fail);
  });
  const staff = await connect(await app.admin());
  const guest = await connect();
  const staffEvents = [];
  const guestEvents = [];
  staff.onAny((name, payload) => staffEvents.push([name, payload]));
  guest.onAny((name, payload) => guestEvents.push([name, payload]));
  const { data } = await place(order());
  try {
    await waitFor(() => staffEvents.length, "nhân viên không nhận được tin báo");
    assert.deepEqual(staffEvents[0], ["orders:changed", { id: data.id, reason: "created" }]);
    assert.equal(guestEvents.length, 0);
  } finally {
    staff.close();
    guest.close();
  }
});

test("email báo đơn có đủ món, tổng tiền, cách nhận", async () => {
  const { data } = await place(order({ customerName: "Chị <b>Hoa</b>", fulfillment: "dine_in", tableNumber: "T2-05", note: "không đường" }));
  const mail = await waitFor(() => outbox().find((entry) => entry.subject.includes(`#${data.id}`)), "không có email");
  assert.equal(mail.to, "quan@example.test");
  assert.match(mail.subject, /70\.000đ/);
  for (const part of ["Cà phê muối × 2", "bàn T2-05", "0912 345 678", "không đường", "Chị <b>Hoa</b>"]) assert.ok(mail.text.includes(part), part);
  assert.doesNotMatch(mail.html, /<b>Hoa/);
  await waitFor(async () => (await app.query("SELECT mail_status AS s FROM orders WHERE id = ?", [data.id]))[0].s === "sent", "chưa ghi trạng thái gửi mail");
});

test("quán tạm ngừng nhận đơn thì khách thấy lý do và không đặt được", async () => {
  const cookie = await app.admin();
  const set = (enabled, headers = cookie) => app.api("/api/admin/ordering", { method: "PUT", cookie: headers, body: { enabled } });
  assert.equal((await app.api("/api/admin/ordering", { method: "PUT", body: { enabled: false } })).status, 401);
  assert.equal((await set("no")).status, 400);
  assert.equal((await set(false)).data.open, false);
  const site = (await app.api("/api/site")).data;
  assert.equal(site.ordering.open, false);
  assert.match(site.ordering.message, /tạm ngừng/);
  const refused = await place(order());
  assert.equal(refused.status, 409);
  assert.match(refused.data.error, /tạm ngừng/);
  await set(true);
  assert.equal((await place(order())).status, 201);
});

test("ngoài giờ mở cửa không nhận đơn, trong giờ thì nhận", { timeout: 60000 }, async () => {
  const cases = [["2026-12-22T14:59:00Z", 201], ["2026-12-22T15:00:00Z", 409], ["2026-12-21T23:59:00Z", 409], ["2026-12-22T00:00:30Z", 201]];
  await Promise.all(cases.map(async ([time, expected]) => {
    const other = await startApp({ env: { TEST_NOW: time } });
    try {
      const items = [{ menuItemId: (await other.api("/api/menu")).data[0].id, quantity: 1 }];
      const result = await place(order({ items }), { app: other });
      assert.equal(result.status, expected, `${time}: ${JSON.stringify(result.data)}`);
      if (expected === 409) assert.match(result.data.error, /07:00/);
      assert.equal((await other.api("/api/site")).data.isOpenNow, expected === 201);
    } finally {
      await other.stop();
    }
  }));
});
