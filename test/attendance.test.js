// Thẻ chấm công: ca đang ở bước nào, nút nào bấm được lúc này. Giờ viết theo giờ Việt Nam.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ADMIN_NAV, isCurrent, STAFF_NAV, STAFF_TABS } from "../src/data/workNav.js";
import { addDays, attendanceDays, attendanceOf, countdown, progressOf } from "../src/utils/attendance.js";

const at = (clock, date = "2027-01-01") => new Date(`${date}T${clock}+07:00`);
const shift = (more = {}) => ({ id: 1, userId: 7, staffName: "Lan", shiftDate: "2027-01-01", startTime: "17:00", endTime: "22:00", isApproved: 1, isCompleted: 0, ...more });
const step = (clock, more, date) => { const { text, action } = attendanceOf(shift(more), at(clock, date)); return [text, action]; };

test("trước giờ thì đếm ngược, đúng giờ thì bấm được, hết ca thì thôi", () => {
  assert.deepEqual(attendanceOf(shift(), at("16:15:50")), { tone: "", text: "Chưa đến giờ", wait: 2_650_000 });
  assert.equal(countdown(2_650_000), "00:44:10");
  assert.deepEqual(step("17:00:00"), ["Đến giờ check-in", "check-in"]);
  assert.deepEqual(step("17:05:59"), ["Đến giờ check-in", "check-in"]);
  assert.deepEqual(step("17:20:00"), ["Muộn 20 phút", "check-in"]);
  assert.deepEqual(step("21:59:59"), ["Muộn 4 giờ 59 phút", "check-in"]);
  assert.deepEqual(step("22:00:00"), ["Chưa chấm công", undefined]);
});

test("ca còn xa thì không đếm ngược từng giây", () => {
  assert.equal(attendanceOf(shift({ shiftDate: "2027-01-02" }), at("12:00:00")).wait, undefined);
});

test("chưa duyệt thì không check-in được; đã check-in thì chỉ check-out được trong ngày", () => {
  assert.deepEqual(step("18:00:00", { isApproved: 0 }), ["Chờ duyệt lịch", undefined]);
  const working = { checkInAt: at("17:03:00").toISOString() };
  assert.deepEqual(step("18:00:00", working), ["Đang làm", "check-out"]);
  assert.deepEqual(step("23:59:59", working), ["Đang làm", "check-out"]);
  assert.deepEqual(step("00:00:00", working, "2027-01-02"), ["Quên check-out", undefined]);
  assert.deepEqual(step("22:10:00", { ...working, checkOutAt: at("22:05:00").toISOString() }), ["Chờ xác nhận công", undefined]);
  assert.deepEqual(step("22:10:00", { isCompleted: 1 }), ["Đã tính công", undefined]);
  assert.equal(progressOf(shift(), at("19:30:00")), 50);
});

test("hiện hôm nay và hai ngày tới, kể cả khi sang tháng; nhân viên chỉ thấy ca của mình", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  const shifts = [
    shift({ id: 1, shiftDate: "2026-12-31" }), shift({ id: 2 }), shift({ id: 3, startTime: "07:00", endTime: "12:00", userId: 9, staffName: "Huy" }),
    shift({ id: 4, shiftDate: "2027-01-02" }), shift({ id: 5, shiftDate: "2027-01-03" }),
  ];
  const ids = (options) => attendanceDays(shifts, options).map((day) => day.shifts.map(({ id }) => id));
  // 0 giờ 30 ngày 31/12 ở Việt Nam vẫn là ngày 30 theo giờ quốc tế.
  assert.deepEqual(ids({ now: at("00:30:00", "2026-12-31") }), [[1], [3, 2], [4]]);
  assert.deepEqual(ids({ now: at("09:00:00"), userId: "7" }), [[2], [4], [5]]);
});

test("điều hướng: mỗi lúc chỉ một mục sáng, điện thoại của nhân viên có nút Chấm công", () => {
  for (const nav of [ADMIN_NAV, STAFF_NAV]) {
    const links = nav.flatMap((group) => group.links);
    for (const hash of ["", "#cham-cong", "#bang-cong"]) assert.equal(links.filter((link) => isCurrent(link, "/shifts", hash)).length, 1, hash);
  }
  assert.ok(STAFF_TABS.includes("/shifts#cham-cong"));
  for (const to of STAFF_TABS) assert.ok(STAFF_NAV[0].links.some((link) => link.to === to), to);
});
