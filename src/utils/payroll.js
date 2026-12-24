// Công thức lương tạm tính: 5 giờ đầu của ca 20.000đ/giờ, phần vượt 30.000đ/giờ.
const STANDARD_MINUTES = 5 * 60;
const OFFSET = "+07:00";

export const getMinutes = (shift) => Math.max(0, Number(shift.workedMinutes) || 0);

export function getPay(minutes) {
  const standard = Math.min(minutes, STANDARD_MINUTES);
  return Math.round((standard / 60) * 20_000 + ((minutes - standard) / 60) * 30_000);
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

/** Chỗ lệch đáng xem lại trước khi xác nhận: vào muộn, về sớm hay ở lại lâu quá 10 phút. */
export function getDeviations({ shiftDate, startTime, endTime, checkInAt, checkOutAt }) {
  const late = checkInAt ? minutesBetween(toMoment(shiftDate, startTime), checkInAt) : 0;
  const stayed = checkOutAt ? minutesBetween(toMoment(shiftDate, endTime), checkOutAt) : 0;
  return [
    late > 10 && `Vào muộn ${formatDuration(late)}`,
    stayed > 10 && `Ra sau giờ ${formatDuration(stayed)}`,
    stayed < -10 && `Về sớm ${formatDuration(-stayed)}`,
  ].filter(Boolean);
}
