import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { startApp } from "./helpers.js";

// Thông báo về điện thoại (web push). Ở bản thử, thông báo được ghi ra file thay vì gửi đi.
let app;
let admin;
let staff;
let staffId;
let menuItemId;
const password = "mat-khau-nhan-vien-448";
before(async () => {
  app = await startApp({ env: { TEST_PUSH_OUTBOX: "push.jsonl", ORDER_REMINDER_POLL_MS: "150" } });
  admin = await app.admin();
  await app.api("/api/admin/staff", { method: "POST", cookie: admin, body: { name: "Lan", email: "lan@example.test", password } });
  staff = await app.login("lan@example.test", password);
  [{ id: staffId }] = await app.query("SELECT id FROM users WHERE email = 'lan@example.test'");
  menuItemId = (await app.api("/api/menu")).data[0].id;
});
after(() => app.stop());

const device = (name, host = "fcm.googleapis.com") => ({ endpoint: `https://${host}/fcm/send/${name}`, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } });
const subscribe = (subscription, cookie) => app.api("/api/push/subscriptions", { method: "POST", cookie, body: { subscription } });
const file = () => join(app.dataDir, "push.jsonl");
const sent = () => (existsSync(file()) ? readFileSync(file(), "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);
const clear = () => rmSync(file(), { force: true });
async function waitFor(check, message) {
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    const value = check();
    if (value) return value;
    await new Promise((done) => setTimeout(done, 30));
  }
  return assert.fail(message);
}
const order = () => app.api("/api/orders", { method: "POST", body: { customerName: "Khách Bí Mật", customerPhone: "0912 345 678", fulfillment: "takeaway", clientKey: randomUUID(), items: [{ menuItemId, quantity: 2 }] } });

test("chỉ nhân viên và quản trị viên đăng ký được máy nhận thông báo; chỉ nhận dịch vụ thông báo có thật", async () => {
  assert.match((await app.api("/api/push/key", { cookie: staff })).data.key, /^[\w-]{80,}$/);
  assert.equal((await app.api("/api/push/key")).status, 401);
  assert.equal((await subscribe(device("may-lan"), staff)).status, 201);
  assert.equal((await subscribe(device("may-lan"), staff)).status, 201); // bật lại cùng máy không nhân đôi
  assert.equal((await subscribe(device("may-chu"), admin)).status, 201);
  assert.equal((await subscribe(device("x", "127.0.0.1"), staff)).status, 400);
  assert.equal((await subscribe(device("x", "fcm.googleapis.com.ke-xau.example"), staff)).status, 400);
  assert.equal((await subscribe({ endpoint: "abc" }, staff)).status, 400);
  const [{ total }] = await app.query("SELECT COUNT(*) AS total FROM push_subscriptions");
  assert.equal(Number(total), 2);
});

test("đơn mới trên web báo tới mọi máy, không kèm tên hay số điện thoại khách", async () => {
  clear();
  const { data } = await order();
  await waitFor(() => sent().length === 2, "không đủ hai máy nhận thông báo");
  assert.deepEqual(new Set(sent().map(({ endpoint }) => endpoint.split("/").at(-1))), new Set(["may-lan", "may-chu"]));
  const { message } = sent()[0];
  assert.match(message.title, new RegExp(`#${data.id}`));
  assert.match(message.url, new RegExp(`^/orders#don-${data.id}$`));
  assert.doesNotMatch(JSON.stringify(message), /Bí Mật|0912/);
});

test("đơn chờ quá 3 phút chưa ai nhận thì nhắc đúng một lần; đơn đang làm thì không nhắc", async () => {
  const waiting = (await order()).data.id;
  const making = (await order()).data.id;
  await app.api(`/api/orders/${making}/status`, { method: "PATCH", cookie: staff, body: { status: "preparing" } });
  await waitFor(() => sent().some(({ message }) => message.title.includes(`#${making}`)), "chưa báo đơn mới");
  clear();
  await app.query("UPDATE orders SET created_at = DATE_SUB(NOW(), INTERVAL 4 MINUTE) WHERE id IN (?, ?)", [waiting, making]);
  await waitFor(() => sent().length === 2, "không nhắc đơn chờ lâu");
  await new Promise((done) => setTimeout(done, 500));
  assert.equal(sent().length, 2);
  assert.ok(sent().every(({ message }) => message.title.includes(`#${waiting}`) && /chưa ai nhận/.test(message.title)));
});

test("đổi thời gian nhắc ở /admin/object thì lượt kiểm tra sau dùng ngay số mới", async () => {
  const set = (minutes) => app.api("/api/admin/object", { method: "PUT", cookie: admin, body: { values: { reminderMinutes: minutes } } });
  assert.equal((await set(10)).status, 200);
  const id = (await order()).data.id;
  await waitFor(() => sent().some(({ message }) => message.title.includes(`#${id}`)), "chưa báo đơn mới");
  clear();
  await app.query("UPDATE orders SET created_at = DATE_SUB(NOW(), INTERVAL 4 MINUTE) WHERE id = ?", [id]);
  await new Promise((done) => setTimeout(done, 600));
  assert.equal(sent().length, 0); // mới chờ 4 phút, chưa tới 10 phút
  await app.query("UPDATE orders SET created_at = DATE_SUB(NOW(), INTERVAL 11 MINUTE) WHERE id = ?", [id]);
  await waitFor(() => sent().length === 2, "không nhắc sau 10 phút"); // hai máy đã đăng ký ở trên
  assert.ok(sent().every(({ message }) => message.title.includes(`#${id}`) && /hơn 10 phút/.test(message.body)));
  assert.equal((await set(3)).status, 200);
});

test("quản trị viên xếp ca thay nhân viên: ca được duyệt sẵn và báo cho đúng người", async () => {
  clear();
  const { status, data } = await app.api("/api/staff-shifts", { method: "POST", cookie: admin, body: { shiftDate: "2026-12-24", startTime: "07:00", endTime: "12:00", userId: staffId } });
  assert.equal(status, 201, JSON.stringify(data));
  assert.deepEqual([data.staffName, Boolean(data.isApproved)], ["Lan", true]);
  await waitFor(() => sent().length === 1, "không báo cho nhân viên");
  assert.match(sent()[0].endpoint, /may-lan/);
  assert.match(sent()[0].message.title, /xếp ca/);
  // Nhân viên không xếp ca cho người khác được: mã người bị bỏ qua, ca là của chính họ và phải chờ duyệt.
  const [{ id: adminId }] = await app.query("SELECT id FROM users WHERE role = 'admin'");
  const own = (await app.api("/api/staff-shifts", { method: "POST", cookie: staff, body: { shiftDate: "2026-12-25", startTime: "07:00", endTime: "12:00", userId: adminId } })).data;
  assert.deepEqual([own.staffName, Boolean(own.isApproved)], ["Lan", false]);
  assert.equal((await app.api("/api/staff-shifts", { method: "POST", cookie: admin, body: { shiftDate: "2026-12-26", startTime: "07:00", endTime: "12:00", userId: 999999 } })).status, 400);
});

test("quản trị viên thêm được ca đã qua trong tuần để ghi công cho người quên đăng ký", async () => {
  const body = { shiftDate: "2026-12-21", startTime: "17:00", endTime: "22:00", userId: staffId };
  assert.equal((await app.api("/api/staff-shifts", { method: "POST", cookie: staff, body })).status, 400);
  assert.equal((await app.api("/api/staff-shifts", { method: "POST", cookie: admin, body })).status, 201);
  assert.equal((await app.api("/api/staff-shifts", { method: "POST", cookie: admin, body: { ...body, shiftDate: "2026-12-20" } })).status, 400);
});

test("huỷ ca thì bên kia được báo và còn lưu trong danh sách thay đổi", async () => {
  const shifts = (await app.api("/api/staff-shifts", { cookie: admin })).data;
  const on = (date) => shifts.find(({ shiftDate }) => shiftDate === date).id;
  const remove = (id, cookie) => app.api(`/api/staff-shifts/${id}`, { method: "DELETE", cookie });
  clear();
  assert.equal((await remove(on("2026-12-24"), admin)).status, 204);
  const toStaff = await waitFor(() => sent()[0], "không báo cho nhân viên");
  assert.match(toStaff.endpoint, /may-lan/);
  assert.match(toStaff.message.title, /huỷ ca/);
  clear();
  assert.equal((await remove(on("2026-12-25"), staff)).status, 204);
  const toAdmin = await waitFor(() => sent()[0], "không báo cho quản trị viên");
  assert.match(toAdmin.endpoint, /may-chu/);
  assert.match(toAdmin.message.title, /Lan.*huỷ ca/);
  const seenByStaff = (await app.api("/api/staff-shifts/changes", { cookie: staff })).data;
  assert.deepEqual(seenByStaff.map(({ action, shiftDate }) => [action, shiftDate]), [["cancelled", "2026-12-24"], ["assigned", "2026-12-21"], ["assigned", "2026-12-24"]]);
  const seenByAdmin = (await app.api("/api/staff-shifts/changes", { cookie: admin })).data;
  assert.deepEqual(seenByAdmin.map(({ action, staffName, shiftDate }) => [action, staffName, shiftDate]), [["cancelled", "Lan", "2026-12-25"], ["registered", "Lan", "2026-12-25"]]);
});

test("tắt thông báo ở một máy thì máy đó thôi nhận", async () => {
  assert.equal((await app.api("/api/push/subscriptions", { method: "DELETE", cookie: staff, body: { endpoint: device("may-lan").endpoint } })).status, 204);
  clear();
  await order();
  await waitFor(() => sent().length === 1, "máy còn lại không nhận được");
  assert.match(sent()[0].endpoint, /may-chu/);
});
