import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { countedIn, countedOut, getDeviations, getOvertime, getPay, minutesIn } from "../src/utils/payroll.js";
import { startApp } from "./helpers.js";

// Giờ giả: 12:00 trưa thứ Ba 22/12/2026. Tuần trước là 14/12 đến 20/12, tuần này 21/12 đến 27/12, hai tuần sau đó là 28/12 đến 10/01.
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

test("đăng ký được tới hết 2 tuần nữa, không đăng ký được ngày đã qua hay xa hơn nữa", async () => {
  assert.equal((await register("2026-12-28")).status, 201);
  assert.equal((await register("2027-01-10", "17:00", "22:00")).status, 201);
  const tooFar = await register("2027-01-11");
  assert.equal(tooFar.status, 400);
  assert.match(tooFar.data.error, /từ hôm nay tới 2 tuần nữa/);
  assert.equal((await register("2026-12-21")).status, 400);
  assert.equal((await register("2026-12-18")).status, 400, "tuần trước nhân viên chỉ xem lại");
});

test("lịch hiện đủ từ thứ Hai tuần trước tới Chủ nhật của 2 tuần nữa", async () => {
  await addShift("2026-12-13");
  await addShift("2026-12-14");
  await addShift("2026-12-21");
  const dates = (await list()).map(({ shiftDate }) => shiftDate);
  assert.deepEqual(dates, ["2026-12-14", "2026-12-21", "2026-12-28", "2027-01-10"]);
});

test("quản trị viên xếp được ca đã qua từ tuần trước cho nhân viên, xa hơn thì không", async () => {
  const assign = (shiftDate) => app.api("/api/staff-shifts", { method: "POST", cookie: admin, body: { shiftDate, startTime: "12:00", endTime: "17:00", userId: Number(staffId) } });
  assert.equal((await assign("2026-12-14")).status, 201);
  const tooOld = await assign("2026-12-13");
  assert.equal(tooOld.status, 400);
  assert.match(tooOld.data.error, /từ tuần trước tới 2 tuần nữa/);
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
  await app.query("DELETE FROM staff_shifts"); // ca tối 21/12 của bài trước mà còn thì 15 phút làm lố sẽ sang ca đó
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

test("ca không chấm công: quản trị viên xác nhận đã đi làm thì tính đủ 5 giờ mỗi ca, bỏ xác nhận thì về như cũ", async () => {
  await app.query("DELETE FROM staff_shifts");
  const morning = await addShift("2026-12-21", { start: "07:00", end: "12:00" });
  const evening = await addShift("2026-12-21", { approved: 0 });
  const confirm = (id, body = { completed: true, source: "full-shift" }, cookie = admin) => change(id, "completion", body, cookie);
  const inMonth = async (id) => (await list("?month=2026-12")).find((shift) => Number(shift.id) === id);

  assert.equal((await confirm(morning, undefined, staff)).status, 403, "nhân viên không tự xác nhận được");
  assert.equal((await confirm(morning)).status, 200);
  const saved = await confirm(evening);
  assert.deepEqual([saved.status, saved.data.workedMinutes, saved.data.checkInAt, Boolean(saved.data.isApproved)], [200, 300, null, true], "duyệt luôn lịch, không bịa giờ vào");
  assert.deepEqual([(await inMonth(morning)).workedMinutes, (await inMonth(evening)).workedMinutes], [300, 300], "hai ca một ngày là hai lần 5 giờ");

  const undone = await confirm(morning, { completed: false });
  assert.deepEqual([undone.data.workedMinutes, Boolean(undone.data.isCompleted), Boolean(undone.data.isFullShift)], [null, false, false]);

  const hours = { checkInAt: "2026-12-21T17:00:00+07:00", checkOutAt: "2026-12-21T20:00:00+07:00" };
  await change(evening, "attendance", hours);
  const edited = await inMonth(evening);
  assert.deepEqual([edited.workedMinutes, Boolean(edited.isCompleted), Boolean(edited.isFullShift)], [180, true, false], "sửa giờ tay thì theo giờ đã sửa");
  assert.equal((await confirm(evening)).status, 409, "đã có giờ thì không tính đủ ca");
});

test("ca chưa kết thúc thì chưa xác nhận đủ ca được", async () => {
  const later = await addShift("2026-12-22", { start: "12:00", end: "17:00" });
  assert.equal((await change(later, "completion", { completed: true, source: "full-shift" })).status, 409);
});

test("hai ca liền nhau mà chỉ bấm ra ở ca đầu: mỗi giờ chỉ tính cho một ca; ca đã chốt trước đây giữ nguyên", async () => {
  await app.query("DELETE FROM staff_shifts");
  const morning = await addShift("2026-12-21", { start: "07:00", end: "12:00", checkIn: "07:00", checkOut: "17:00" });
  const minutes = async () => {
    const shift = (await list("?month=2026-12")).find(({ id }) => Number(id) === morning);
    return [shift.workedMinutes, shift.nextShiftStart];
  };
  assert.deepEqual(await minutes(), [600, null]);
  const afternoon = await addShift("2026-12-21", { start: "12:00", end: "17:00", approved: 0 });
  assert.deepEqual(await minutes(), [600, null], "ca chưa duyệt thì chưa tính");
  await change(afternoon, "completion", { completed: true, source: "full-shift" });
  assert.deepEqual(await minutes(), [300, "12:00"]);
  await app.query("UPDATE staff_shifts SET uses_old_overtime = 1 WHERE id = ?", [morning]);
  assert.deepEqual(await minutes(), [600, "12:00"]);
});

test("hai ca liền nhau, ra ca trước muộn: phần làm lố cộng vào ca sau, giá thường, không mất phút nào", async () => {
  const days = async (first, second) => {
    await app.query("DELETE FROM staff_shifts");
    await addShift("2026-12-21", { start: "12:00", end: "17:00", completed: 1, ...first });
    await addShift("2026-12-21", { completed: 1, ...second });
    const shifts = await list("?month=2026-12");
    for (const shift of shifts.filter(({ checkInAt }) => checkInAt)) assert.equal(minutesIn(countedIn(shift), countedOut(shift)), Number(shift.workedMinutes), "giao diện và máy chủ tính như nhau");
    return shifts.map((shift) => [shift.workedMinutes, getOvertime(shift), getPay(shift)]);
  };
  assert.deepEqual(await days({ checkIn: "12:00", checkOut: "17:15" }, { checkIn: "17:15", checkOut: "22:00" }), [[300, 0, 100_000], [300, 0, 100_000]]);
  const [, next] = await list("?month=2026-12");
  assert.deepEqual(getDeviations(next), ["Cộng 15 phút từ ca trước"], "không báo vào muộn");

  assert.deepEqual(await days({ checkIn: "12:00", checkOut: "17:15" }, { checkIn: "18:00", checkOut: "22:00" }), [[300, 0, 100_000], [255, 0, 85_000]], "nghỉ 45 phút giữa hai ca thì không tính 45 phút đó");
  assert.deepEqual(await days({ checkIn: "12:00", checkOut: "17:15" }, { checkIn: "17:05", checkOut: "22:30" }), [[300, 0, 100_000], [330, 30, 115_000]], "vào ca sau trước khi ra ca trước thì không tính trùng");
  assert.deepEqual(await days({ checkIn: "12:00", checkOut: "17:00" }, { checkIn: "17:15", checkOut: "22:00" }), [[300, 0, 100_000], [285, 0, 95_000]], "ca trước ra đúng giờ thì vào muộn vẫn là vào muộn");
  assert.deepEqual(await days({ checkIn: "12:00", checkOut: "17:15" }, { approved: 0, completed: 0 }), [[315, 15, 107_500], [null, 0, 0]], "ca sau chưa duyệt thì vẫn là tăng ca");

  await days({ checkIn: "12:00", checkOut: "17:15" }, { checkIn: "17:15", checkOut: "22:00" });
  await app.query("UPDATE staff_shifts SET check_out_at = '2026-12-21 10:15:20' WHERE start_time = '12:00'");
  await app.query("UPDATE staff_shifts SET check_in_at = '2026-12-21 10:16:05' WHERE start_time = '17:00'");
  assert.deepEqual((await list("?month=2026-12")).map(({ workedMinutes }) => workedMinutes), [300, 300], "bấm ra rồi bấm vào mất vài giây cũng không mất phút");

  await app.query("UPDATE staff_shifts SET uses_old_overtime = 1");
  assert.deepEqual((await list("?month=2026-12")).map(({ workedMinutes }) => workedMinutes), [315, 283], "ca đã chốt trước đây giữ nguyên");
});

test("khi nâng cấp, chỉ ca đã xác nhận mới giữ cách tính tăng ca cũ", async () => {
  await app.query("DELETE FROM staff_shifts");
  const settled = await addShift("2026-12-18", { checkIn: "18:00", checkOut: "23:00", completed: 1 });
  const waiting = await addShift("2026-12-19", { checkIn: "18:00", checkOut: "23:00" });
  await app.query("ALTER TABLE staff_shifts DROP COLUMN uses_old_overtime");
  const upgraded = await startApp({ database: app.database, dataDir: app.dataDir, keep: true });
  try {
    const rows = await app.query("SELECT id, uses_old_overtime AS old FROM staff_shifts ORDER BY id");
    assert.deepEqual(rows.map(({ id, old }) => [Number(id), Number(old)]), [[settled, 1], [waiting, 0]]);
  } finally {
    await upgraded.stop();
  }
});
