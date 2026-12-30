// Mùa trang trí của mô hình 3D. Không dùng three, để robot và nút bấm cũng đọc được.

/** Hết ngày này (giờ Việt Nam, sau rằm tháng Giêng) thì đồ trang trí năm mới tự cất đi; bàn ghế và lối đi giữ nguyên. */
const LAST_DAY = "2027-02-21";
export const isFestive = (now = Date.now()) => now < Date.parse(`${LAST_DAY}T23:59:59+07:00`);

const NEW_YEAR = Date.parse("2027-01-01T00:00:00+07:00");
/** Lời chúc ở đầu trang chủ hiện hết ngày 3/1/2027. */
const GREETING_ENDS = Date.parse("2027-01-04T00:00:00+07:00");

/** Đã sang ngày 1/1/2027 theo giờ Hà Nội chưa. */
export const isNewYear = (now = Date.now()) => now >= NEW_YEAR;

/** Dải năm mới ở đầu trang chủ: "counting" đang đếm, "greeting" chúc mừng, "over" đã cất. */
export function newYearStage(now = Date.now()) {
  if (!isNewYear(now)) return "counting";
  return now < GREETING_ENDS ? "greeting" : "over";
}

/** Giờ, phút, giây còn lại tới 0 giờ ngày 1/1/2027 theo giờ Hà Nội. */
export function newYearClock(now = Date.now()) {
  const left = Math.max(0, Math.ceil((NEW_YEAR - now) / 1000));
  return { hours: Math.floor(left / 3600), minutes: Math.floor(left / 60) % 60, seconds: left % 60 };
}

/** Còn bao lâu nữa tới 0 giờ ngày 1/1/2027 theo giờ Hà Nội. */
export function untilNewYear(now = Date.now()) {
  const minutes = Math.ceil((NEW_YEAR - now) / 60000);
  if (minutes <= 0) return "Chúc mừng năm mới 2027";
  if (minutes >= 2880) return `Còn ${Math.floor(minutes / 1440)} ngày nữa tới 2027`;
  if (minutes >= 60) return `Còn ${Math.floor(minutes / 60)} giờ nữa tới 2027`;
  return `Còn ${minutes} phút nữa tới 2027`;
}
