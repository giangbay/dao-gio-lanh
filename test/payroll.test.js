// Công thức lương: giờ sau ca là tăng ca. Ca tối 17:00 đến 22:00, giờ viết theo giờ Việt Nam.
import assert from "node:assert/strict";
import { test } from "node:test";
import { countedOut, getDeviations, getOvertime, getPay, minutesIn, toMoment } from "../src/utils/payroll.js";

function shift(clockIn, clockOut, more = {}) {
  const base = { shiftDate: "2026-12-29", startTime: "17:00", endTime: "22:00", ...more };
  const at = (clock) => (clock ? toMoment(base.shiftDate, clock) : null);
  const hours = { ...base, checkInAt: at(clockIn), checkOutAt: at(clockOut) };
  return { workedMinutes: minutesIn(hours.checkInAt, countedOut(hours)), ...hours, ...more };
}
const result = (item) => [item.workedMinutes, getOvertime(item), getPay(item)];

test("đúng giờ, về sớm, vào muộn: tính giờ thật, không có tăng ca", () => {
  assert.deepEqual(result(shift("17:00", "22:00")), [300, 0, 100_000]);
  assert.deepEqual(result(shift("17:00", "20:00")), [180, 0, 60_000]);
  assert.deepEqual(result(shift("18:00", "22:00")), [240, 0, 80_000]);
});

test("làm sau giờ ca là tăng ca, kể cả khi vào muộn và tổng chưa quá 5 giờ", () => {
  assert.deepEqual(result(shift("17:00", "23:00")), [360, 60, 130_000]);
  assert.deepEqual(result(shift("18:00", "23:00")), [300, 60, 110_000]);
  assert.deepEqual(result(shift("20:00", "23:00")), [180, 60, 70_000]);
  assert.ok(getDeviations(shift("18:00", "23:00")).includes("Tăng ca 1 giờ"));
});

test("quá 5 giờ mà chưa quá giờ ca (nhập giờ vào trước ca): phần quá 5 giờ vẫn là tăng ca", () => {
  assert.deepEqual(result(shift("16:00", "22:00")), [360, 60, 130_000]);
  assert.deepEqual(result(shift("16:00", "23:00")), [420, 120, 160_000]);
  assert.deepEqual(result(shift("16:00", "21:00")), [300, 0, 100_000]);
});

test("hai ca liền nhau: phần làm trong ca sau không thành tăng ca của ca trước", () => {
  const morning = { startTime: "07:00", endTime: "12:00" };
  assert.deepEqual(result(shift("07:00", "17:00", morning)), [600, 300, 250_000], "không đăng ký ca chiều thì cả buổi chiều là tăng ca");
  const both = shift("07:00", "17:00", { ...morning, nextShiftStart: "12:00" });
  assert.deepEqual(result(both), [300, 0, 100_000]);
  assert.ok(getDeviations(both).includes("Từ 12:00 tính vào ca sau"));
  const apart = { ...morning, nextShiftStart: "17:00" };
  assert.deepEqual(result(shift("07:00", "14:00", apart)), [420, 120, 160_000], "ca sau cách một buổi thì ở lại trưa vẫn là tăng ca");
});

test("ca đã xác nhận trước khi đổi cách tính giữ nguyên tiền", () => {
  const old = { usesOldOvertime: 1 };
  assert.deepEqual(result(shift("18:00", "23:00", old)), [300, 0, 100_000]);
  assert.deepEqual(result(shift("17:00", "23:00", old)), [360, 60, 130_000]);
  assert.deepEqual(result(shift("07:00", "17:00", { ...old, startTime: "07:00", endTime: "12:00", nextShiftStart: "12:00" })), [600, 300, 250_000]);
});

test("ca xác nhận đủ ca, không có giờ bấm: 5 giờ, không tăng ca", () => {
  assert.deepEqual(result(shift(null, null, { workedMinutes: 300, isFullShift: 1 })), [300, 0, 100_000]);
});
