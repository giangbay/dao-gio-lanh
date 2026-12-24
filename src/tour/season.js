// Mùa trang trí của mô hình 3D. Không dùng three, để robot và nút bấm cũng đọc được.

/** Hết ngày này (giờ Việt Nam, sau rằm tháng Giêng) thì đồ trang trí năm mới tự cất đi; bàn ghế và lối đi giữ nguyên. */
const LAST_DAY = "2027-02-21";
export const isFestive = (now = Date.now()) => now < Date.parse(`${LAST_DAY}T23:59:59+07:00`);

/** Đã sang ngày 1/1/2027 theo giờ Hà Nội chưa. */
export const isNewYear = (now = Date.now()) => now >= Date.parse("2027-01-01T00:00:00+07:00");

/** Còn bao lâu nữa tới 0 giờ ngày 1/1/2027 theo giờ Hà Nội. */
export function untilNewYear(now = Date.now()) {
  const minutes = Math.ceil((Date.parse("2027-01-01T00:00:00+07:00") - now) / 60000);
  if (minutes <= 0) return "Chúc mừng năm mới 2027";
  if (minutes >= 2880) return `Còn ${Math.floor(minutes / 1440)} ngày nữa tới 2027`;
  if (minutes >= 60) return `Còn ${Math.floor(minutes / 60)} giờ nữa tới 2027`;
  return `Còn ${minutes} phút nữa tới 2027`;
}
