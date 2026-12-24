import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startApp } from "./helpers.js";

// Giờ giả: 12:00 trưa thứ Ba 22/12/2026.
let app;
let admin;
const report = async (days = 7) => (await app.api(`/api/admin/analytics/page-views?days=${days}`, { cookie: admin })).data;

/** Mở một trang bằng trình duyệt đang giữ cookie này; trả lại cookie sau khi mở. */
async function open(path, cookie = "", headers = {}) {
  const response = await fetch(`${app.url}/api/analytics/page-view`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-requested-with": "XMLHttpRequest", cookie, ...headers },
    body: JSON.stringify({ path }),
  });
  assert.equal(response.status, 204);
  const given = response.headers.getSetCookie().find((line) => line.startsWith("cafe448_khach="));
  return { given, cookie: [cookie, given?.split(";")[0]].filter(Boolean).join("; ") };
}

before(async () => {
  app = await startApp();
  admin = await app.admin();
});
after(() => app.stop());

test("khách mới được đếm một lần dù xem nhiều trang; hôm sau quay lại thì thành khách cũ", async () => {
  const first = await open("/");
  assert.match(first.given, /HttpOnly; SameSite=Lax/);
  await open("/menu", first.cookie);
  await open("/");
  let { visitors, totalViews } = await report();
  assert.deepEqual([visitors.total, visitors.fresh, visitors.returning, totalViews], [2, 2, 0, 3]);

  // Giả như khách đầu tiên đã ghé từ hôm kia.
  const [{ visitor }] = await app.query("SELECT visitor FROM site_visitor_days WHERE views = 2");
  await app.query("UPDATE site_visitors SET first_date = '2026-12-20' WHERE visitor = ?", [visitor]);
  await app.query("INSERT INTO site_visitor_days (view_date, visitor, views) VALUES ('2026-12-20', ?, 1)", [visitor]);
  ({ visitors } = await report());
  assert.deepEqual([visitors.fresh, visitors.returning], [1, 1]);
  assert.deepEqual(visitors.daily.at(-1), { date: "2026-12-22", fresh: 1, returning: 1 });
  assert.deepEqual(visitors.daily.at(-3), { date: "2026-12-20", fresh: 1, returning: 0 });
  assert.equal(visitors.since, "2026-12-20");
  const { data } = await app.api("/api/admin/dashboard?range=today", { cookie: admin });
  assert.deepEqual(data.visitors, { total: 2, fresh: 1, returning: 1 });
});

test("khách có tài khoản: hiện tên, số ngày ghé, số trang; hai máy vẫn là một khách", async () => {
  await app.api("/api/auth/register", { method: "POST", body: { name: "Lan", email: "lan@example.test", password: "mat-khau-khach-448" } });
  const session = await app.login("lan@example.test", "mat-khau-khach-448");
  const before = (await report()).visitors.total;
  await open("/menu", session);
  await open("/blog", session);
  const { visitors } = await report();
  assert.equal(visitors.total, before + 1);
  assert.deepEqual(visitors.accounts.map(({ name, days, views, orders }) => ({ name, days, views, orders })), [{ name: "Lan", days: 1, views: 2, orders: 0 }]);
});

test("không tính người của quán, và không gắn mã khi trình duyệt báo không muốn bị theo dõi", async () => {
  const before = (await report()).visitors.total;
  const { cookie } = await open("/menu", admin);
  await open("/menu", cookie.split("; ").find((part) => part.startsWith("cafe448_khach=")), {}); // máy của quán sau khi đăng xuất
  assert.equal((await open("/menu", "", { "sec-gpc": "1" })).given, undefined);
  assert.equal((await open("/menu", "", { dnt: "1" })).given, undefined);
  assert.equal((await report()).visitors.total, before);
});

test("chỉ lưu mã đã băm, không lưu trang khách xem; khách nghỉ lâu quá 180 ngày thì xoá", async () => {
  const { cookie } = await open("/");
  const key = cookie.split("=")[1];
  const rows = await app.query("SELECT * FROM site_visitors");
  assert.ok(rows.every(({ visitor }) => /^[0-9a-f]{64}$/.test(visitor) && visitor !== key));
  assert.deepEqual(Object.keys(rows[0]).sort(), ["first_date", "is_staff", "last_date", "user_id", "visitor"]);
  await app.query("INSERT INTO site_visitors (visitor, first_date, last_date) VALUES ('cu', '2026-01-01', '2026-02-01')");
  await open("/");
  assert.deepEqual(await app.query("SELECT visitor FROM site_visitors WHERE visitor = 'cu'"), []);
});
