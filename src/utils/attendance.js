// Một ca đang ở bước chấm công nào. Máy chủ vẫn là nơi quyết định cho bấm hay không (check-in, check-out trong server/index.js).
import { formatDuration, toMoment } from "./payroll.js";

const DATE = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
export const vietnamDay = (now = new Date()) => DATE.format(now);
export const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Trang chấm công hiện hôm nay và hai ngày tới. */
export const DAYS_SHOWN = 3;
const LATE_AFTER = 5; // phút
const COUNTS_DOWN_WITHIN = 12 * 3_600_000;

const momentsOf = ({ shiftDate, startTime, endTime }) => [startTime, endTime].map((time) => Date.parse(toMoment(shiftDate, time)));

/**
 * @returns {{ tone: string, text: string, action?: "check-in" | "check-out", wait?: number }}
 * action: nút bấm được ngay lúc này. wait: còn bao nhiêu mili giây thì nút Check-in mở, chỉ có khi sắp tới giờ.
 */
export function attendanceOf(shift, now = new Date()) {
  const [start, end] = momentsOf(shift);
  const at = now.getTime();
  if (shift.isCompleted) return { tone: "done", text: "Đã tính công" };
  if (shift.claimedInAt) return { tone: "wait", text: "Đã khai giờ, chờ xác nhận" };
  if (shift.checkOutAt) return { tone: "wait", text: "Chờ xác nhận công" };
  if (shift.checkInAt) {
    return shift.shiftDate === vietnamDay(now) ? { tone: "live", text: "Đang làm", action: "check-out" } : { tone: "miss", text: "Quên check-out" };
  }
  if (!shift.isApproved) return { tone: "wait", text: "Chờ duyệt lịch" };
  if (at >= end) return { tone: "miss", text: "Chưa chấm công" };
  if (at < start) return { tone: "", text: "Chưa đến giờ", ...(start - at <= COUNTS_DOWN_WITHIN ? { wait: start - at } : {}) };
  const late = Math.floor((at - start) / 60_000);
  return late > LATE_AFTER ? { tone: "miss", text: `Muộn ${formatDuration(late)}`, action: "check-in" } : { tone: "ready", text: "Đến giờ check-in", action: "check-in" };
}

/** Ca đã đi được bao nhiêu phần trăm. */
export function progressOf(shift, now = new Date()) {
  const [start, end] = momentsOf(shift);
  return Math.round(Math.max(0, Math.min(1, (now.getTime() - start) / (end - start))) * 100);
}

/** "00:44:10" */
export function countdown(milliseconds) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60].map((part) => String(part).padStart(2, "0")).join(":");
}

/** Các ca cần hiện, gom theo ngày. Nhân viên chỉ thấy ca của mình. */
export function attendanceDays(shifts, { now = new Date(), userId = null } = {}) {
  const today = vietnamDay(now);
  return Array.from({ length: DAYS_SHOWN }, (_, index) => addDays(today, index)).map((date, index) => ({
    date,
    index,
    shifts: shifts
      .filter((shift) => shift.shiftDate === date && (userId === null || String(shift.userId) === String(userId)))
      .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.staffName.localeCompare(b.staffName, "vi")),
  }));
}
