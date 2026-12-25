import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { startApp } from "./helpers.js";

// Mã QR trên bàn: khách quét rồi gọi món, không cần số điện thoại hay gõ số bàn.
let app;
let admin;
let menuItemId;
before(async () => {
  app = await startApp({ production: true, env: { NODE_ENV: "test" } });
  admin = await app.admin();
  menuItemId = (await app.api("/api/menu")).data.find((item) => item.name === "Cà phê muối").id;
});
after(() => app.stop());

const setTables = (names, cookie = admin) => app.api("/api/admin/tables", { method: "PUT", cookie, body: { names } });
const order = (body) => app.api("/api/orders", { method: "POST", body: { clientKey: randomUUID(), items: [{ menuItemId, quantity: 1 }], ...body } });

test("quản trị viên tạo bàn; đổi danh sách thì mã đã in của bàn cũ vẫn dùng được", async () => {
  const first = (await setTables(["1", "2", "T2-05"])).data;
  assert.deepEqual(first.map(({ name }) => name), ["1", "2", "T2-05"]);
  assert.equal(new Set(first.map(({ code }) => code)).size, 3);
  const second = (await setTables(["1", "T2-05", "Ban công"])).data;
  assert.equal(second[0].code, first[0].code);
  assert.equal(second[1].code, first[2].code);
  assert.equal((await app.api(`/api/tables/${first[1].code}`)).status, 404);
  assert.equal((await setTables(["1", "1"])).status, 400);
  assert.equal((await setTables([""])).status, 400);
  assert.equal((await setTables(["x".repeat(21)])).status, 400);
  assert.equal((await app.api("/api/admin/tables")).status, 401);
});

test("quét mã thì mở tờ thực đơn đúng bàn; mã lạ vẫn xem được thực đơn", async () => {
  const [table] = (await app.api("/api/admin/tables", { cookie: admin })).data;
  const scanned = await app.api(`/ban/${table.code}`, { raw: true });
  assert.deepEqual([scanned.status, scanned.headers.get("location")], [302, `/tai-ban?ban=${table.code}`]);
  assert.deepEqual((await app.api(`/api/tables/${table.code}`)).data, { name: "1" });
  assert.equal((await app.api("/ban/khong-co", { raw: true })).headers.get("location"), "/tai-ban?ban=khong-co");
  assert.equal((await app.api("/api/tables/khong-co")).status, 404);
});

test("gọi món bằng mã bàn không cần tên, số điện thoại; bàn lấy theo mã chứ không theo chữ khách gõ", async () => {
  const [table] = (await app.api("/api/admin/tables", { cookie: admin })).data;
  const { status, data } = await order({ tableCode: table.code, fulfillment: "takeaway", tableNumber: "99" });
  assert.equal(status, 201, JSON.stringify(data));
  const saved = (await app.api("/api/orders", { cookie: admin })).data.orders.find(({ id }) => id === data.id);
  assert.deepEqual([saved.fulfillment, saved.tableNumber, saved.customerName, saved.customerPhone, saved.status], ["dine_in", "1", "Khách tại bàn", "", "pending"]);
  assert.equal((await order({ tableCode: table.code, customerName: "Hoa", customerPhone: "0912 345 678" })).status, 201);
  assert.equal((await order({ tableCode: "khong-co" })).status, 400);
  assert.equal((await order({ fulfillment: "dine_in", tableNumber: "1" })).status, 400); // gõ tay thì vẫn cần tên và số
});

test("đổi mã của một bàn thì mã cũ hết dùng được", async () => {
  const [table] = (await app.api("/api/admin/tables", { cookie: admin })).data;
  const renewed = (await app.api("/api/admin/tables/renew", { method: "POST", cookie: admin, body: { name: table.name } })).data;
  assert.notEqual(renewed[0].code, table.code);
  assert.equal((await order({ tableCode: table.code })).status, 400);
  assert.equal((await order({ tableCode: renewed[0].code })).status, 201);
});
