import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startApp } from "./helpers.js";

let app;
let admin;
let customer;
let lan;
const password = "mat-khau-khach-448";
const change = (id, body, cookie = admin) => app.api(`/api/admin/users/${id}`, { method: "PATCH", cookie, body });
const users = async () => (await app.api("/api/admin/users", { cookie: admin })).data;

before(async () => {
  app = await startApp();
  admin = await app.admin();
  await app.api("/api/auth/register", { method: "POST", body: { name: "Lan", email: "lan@example.test", password } });
  customer = await app.login("lan@example.test", password);
  lan = (await users()).find(({ name }) => name === "Lan").id;
});
after(() => app.stop());

test("cấp vai trò Nhân viên: có quyền ngay, không cần đăng nhập lại; thu lại thì mất quyền ngay", async () => {
  assert.equal((await app.api("/api/staff-shifts", { cookie: customer })).status, 403);
  assert.equal((await change(lan, { role: "staff", department: "pha-che" })).status, 200);
  assert.equal((await app.api("/api/staff-shifts", { cookie: customer })).status, 200);
  assert.deepEqual((await users()).filter(({ id }) => id === lan).map(({ role, department }) => [role, department]), [["staff", "pha-che"]]);

  assert.equal((await change(lan, { role: "customer" })).status, 200);
  assert.equal((await app.api("/api/staff-shifts", { cookie: customer })).status, 403);
  assert.equal((await users()).find(({ id }) => id === lan).department, null, "khách hàng không thuộc phòng ban");
  const { data } = await app.api("/api/admin/account-changes", { cookie: admin });
  assert.deepEqual(data.map(({ name, summary }) => [name, summary]), [
    ["Lan", "Vai trò: Nhân viên thành Khách hàng. Phòng ban: Pha chế thành chưa xếp"],
    ["Lan", "Vai trò: Khách hàng thành Nhân viên. Phòng ban: chưa xếp thành Pha chế"],
  ]);
});

test("chỉ quản trị viên cấp được vai trò; không ai tự lên quản trị viên và không hạ được quản trị viên", async () => {
  assert.equal((await change(lan, { role: "staff" }, customer)).status, 403);
  assert.equal((await change(lan, { role: "admin" })).status, 400);
  assert.equal((await change(lan, { role: "staff", department: "khong-co" })).status, 400);
  const boss = (await users()).find(({ role }) => role === "admin");
  assert.equal((await change(boss.id, { role: "customer" })).status, 409);
  assert.equal((await change(999_999, { role: "staff" })).status, 404);
  assert.equal((await app.api("/api/admin/account-changes", { cookie: customer })).status, 403);
});
