import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { startApp } from "./helpers.js";

// Hoá đơn xem bằng khoá riêng của đơn, và topping trong đơn khách đặt trên web.
let app;
let cookie;
let menu;
before(async () => {
  app = await startApp({ production: true, env: { NODE_ENV: "test" } });
  cookie = await app.admin();
  menu = (await app.api("/api/menu")).data;
});
after(() => app.stop());

const id = (name) => menu.find((item) => item.name === name).id;
const receipt = (key) => app.api(`/api/orders/receipt/${key}`);

test("hoá đơn có đủ món, giá, bàn, cách trả tiền; không có số điện thoại hay tên nhân viên", async () => {
  const clientKey = randomUUID();
  const created = await app.api("/api/staff/orders", {
    method: "POST", cookie,
    body: { clientKey, fulfillment: "dine_in", tableNumber: "4", payment: "cash", toppings: 1, customerName: "Chị Thu", customerPhone: "0912 345 678", note: "ít đá", items: [{ menuItemId: id("Cà phê muối"), quantity: 2 }] },
  });
  const { status, data } = await receipt(clientKey);
  assert.equal(status, 200);
  assert.deepEqual([data.id, data.total, data.payment, data.fulfillment, data.tableNumber, data.customerName, data.note], [created.data.id, 75000, "cash", "dine_in", "4", "Chị Thu", "ít đá"]);
  assert.deepEqual(data.items, [{ name: "Cà phê muối", quantity: 2, unitPrice: 35000 }, { name: "Topping", quantity: 1, unitPrice: 5000 }]);
  assert.ok(!Number.isNaN(Date.parse(data.createdAt)));
  assert.doesNotMatch(JSON.stringify(data), /0912|Quản trị/);
});

test("không đoán được hoá đơn của người khác bằng số đơn", async () => {
  assert.equal((await receipt("1")).status, 404);
  assert.equal((await receipt(randomUUID())).status, 404);
});

test("bảng đơn của nhân viên có khoá để in lại hoá đơn kèm mã QR", async () => {
  const { data } = await app.api("/api/orders", { cookie });
  assert.match(data.orders[0].clientKey, /^[0-9a-f-]{36}$/);
});

test("khách đặt trên web chọn được topping, máy chủ tính tiền; số lạ bị từ chối", async () => {
  const order = (toppings) => app.api("/api/orders", { method: "POST", body: { clientKey: randomUUID(), customerName: "Hoa", customerPhone: "0912345678", fulfillment: "takeaway", toppings, items: [{ menuItemId: id("Trà chanh"), quantity: 1 }] } });
  assert.equal((await order(2)).data.total, 35000);
  assert.equal((await order(undefined)).data.total, 25000);
  for (const wrong of [-1, 1.5, 21, "2"]) assert.equal((await order(wrong)).status, 400, String(wrong));
});

test("màn hình gọi món và trang hoá đơn không cho Google lập chỉ mục; địa chỉ hoá đơn không bị ghi vào số liệu", async () => {
  for (const path of ["/dat-mon", `/hoa-don/${randomUUID()}`]) {
    const page = await app.api(path, { raw: true });
    assert.equal(page.status, 200, path);
    assert.equal(page.headers.get("x-robots-tag"), "noindex");
  }
  assert.match(await (await app.api("/dat-mon", { raw: true })).text(), /goi-mon\.webmanifest/);
  assert.match(await (await app.api("/orders", { raw: true })).text(), /quan-ly\.webmanifest/);
  await app.api("/api/analytics/page-view", { method: "POST", body: { path: `/hoa-don/${randomUUID()}` } });
  const [{ total }] = await app.query("SELECT COUNT(*) AS total FROM site_page_views WHERE path LIKE '/hoa-don%'");
  assert.equal(Number(total), 0);
});
