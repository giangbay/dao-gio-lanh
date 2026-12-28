// Công thức lương tạm tính: 20.000đ/giờ, giờ tăng ca 30.000đ/giờ.
// Tăng ca là giờ làm sau giờ kết thúc ca (kể cả hôm vào muộn), hoặc phần quá 5 giờ của một ca.
const STANDARD_MINUTES = 5 * 60;
const OFFSET = "+07:00";

export const getMinutes = (shift) => Math.max(0, Number(shift.workedMinutes) || 0);

/**
 * Giờ ra được tính cho ca này. Ai làm hai ca liền mà chỉ bấm ra ở ca đầu thì phần sau thuộc về ca sau, không tính là tăng ca của ca đầu.
 * Máy chủ tính workedMinutes theo đúng quy tắc này (WORKED_MINUTES trong server/index.js).
 */
export function countedOut(shift, outAt = shift.checkOutAt) {
  if (!outAt || !shift.nextShiftStart || shift.usesOldOvertime) return outAt;
  const next = toMoment(shift.shiftDate, shift.nextShiftStart);
  return new Date(outAt) > new Date(next) ? next : outAt;
}

/**
 * Giờ vào được tính cho ca này: phần ca trước làm lố sang giờ của ca này (previousOut) cộng vào đây, giá thường, nên không mất phút nào.
 * Ra ca trước rồi vào ngay trong vòng một phút thì coi là làm liền. Máy chủ cũng tính như vậy (COUNTED_IN trong server/index.js).
 */
export function countedIn(shift, inAt = shift.checkInAt) {
  if (!inAt || !shift.previousOut) return inAt;
  const start = toMoment(shift.shiftDate, shift.startTime);
  const [begin, entered, left] = [start, inAt, shift.previousOut].map((moment) => new Date(moment).getTime());
  if (entered <= begin) return inAt;
  return left > entered - 60_000 ? start : new Date(entered - (left - begin)).toISOString();
}

/** Số phút tăng ca trong số phút đã làm. Ca xác nhận trước khi đổi cách tính (usesOldOvertime) thì giữ cách cũ: chỉ tính phần quá 5 giờ. */
export function getOvertime(shift, minutes = getMinutes(shift), outAt = shift.checkOutAt) {
  const beyond = Math.max(0, minutes - STANDARD_MINUTES);
  if (!outAt || shift.usesOldOvertime) return beyond;
  const after = Math.floor((new Date(countedOut(shift, outAt)) - new Date(toMoment(shift.shiftDate, shift.endTime))) / 60_000);
  return Math.max(beyond, Math.min(minutes, Math.max(0, after)));
}

export function getPay(shift, minutes = getMinutes(shift), outAt = shift.checkOutAt) {
  const overtime = getOvertime(shift, minutes, outAt);
  return Math.round(((minutes - overtime) / 60) * 20_000 + (overtime / 60) * 30_000);
}

export function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 && `${hours} giờ`, (rest > 0 || hours === 0) && `${rest} phút`].filter(Boolean).join(" ");
}

/** Bây giờ theo đồng hồ Việt Nam, kể cả khi máy đang để múi giờ khác. */
export const vietnamNow = () => new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));

/** Số phút giữa hai thời điểm, dùng cho giờ nhân viên khai. */
export const minutesIn = (from, to) => (from && to ? Math.max(0, Math.round((new Date(to) - new Date(from)) / 60_000)) : 0);

const CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });
/** "17:05" theo giờ Việt Nam, hoặc chuỗi rỗng khi chưa có. */
export const toClock = (moment) => (moment ? CLOCK.format(new Date(moment)) : "");
/** Giờ trong ngày của ca, dạng máy chủ đọc được. */
export const toMoment = (shiftDate, clock) => `${shiftDate}T${clock}:00${OFFSET}`;

const minutesBetween = (from, to) => Math.round((new Date(to) - new Date(from)) / 60_000);

/** Chỗ lệch đáng xem lại trước khi xác nhận: vào muộn, về sớm, tăng ca hay ở lại lâu quá 10 phút. */
export function getDeviations(shift) {
  const { shiftDate, startTime, endTime, checkInAt, checkOutAt, nextShiftStart, previousOut } = shift;
  const overtime = getOvertime(shift);
  const late = checkInAt ? minutesBetween(toMoment(shiftDate, startTime), countedIn(shift)) : 0;
  const carried = checkInAt ? minutesBetween(countedIn(shift), checkInAt) : 0;
  const stayed = checkOutAt ? minutesBetween(toMoment(shiftDate, endTime), checkOutAt) : 0;
  return [
    carried > 0 && `Cộng ${formatDuration(carried)} từ ca trước`,
    !checkInAt && previousOut && `Ca trước làm tới ${toClock(previousOut)}`,
    late > 10 && `Vào muộn ${formatDuration(late)}`,
    overtime > 10 ? `Tăng ca ${formatDuration(overtime)}` : stayed > 10 && `Ra sau giờ ${formatDuration(stayed)}`,
    countedOut(shift) !== checkOutAt && `Từ ${nextShiftStart} tính vào ca sau`,
    stayed < -10 && `Về sớm ${formatDuration(-stayed)}`,
  ].filter(Boolean);
}
