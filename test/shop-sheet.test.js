// Web ghi số tổng mỗi ngày của quán vào file Google Sheets "Số quán": đúng ô, đúng số của trang Tổng quan, không có thông tin khách.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { serial, startFakeSheets } from "./fakeSheets.js";
import { startApp } from "./helpers.js";

// Giờ giả: 12:00 trưa thứ Hai 28/12/2026 ở Hà Nội, nên 7 ngày gần nhất là 22/12 tới 28/12.
const NOW = "2026-12-28T05:00:00Z";
const DAYS = ["Ngày", "Đơn", "Doanh thu", "Trung bình một đơn", "Đơn huỷ", "Khách vào web", "Cập nhật lúc"];
const TOP = ["Hạng", "Món", "Số phần, 30 ngày", "Cập nhật lúc"];
const FILE = "file-so-quan-gia-cho-bai-kiem-thu";
const LINK = `https://docs.google.com/spreadsheets/d/${FILE}/edit?gid=0#gid=0`;
const newFile = () => ({ "Số ngày": [[...DAYS]], "Món bán chạy": [[...TOP]] });

let app;
let fake;
let admin;
const env = () => ({ TEST_GOOGLE_URL: fake.url, TEST_NOW: NOW, SHOP_SHEET_POLL_MS: "250", PLAN_POLL_MS: "3600000" });
const sheet = (path = "", options = {}) => app.api(`/api/admin/shop-sheet${path}`, { cookie: admin, ...options });
const connect = (url = LINK) => sheet("", { method: "PUT", body: { url } });
const day = (date) => fake.tabs["Số ngày"][serial(date) - serial("2026-12-21") + 1];
const until = async (check, message) => {
  for (let tries = 0; tries < 80; tries += 1) { if (await check()) return; await new Promise((done) => setTimeout(done, 100)); }
  assert.fail(message);
};

async function addOrder(localTime, { status = "completed", items }) {
  const total = items.reduce((sum, [, quantity, price]) => sum + quantity * price, 0);
  const { insertId } = await app.query(
    `INSERT INTO orders (customer_name, customer_phone, note, fulfillment, status, total, created_at)
     VALUES ('Khách Bí Mật', '0912345678', 'ghi chú riêng', 'takeaway', ?, ?, DATE_SUB(?, INTERVAL 7 HOUR))`,
    [status, total, localTime],
  );
  for (const [name, quantity, price] of items) {
    await app.query("INSERT INTO order_items (order_id, item_name, quantity, unit_price) VALUES (?, ?, ?, ?)", [insertId, name, quantity, price]);
  }
}
async function addVisitor(name, dates, isStaff = 0) {
  const key = name.padEnd(64, "0");
  await app.query("INSERT INTO site_visitors (visitor, first_date, last_date, is_staff) VALUES (?, ?, ?, ?)", [key, dates[0], dates.at(-1), isStaff]);
  for (const date of dates) await app.query("INSERT INTO site_visitor_days (view_date, visitor, views) VALUES (?, ?, 3)", [date, key]);
}

before(async () => {
  fake = await startFakeSheets([], newFile());
  app = await startApp({ env: env() });
  await app.query("SET time_zone = '+00:00'");
  admin = await app.admin();
  await addOrder("2026-12-28 08:00:00", { items: [["Cà phê muối", 2, 35000], ["Topping", 3, 5000]] });
  await addOrder("2026-12-28 09:00:00", { items: [["Cà phê đen", 1, 22000]] });
  await addOrder("2026-12-28 10:00:00", { status: "pending", items: [["Cà phê đen", 9, 22000]] });
  await addOrder("2026-12-28 10:30:00", { status: "cancelled", items: [["Trà gừng", 1, 25000]] });
  await addOrder("2026-12-28 00:10:00", { items: [["Trà gừng", 1, 25000]] }); // sau nửa đêm Hà Nội là ngày mới
  await addOrder("2026-12-27 23:50:00", { items: [["Trà gừng", 1, 25000]] });
  await addOrder("2026-12-21 15:00:00", { items: [["Sinh tố bơ", 1, 40000]] });
  await addOrder("2026-12-01 15:00:00", { items: [["Sinh tố bơ", 4, 40000]] });
  await addOrder("2026-11-20 15:00:00", { items: [["Coldbrew", 50, 25000]] }); // ngoài 30 ngày
  await addVisitor("a", ["2026-12-27", "2026-12-28"]);
  await addVisitor("b", ["2026-12-28"]);
  await addVisitor("c", ["2026-12-28"], 1);
});
after(async () => {
  await app.stop();
  await fake.stop();
});

test("chưa dán đường dẫn thì không gọi Google; chỉ quản trị viên xem và nối được", async () => {
  await new Promise((done) => setTimeout(done, 600));
  assert.equal(fake.calls.length, 0);
  const { data } = await sheet();
  assert.deepEqual([data.connected, data.url, data.error], [false, "", ""]);
  await app.api("/api/admin/staff", { method: "POST", cookie: admin, body: { name: "Lan", email: "lan@example.test", password: "mat-khau-nhan-vien-448" } });
  const staff = await app.login("lan@example.test", "mat-khau-nhan-vien-448");
  for (const [path, method] of [["", "GET"], ["", "PUT"], ["/sync", "POST"]]) {
    const body = method === "GET" ? undefined : { url: LINK };
    assert.equal((await sheet(path, { method, body, cookie: undefined })).status, 401);
    assert.equal((await sheet(path, { method, body, cookie: staff })).status, 403);
  }
  assert.equal((await connect("không phải đường dẫn")).status, 400);
  assert.equal((await sheet()).data.url, "");
});

test("dán đường dẫn là ghi ngay: đúng dòng từng ngày, khớp số trang Tổng quan, tính ngày theo giờ Hà Nội", async () => {
  const { status, data } = await connect();
  assert.equal(status, 200);
  assert.deepEqual([data.connected, data.error], [true, ""]);
  const updated = serial("2026-12-28") + 0.5; // 12:00 trưa
  const close = (value) => Math.abs(value - updated) < 5 / 1440;

  assert.deepEqual(day("2026-12-28").slice(0, 6), [serial("2026-12-28"), 3, 132000, 44000, 1, 2]);
  assert.deepEqual(day("2026-12-27").slice(0, 6), [serial("2026-12-27"), 1, 25000, 25000, 0, 1]);
  assert.deepEqual(day("2026-12-24").slice(0, 6), [serial("2026-12-24"), 0, 0, 0, 0, 0], "ngày không có đơn vẫn ghi số 0");
  assert.ok(close(day("2026-12-28")[6]), "cập nhật lúc là ngày giờ Hà Nội");
  const today = (await app.api("/api/admin/dashboard?range=today", { cookie: admin })).data;
  const { orders, revenue, average, cancelled } = today.current;
  assert.deepEqual(day("2026-12-28").slice(1, 6), [orders, revenue, average, cancelled, today.visitors.total]);

  const rows = fake.tabs["Số ngày"];
  assert.deepEqual(rows[0], DAYS, "tiêu đề giữ nguyên");
  assert.equal(rows.length, 9, "21/12 tới 28/12 là 8 dòng, cộng tiêu đề");
  assert.deepEqual(rows[1].slice(0, 3), [serial("2026-12-21"), 1, 40000], "dòng 2 là 21/12, được điền bù dù đã quá 7 ngày");
  for (const row of rows.slice(1)) assert.ok(row.every((value) => typeof value === "number"), "ô nào cũng là số, không phải chữ");
});

test("5 món bán chạy trong 30 ngày, không kể topping; chưa đủ 5 món thì dòng thừa được xoá trắng", async () => {
  const rows = fake.tabs["Món bán chạy"];
  rows[5] = [5, "Món cũ", 99, 46000];
  await sheet("/sync", { method: "POST", body: {} });
  assert.deepEqual(rows.slice(1).map((row) => row.slice(0, 3)), [[1, "Sinh tố bơ", 5], [2, "Cà phê muối", 2], [3, "Trà gừng", 2], [4, "Cà phê đen", 1], ["", "", ""]]);
  assert.equal(rows[5][3], "");
  const month = (await app.api("/api/admin/dashboard?range=30d", { cookie: admin })).data;
  assert.deepEqual(rows.slice(1, 5).map(([, name, quantity]) => [name, quantity]), month.topItems.map(({ name, quantity }) => [name, quantity]));
});

test("file không có tên, số điện thoại, ghi chú hay mã đơn; web không để lộ thẻ ra vào", async () => {
  const everything = JSON.stringify(fake.tabs) + JSON.stringify((await sheet()).data);
  assert.doesNotMatch(everything, /Bí Mật|0912345678|ghi chú riêng|the-ra-vao/);
  assert.deepEqual(Object.values(fake.tabs).map((rows) => Math.max(...rows.map((row) => row.length))), [7, 4], "không ghi ra ngoài các cột đã hẹn");
});

test("tự ghi theo nhịp; hai bản web chạy song song thì đè đúng dòng cũ, không thêm dòng", async () => {
  const other = await startApp({ env: env(), database: app.database, dataDir: app.dataDir, keep: true });
  try {
    const second = (await other.api("/api/admin/shop-sheet/sync", { method: "POST", cookie: admin, body: {} })).data;
    assert.deepEqual([second.connected, second.url], [true, `https://docs.google.com/spreadsheets/d/${FILE}/edit`], "bản thứ hai cũng đang ghi vào đúng file này");
    await addOrder("2026-12-28 11:30:00", { items: [["Coldbrew", 2, 25000]] });
    await until(() => day("2026-12-28")[2] === 182000, "số mới chưa tự vào file");
    await new Promise((done) => setTimeout(done, 900));
    assert.equal(fake.tabs["Số ngày"].length, 9);
    assert.equal(new Set(fake.tabs["Số ngày"].slice(1).map(([date]) => date)).size, 8);
    assert.equal(fake.tabs["Món bán chạy"].length, 6);
  } finally {
    await other.stop();
  }
});

test("Google Sheets hỏng: web vẫn nhận đơn, trang quản trị báo lỗi, hết hỏng thì tự ghi tiếp", async () => {
  fake.fail = 500;
  try {
    await until(async () => (await sheet()).data.error, "trang quản trị chưa báo lỗi");
    const { data } = await sheet();
    assert.equal(data.connected, false);
    assert.ok(data.syncedAt > 0, "vẫn nhớ lần ghi gần nhất");
    assert.match((await app.api("/api/admin/dashboard?range=today", { cookie: admin })).data.sheetError, /Google Sheets/);
    const [item] = (await app.api("/api/menu")).data;
    const order = await app.api("/api/orders", {
      method: "POST",
      body: { customerName: "Khách", customerPhone: "0912345678", fulfillment: "takeaway", note: "", toppings: 0, clientKey: "11111111-2222-4333-8444-555555555555", items: [{ menuItemId: item.id, quantity: 1 }] },
    });
    assert.equal(order.status, 201, JSON.stringify(order.data));
  } finally {
    fake.fail = null;
  }
  await until(async () => (await sheet()).data.connected, "hết lỗi mà chưa tự nối lại");
});

test("nhầm file, thiếu tab, xê dịch cột hay dòng: dừng ghi và nói rõ, không đè lên gì", async () => {
  const right = fake.tabs["Số ngày"];
  const top = fake.tabs["Món bán chạy"];
  const expectStop = async (reason) => {
    const before = JSON.stringify(fake.tabs);
    const { data } = await sheet("/sync", { method: "POST", body: {} });
    assert.match(data.error, reason);
    assert.equal(JSON.stringify(fake.tabs), before);
  };
  delete fake.tabs["Món bán chạy"];
  await expectStop(/Không thấy tab "Món bán chạy"/);
  fake.tabs["Món bán chạy"] = top;

  fake.tabs["Số ngày"] = right.map((row) => ["", ...row]);
  await expectStop(/không có cột "Ngày" ở đúng chỗ/);

  fake.tabs["Số ngày"] = [right[0], ...right.slice(1).reverse()];
  await expectStop(/dòng 2 phải là ngày 21\/12\/2026/);

  fake.tabs["Số ngày"] = right;
  assert.equal((await sheet("/sync", { method: "POST", body: {} })).data.error, "");
});

test("mất nối lâu ngày thì lúc nối lại điền bù các ngày trống; để trống ô là ngắt", async () => {
  Object.assign(fake.tabs, newFile());
  await until(() => fake.tabs["Số ngày"].length === 9, "chưa điền lại");
  assert.equal(day("2026-12-21")[2], 40000);

  const { data } = await connect("");
  assert.deepEqual([data.connected, data.url, data.error, data.syncedAt], [false, "", "", 0]);
  await new Promise((done) => setTimeout(done, 400));
  const calls = fake.calls.length;
  await new Promise((done) => setTimeout(done, 700));
  assert.equal(fake.calls.length, calls, "đã ngắt thì không gọi Google nữa");
});
