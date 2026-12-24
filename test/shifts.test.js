import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startApp } from "./helpers.js";

// Giờ giả: 12:00 trưa thứ Ba 22/12/2026. Tuần này là 21/12 đến 27/12, tuần sau là 28/12 đến 03/01.
let app;
let admin;
let staff;
let staffId;
before(async () => {
  app = await startApp();
  await app.query("SET time_zone = '+00:00'");
  admin = await app.admin();
  const password = "mat-khau-nhan-vien-448";
  await app.api("/api/admin/staff", { method: "POST", cookie: admin, body: { name: "Lan", email: "lan@example.test", password } });
  [{ id: staffId }] = await app.query("SELECT id FROM users WHERE email = 'lan@example.test'");
  staff = await app.login("lan@example.test", password);
});
after(() => app.stop());

const register = (shiftDate, startTime = "07:00", endTime = "12:00") =>
  app.api("/api/staff-shifts", { method: "POST", cookie: staff, body: { shiftDate, startTime, endTime } });
const list = async (query = "", cookie = admin) => (await app.api(`/api/staff-shifts${query}`, { cookie })).data;
const change = (id, action, body, cookie = admin) => app.api(`/api/staff-shifts/${id}/${action}`, { method: "PATCH", cookie, body });

/** Giờ vào, giờ ra viết theo giờ Việt Nam. */
async function addShift(date, { start = "17:00", end = "22:00", approved = 1, completed = 0, checkIn = null, checkOut = null } = {}) {
  const at = (time) => time && new Date(`${date}T${time}:00+07:00`).toISOString().slice(0, 19).replace("T", " ");
  const { insertId } = await app.query(
    "INSERT INTO staff_shifts (user_id, shift_date, start_time, end_time, is_approved, is_completed, check_in_at, check_out_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [staffId, date, start, end, approved, completed, at(checkIn), at(checkOut)],
  );
  return Number(insertId);
}

test("đăng ký được hết tuần sau, không đăng ký được ngày đã qua hay xa hơn nữa", async () => {
  assert.equal((await register("2026-12-28")).status, 201);
  assert.equal((await register("2027-01-03", "17:00", "22:00")).status, 201);
  const tooFar = await register("2027-01-04");
  assert.equal(tooFar.status, 400);
  assert.match(tooFar.data.error, /tuần này và tuần sau/);
  assert.equal((await register("2026-12-21")).status, 400);
});

test("lịch hiện đủ từ thứ Hai tuần này tới Chủ nhật tuần sau", async () => {
  await addShift("2026-12-20");
  await addShift("2026-12-21");
  const dates = (await list()).map(({ shiftDate }) => shiftDate);
  assert.deepEqual(dates, ["2026-12-21", "2026-12-28", "2027-01-03"]);
});

test("ca chưa xác nhận công vẫn hiện sau nửa đêm và cả khi đã sang tháng khác", async () => {
  await app.query("DELETE FROM staff_shifts");
  const lastMonth = await addShift("2026-11-30", { checkIn: "17:02", checkOut: "22:05" });
  const forgotToLeave = await addShift("2026-12-21", { checkIn: "17:00" });
  const doneToday = await addShift("2026-12-22", { start: "07:00", end: "12:00", checkIn: "07:00", checkOut: "11:58" });
  await addShift("2026-12-22", { start: "12:00", end: "17:00", checkIn: "12:00" }); // đang làm
  await addShift("2026-12-19", { checkIn: "17:00", checkOut: "22:00", completed: 1 });
  await addShift("2026-12-18"); // không chấm công
  const waiting = await list("?unconfirmed=1");
  assert.deepEqual(waiting.map(({ id }) => Number(id)), [lastMonth, forgotToLeave, doneToday]);
  assert.deepEqual([waiting[0].staffName, waiting[0].workedMinutes, waiting[1].checkOutAt], ["Lan", 303, null]);
  const { data } = await app.api("/api/admin/dashboard?range=7d", { cookie: admin });
  assert.equal(data.shifts.unconfirmed, 3);
  assert.equal((await app.api("/api/staff-shifts?unconfirmed=1", { cookie: staff })).status, 403);
});

test("nhân viên quên bấm ra: quản trị viên nhập giờ rồi xác nhận, ca rời khỏi danh sách chờ", async () => {
  const [shift] = (await list("?unconfirmed=1")).filter(({ checkOutAt }) => !checkOutAt);
  const hours = { checkInAt: "2026-12-21T17:00:00+07:00", checkOutAt: "2026-12-21T22:10:00+07:00" };
  assert.equal((await change(shift.id, "completion", { completed: true })).status, 409);
  assert.equal((await change(shift.id, "attendance", hours, staff)).status, 403);
  const saved = await change(shift.id, "attendance", hours);
  assert.deepEqual([saved.status, saved.data.workedMinutes], [200, 310]);
  const confirmed = await change(shift.id, "completion", { completed: true });
  assert.deepEqual([confirmed.status, Boolean(confirmed.data.isCompleted)], [200, true]);
  assert.equal((await list("?unconfirmed=1")).some(({ id }) => id === shift.id), false);
  const [inMonth] = (await list("?month=2026-12")).filter(({ id }) => id === shift.id);
  assert.deepEqual([Boolean(inMonth.isCompleted), inMonth.workedMinutes], [true, 310]);
});

test("nhân viên tự khai giờ: vào danh sách chờ, xác nhận theo giờ khai thì mới tính công", async () => {
  const id = await addShift("2026-12-21", { start: "12:00", end: "17:00" });
  const claim = (body, cookie = staff) => app.api(`/api/staff-shifts/${id}/claim`, { method: "PUT", cookie, body });
  const hours = { checkInAt: "2026-12-21T12:05:00+07:00", checkOutAt: "2026-12-21T17:15:00+07:00", note: "Quên bấm giờ" };
  assert.equal((await claim({ ...hours, checkOutAt: "2026-12-21T11:00:00+07:00" })).status, 400);
  assert.equal((await claim({ ...hours, checkOutAt: "2026-12-22T01:00:00+07:00" })).status, 400);
  assert.equal((await claim(hours, admin)).status, 403, "không khai hộ người khác");
  const saved = await claim(hours);
  assert.deepEqual([saved.status, saved.data.workedMinutes, saved.data.claimNote], [200, null, "Quên bấm giờ"], "mới là lời khai, chưa có giờ công");
  const [mine] = (await list("?month=2026-12", staff)).filter((shift) => Number(shift.id) === id);
  assert.equal(Boolean(mine.isCompleted), false);
  assert.ok((await list("?unconfirmed=1")).some((shift) => Number(shift.id) === id));
  assert.equal((await change(id, "completion", { completed: true, source: "claim" }, staff)).status, 403);
  const confirmed = await change(id, "completion", { completed: true, source: "claim" });
  assert.deepEqual([confirmed.status, confirmed.data.workedMinutes, Boolean(confirmed.data.isCompleted)], [200, 310, true]);
  assert.equal((await claim(hours)).status, 409, "đã xác nhận thì không tự khai lại");
});
