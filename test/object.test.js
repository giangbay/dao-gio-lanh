import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { STORIES, TABLE_GROUPS } from "../src/data/databaseStories.js";
import { weeklyPosts } from "../server/services/objectParams.js";
import { startApp } from "./helpers.js";

// Trang "Tham số & database" (/admin/object). Giờ giả: thứ Ba 22/12/2026.
let app;
let admin;
let staff;
const password = "mat-khau-nhan-vien-448";
const save = (values, cookie = admin) => app.api("/api/admin/object", { method: "PUT", cookie, body: { values } });

before(async () => {
  app = await startApp();
  admin = await app.admin();
  await app.api("/api/admin/staff", { method: "POST", cookie: admin, body: { name: "Lan", email: "lan@example.test", password } });
  staff = await app.login("lan@example.test", password);
});
after(() => app.stop());

test("chỉ quản trị viên xem và sửa được tham số, sơ đồ database", async () => {
  for (const path of ["/api/admin/object", "/api/admin/object/database"]) {
    assert.equal((await app.api(path)).status, 401);
    assert.equal((await app.api(path, { cookie: staff })).status, 403);
  }
  assert.equal((await save({ reminderMinutes: 5 }, staff)).status, 403);
});

test("tham số có giá trị mặc định, lưu được và cùng công tắc nhận đơn với trang Tổng quan", async () => {
  const { status, data } = await app.api("/api/admin/object", { cookie: admin });
  assert.equal(status, 200);
  const value = (payload, key) => payload.params.find((param) => param.key === key).value;
  assert.deepEqual(data.params.map(({ key }) => key), ["orderingEnabled", "reminderMinutes", "postsPerWeek"]);
  assert.deepEqual([value(data, "orderingEnabled"), value(data, "reminderMinutes"), value(data, "postsPerWeek")], [true, 3, 3]);
  assert.equal(data.content.weeks.length, 8);
  assert.equal(data.content.weeks.at(-1).week, "2026-12-21"); // tuần này bắt đầu thứ Hai 21/12

  const saved = await save({ reminderMinutes: 7, postsPerWeek: 5, orderingEnabled: false });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.deepEqual([value(saved.data, "orderingEnabled"), value(saved.data, "reminderMinutes"), value(saved.data, "postsPerWeek")], [false, 7, 5]);
  assert.equal(saved.data.content.target, 5);
  assert.ok(saved.data.updatedAt);
  assert.equal((await app.api("/api/site")).data.ordering.enabled, false);

  // Lưu một tham số không làm mất tham số khác.
  await save({ orderingEnabled: true });
  const again = (await app.api("/api/admin/object", { cookie: admin })).data;
  assert.deepEqual([value(again, "orderingEnabled"), value(again, "reminderMinutes")], [true, 7]);
});

test("tham số sai kiểu hoặc ngoài khoảng bị chặn, báo lỗi theo từng ô và không lưu gì", async () => {
  const { status, data } = await save({ reminderMinutes: 0, postsPerWeek: 2.5, orderingEnabled: "có", la: 1 });
  assert.equal(status, 400);
  assert.deepEqual(Object.keys(data.errors).sort(), ["la", "orderingEnabled", "postsPerWeek", "reminderMinutes"]);
  assert.match(data.errors.reminderMinutes, /từ 1 đến 15/);
  assert.equal((await save({ reminderMinutes: 16 })).status, 400);
  assert.equal((await save(null)).status, 400);
  assert.equal((await save([1])).status, 400);
  const current = (await app.api("/api/admin/object", { cookie: admin })).data;
  assert.equal(current.params.find((param) => param.key === "reminderMinutes").value, 7);
  const [row] = await app.query("SELECT value FROM settings WHERE name = 'object'");
  assert.deepEqual(Object.keys(typeof row.value === "string" ? JSON.parse(row.value) : row.value).sort(), ["postsPerWeek", "reminderMinutes"]);
});

test("sơ đồ database đọc từ MySQL: bảng, cột, chỉ mục kèm chỗ dùng, quan hệ, số dòng", async () => {
  const { status, data } = await app.api("/api/admin/object/database", { cookie: admin });
  assert.equal(status, 200);
  assert.match(data.version, /^\d+\.\d+/);
  const table = (name) => data.tables.find((item) => item.name === name);
  for (const name of ["orders", "order_items", "menu_items", "users", "settings", "cms_items"]) assert.ok(table(name), name);
  assert.equal(data.totals.tables, data.tables.length);

  const orders = table("orders");
  assert.ok(orders.note);
  assert.ok(orders.columns.some(({ name, key }) => name === "id" && key === "PRI"));
  assert.deepEqual(orders.indexes[0], { name: "PRIMARY", unique: true, columns: ["id"], use: "Khoá chính, tìm đúng một dòng" });
  assert.ok(orders.links.some((link) => link.column === "user_id" && link.table === "users" && link.refColumn === "id"));
  assert.ok(table("order_items").links.some((link) => link.table === "orders"));
  assert.deepEqual(table("staff_shifts").indexes.find(({ name }) => name === "staff_shifts_date_idx").columns, ["shift_date", "start_time"]);

  // Số dòng là số đếm thật cho bảng nhỏ, không phải số ước tính của InnoDB.
  const [{ n }] = await app.query("SELECT COUNT(*) AS n FROM menu_items");
  assert.deepEqual([table("menu_items").rows, table("menu_items").exact], [Number(n), true]);
  assert.equal(data.totals.rows, data.tables.reduce((sum, item) => sum + item.rows, 0));

  // Chỉ có cấu trúc, không lộ dữ liệu: khoá thông báo trong bảng settings không được trả về.
  assert.doesNotMatch(JSON.stringify(data), /privateKey|mat-khau|admin@example/);
});

test("đường dẫn /object của bản cũ chuyển sang /admin/object, robots chặn cả hai", async () => {
  for (const path of ["/object", "/quan-tri/object"]) {
    const response = await app.api(path, { raw: true, redirect: "manual" });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/admin/object");
  }
  assert.match((await app.api("/robots.txt")).data, /Disallow: \/object/);
});

test("đếm bài blog theo tuần, tuần bắt đầu thứ Hai, bỏ bài ngoài 8 tuần và bài ngày sau", () => {
  const weeks = weeklyPosts(["2026-12-21", "2026-12-22", "2026-12-20", "2026-11-01", "2026-12-23"], "2026-12-22");
  assert.equal(weeks.length, 8);
  assert.deepEqual(weeks.at(-1), { week: "2026-12-21", posts: 2 });
  assert.deepEqual(weeks.at(-2), { week: "2026-12-14", posts: 1 });
  assert.equal(weeks[0].week, "2026-11-02");
  assert.equal(weeks.reduce((sum, week) => sum + week.posts, 0), 3);
});

test("sơ đồ có đủ mọi bảng kèm lời giải thích; ví dụ chỉ nhắc cột có thật và số nối khớp nhau", async () => {
  const { data } = await app.api("/api/admin/object/database", { cookie: admin });
  const named = TABLE_GROUPS.flatMap(({ tables }) => Object.keys(tables));
  assert.deepEqual([...named].sort(), data.tables.map(({ name }) => name).sort());
  assert.deepEqual(data.tables.filter(({ note }) => !note).map(({ name }) => name), []);
  for (const story of STORIES) {
    const numbers = {};
    for (const { table, row, pair = {} } of story.steps) {
      const columns = data.tables.find(({ name }) => name === table).columns.map(({ name }) => name);
      assert.deepEqual(Object.keys(row).filter((column) => !columns.includes(column)), [], `${story.id}: ${table}`);
      for (const [column, letter] of Object.entries(pair)) (numbers[letter] ??= []).push(row[column]);
    }
    for (const [letter, values] of Object.entries(numbers)) assert.ok(values.length === 2 && values[0] === values[1], `${story.id}: màu ${letter}`);
  }
});
