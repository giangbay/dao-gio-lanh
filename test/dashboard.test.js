import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startApp } from "./helpers.js";

// Giờ giả: 12:00 trưa thứ Ba 22/12/2026 ở Hà Nội.
let app;
let cookie;
const load = async (range) => (await app.api(`/api/admin/dashboard?range=${range}`, { cookie })).data;

async function addOrder(localTime, { status = "completed", fulfillment = "takeaway", items }) {
  const total = items.reduce((sum, [, quantity, price]) => sum + quantity * price, 0);
  const { insertId } = await app.query(
    `INSERT INTO orders (customer_name, customer_phone, fulfillment, status, total, created_at)
     VALUES ('Khách', '0912345678', ?, ?, ?, DATE_SUB(?, INTERVAL 7 HOUR))`,
    [fulfillment, status, total, localTime],
  );
  for (const [name, quantity, price] of items) {
    await app.query("INSERT INTO order_items (order_id, item_name, quantity, unit_price) VALUES (?, ?, ?, ?)", [insertId, name, quantity, price]);
  }
}

before(async () => {
  app = await startApp();
  await app.query("SET time_zone = '+00:00'");
  cookie = await app.admin();
  await addOrder("2026-12-22 08:30:00", { items: [["Cà phê muối", 1, 35000], ["Coldbrew", 1, 25000]] });
  await addOrder("2026-12-22 11:10:00", { fulfillment: "dine_in", items: [["Cà phê muối", 2, 35000]] });
  await addOrder("2026-12-22 11:50:00", { status: "pending", items: [["Cà phê đen", 1, 22000]] });
  await addOrder("2026-12-22 09:00:00", { status: "cancelled", items: [["Trà gừng", 1, 25000]] });
  await addOrder("2026-12-21 10:00:00", { items: [["Trà gừng", 2, 25000]] });
  await addOrder("2026-12-21 15:00:00", { items: [["Món đã bỏ khỏi menu", 1, 100000]] });
  await addOrder("2026-12-14 09:00:00", { items: [["Trà gừng", 1, 25000]] });
  await addOrder("2026-11-20 23:30:00", { items: [["Trà gừng", 3, 25000]] });
  await app.query("INSERT INTO site_page_views (view_date, path, views) VALUES ('2026-12-22','/',7), ('2026-12-21','/menu',5), ('2026-12-14','/',9)");
  await app.query("UPDATE menu_items SET status = 'soldout' WHERE name = 'Sinh tố bơ'");
});
after(() => app.stop());

test("hôm nay so với hôm qua tới cùng giờ, không so với cả ngày hôm qua", async () => {
  const data = await load("today");
  assert.deepEqual(data.current, { revenue: 130000, orders: 2, average: 65000, cancelled: 1, views: 7 });
  assert.deepEqual(data.previous, { revenue: 50000, orders: 1, average: 50000, cancelled: 0, views: null });
  assert.deepEqual([data.from, data.to, data.now], ["2026-12-22", "2026-12-22", "2026-12-22T12:00"]);
  assert.deepEqual(data.series.find(({ key }) => key === "11"), { key: "11", total: 70000, orders: 1, previous: 0 });
  assert.deepEqual(data.series.find(({ key }) => key === "15"), { key: "15", total: 0, orders: 0, previous: 100000 });
  assert.deepEqual([data.series[0].key, data.series.at(-1).key], ["07", "21"]);
});

test("7 ngày, 30 ngày và tháng này: đủ ngày, kể cả ngày không có đơn", async () => {
  const week = await load("7d");
  assert.deepEqual([week.from, week.series.length, week.series.at(-1).key], ["2026-12-16", 7, "2026-12-22"]);
  assert.deepEqual([week.current.revenue, week.current.orders, week.previous.revenue], [280000, 4, 25000]);
  assert.deepEqual(week.series.at(-2), { key: "2026-12-21", total: 150000, orders: 2, previous: 25000 });
  assert.deepEqual([week.current.views, week.previous.views], [12, 9]);

  const thirty = await load("30d");
  assert.deepEqual([thirty.from, thirty.series.length, thirty.current.revenue], ["2026-11-23", 30, 305000]);

  const month = await load("month");
  assert.deepEqual([month.from, month.series.length, month.current.revenue, month.previous.revenue], ["2026-12-01", 22, 305000, 75000]);
});

test("món bán nhiều tính theo số ly đã giao, món không còn trong menu vẫn hiện", async () => {
  const { topItems, fulfillment } = await load("7d");
  assert.deepEqual(topItems.map(({ name, quantity, total }) => [name, quantity, total]).slice(0, 2), [["Cà phê muối", 3, 105000], ["Trà gừng", 2, 50000]]);
  assert.match(topItems[0].image, /^\/photos\//);
  assert.equal(topItems.find(({ name }) => name.startsWith("Món đã bỏ")).image, null);
  assert.deepEqual(fulfillment, { takeaway: 3, dineIn: 1 });
});

test("nhịp đơn theo thứ và giờ, ca hôm nay, món hết, việc chờ duyệt", async () => {
  const { user } = (await app.api("/api/admin/staff", { method: "POST", cookie, body: { name: "Lan", email: "lan@example.test", password: "mat-khau-nhan-vien-448" } })).data;
  const [{ id }] = user ? [user] : await app.query("SELECT id FROM users WHERE email = 'lan@example.test'");
  await app.query("INSERT INTO staff_shifts (user_id, shift_date, start_time, end_time, is_approved) VALUES (?, '2026-12-22', '07:00', '12:00', 1), (?, '2026-12-24', '12:00', '17:00', 0)", [id, id]);
  const data = await load("today");
  // Thứ Ba (2): 08 giờ, 11 giờ có hai đơn (một đơn chờ); đơn huỷ không tính.
  assert.deepEqual(data.rhythm.cells.filter(([weekday]) => weekday === 2), [[2, 8, 1], [2, 11, 2]]);
  assert.deepEqual(data.shifts.today.map(({ name, start, end, approved }) => [name, start, end, approved]), [["Lan", "07:00", "12:00", true]]);
  assert.equal(data.shifts.waiting, 1);
  assert.deepEqual(data.soldOut.map(({ name }) => name), ["Sinh tố bơ"]);
  assert.deepEqual(Object.keys(data.content).sort(), ["drafts", "nextDeadline", "pending", "published", "unreadFeedback", "upcoming"]);
});

test("chỉ quản trị viên xem được; khoảng thời gian lạ bị từ chối", async () => {
  assert.equal((await app.api("/api/admin/dashboard?range=today")).status, 401);
  const staff = await app.login("lan@example.test", "mat-khau-nhan-vien-448");
  assert.equal((await app.api("/api/admin/dashboard?range=today", { cookie: staff })).status, 403);
  assert.equal((await app.api("/api/admin/dashboard?range=nam-nay", { cookie })).status, 400);
});
