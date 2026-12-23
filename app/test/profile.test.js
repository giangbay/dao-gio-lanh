import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { startApp } from "./helpers.js";

// Hồ sơ riêng của từng tài khoản: tên, đơn đã đặt và món hay gọi.
let app;
let menu;
before(async () => {
  app = await startApp({ production: true, env: { NODE_ENV: "test" } });
  menu = (await app.api("/api/menu")).data;
});
after(() => app.stop());

const id = (name) => menu.find((item) => item.name === name).id;
async function join(name, email) {
  const response = await app.api("/api/auth/register", { method: "POST", raw: true, body: { name, email, password: "mat-khau-thu-448" } });
  assert.equal(response.status, 201);
  return response.headers.get("set-cookie").split(";")[0];
}
const order = (cookie, items, more = {}) => app.api("/api/orders", {
  method: "POST", cookie,
  body: { clientKey: randomUUID(), customerName: "Khách", customerPhone: "0912345678", fulfillment: "takeaway", items: items.map(([name, quantity]) => ({ menuItemId: id(name), quantity })), ...more },
});
const profile = async (cookie) => (await app.api("/api/profile", { cookie })).data;

test("chưa đăng nhập thì không xem hay sửa được hồ sơ", async () => {
  assert.equal((await app.api("/api/profile")).status, 401);
  assert.equal((await app.api("/api/profile", { method: "PATCH", body: { name: "Ai đó" } })).status, 401);
});

test("mỗi người chỉ thấy đơn và món hay gọi của chính mình", async () => {
  const [hoa, nam] = [await join("Hoa", "hoa@example.test"), await join("Nam", "nam@example.test")];
  await order(hoa, [["Cà phê muối", 2], ["Trà chanh", 1]], { toppings: 1 });
  await order(hoa, [["Cà phê muối", 1]]);
  const dropped = await order(hoa, [["Coldbrew", 9]]);
  await app.query("UPDATE orders SET status = 'cancelled' WHERE id = ?", [dropped.data.id]);
  await order(null, [["Bạc xỉu", 3]]);

  const mine = await profile(hoa);
  assert.equal(mine.orderCount, 3);
  assert.deepEqual(mine.favourites, [{ name: "Cà phê muối", quantity: 3 }, { name: "Trà chanh", quantity: 1 }], "không tính topping và đơn đã huỷ");
  assert.deepEqual(mine.orders.map(({ status, total }) => [status, total]), [["cancelled", dropped.data.total], ["pending", 35000], ["pending", 100000]], "đơn mới nhất đứng đầu");
  assert.deepEqual(mine.orders[2].items, [{ name: "Cà phê muối", quantity: 2, unitPrice: 35000 }, { name: "Trà chanh", quantity: 1, unitPrice: 25000 }, { name: "Topping", quantity: 1, unitPrice: 5000 }]);
  assert.match(mine.orders[0].clientKey, /^[0-9a-f-]{36}$/);
  assert.ok(!Number.isNaN(Date.parse(mine.since)));
  assert.doesNotMatch(JSON.stringify(mine), /0912345678|password/);

  const other = await profile(nam);
  assert.deepEqual([other.orderCount, other.orders, other.favourites], [0, [], []]);
});

test("đổi được tên hiển thị của mình, không đổi được vai trò hay email", async () => {
  const lan = await join("Lan", "lan@example.test");
  const rename = (body) => app.api("/api/profile", { method: "PATCH", cookie: lan, body });
  const { status, data } = await rename({ name: "  Lan Anh ", role: "admin", email: "khac@example.test" });
  assert.equal(status, 200);
  assert.deepEqual([data.user.name, data.user.role, data.user.email], ["Lan Anh", "customer", "lan@example.test"]);
  assert.equal((await app.api("/api/auth/me", { cookie: lan })).data.user.name, "Lan Anh");
  for (const name of ["", "A", "x".repeat(61), 5, undefined]) assert.equal((await rename({ name })).status, 400, String(name));
});

test("quản trị viên cũng có hồ sơ riêng; trang hồ sơ không cho Google lập chỉ mục", async () => {
  assert.equal((await profile(await app.admin())).orderCount, 0);
  const page = await app.api("/ho-so", { raw: true });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("x-robots-tag"), "noindex");
});
