// Tin trực tiếp chỉ tới đúng người: ca làm cho nhân viên và quản trị, bảng tin cho người đã đăng nhập.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { io } from "socket.io-client";
import { startApp } from "./helpers.js";

let app;
let admin;
before(async () => { app = await startApp(); admin = await app.admin(); });
after(() => app.stop());

async function listen(cookie) {
  const socket = io(app.url, { transports: ["websocket"], extraHeaders: cookie ? { cookie } : {}, forceNew: true });
  const events = [];
  socket.onAny((name) => events.push(name));
  await new Promise((done, fail) => { socket.on("connect", done); socket.on("connect_error", fail); });
  return { events, close: () => socket.disconnect() };
}

async function registerCustomer() {
  const response = await app.api("/api/auth/register", {
    method: "POST", raw: true,
    body: { name: "Khách Thử", email: "khach@example.test", password: "mat-khau-cua-khach-1" },
  });
  assert.equal(response.status, 201);
  return response.headers.get("set-cookie").split(";")[0];
}

test("khách không nhận thông tin ca làm; bảng tin chỉ dành cho người đã đăng nhập", async () => {
  const customer = await registerCustomer();
  const [guest, member, manager] = await Promise.all([listen(), listen(customer), listen(admin)]);
  try {
    const shift = await app.api("/api/staff-shifts", {
      method: "POST", cookie: admin,
      body: { shiftDate: "2026-12-23", startTime: "07:00", endTime: "12:00", note: "" },
    });
    assert.equal(shift.status, 201, JSON.stringify(shift.data));
    assert.equal((await app.api("/api/posts", { method: "POST", cookie: customer, body: { content: "Xin chào" } })).status, 201);
    const deadline = Date.now() + 3000;
    while (!(manager.events.includes("staff-shift:created") && member.events.includes("chat:post-created")) && Date.now() < deadline) {
      await new Promise((done) => setTimeout(done, 20));
    }
    await new Promise((done) => setTimeout(done, 150));
    assert.ok(manager.events.includes("staff-shift:created"));
    assert.ok(member.events.includes("chat:post-created"));
    assert.deepEqual(member.events.filter((name) => name.startsWith("staff-shift:")), []);
    assert.deepEqual(guest.events, []);
  } finally {
    for (const listener of [guest, member, manager]) listener.close();
  }
  assert.equal((await app.api("/api/posts")).status, 401);
  assert.equal((await app.api("/api/posts", { cookie: customer })).data.length, 1);
});
