// Phần đổi theo ngày ở trang chủ: cả máy chủ và trình duyệt đều tính theo ngày ở Hà Nội, nên ra cùng một kết quả.
const HANOI = 7 * 3_600_000;
const DAY = 86_400_000;
const WEEKDAYS = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];

/** Số thứ tự của ngày: mỗi ngày tăng một, dùng để chọn lần lượt trong một danh sách. */
export const dayNumber = (now = Date.now()) => Math.floor((now + HANOI) / DAY);

export function dayLabel(now = Date.now()) {
  const date = new Date(now + HANOI);
  return `${WEEKDAYS[date.getUTCDay()]}, ${date.getUTCDate()}/${date.getUTCMonth() + 1}`;
}

/** Phần tử của hôm nay; ngày mai là phần tử kế, hết danh sách thì quay lại đầu. */
export const todaysPick = (list, now) => list[dayNumber(now) % list.length];

/** Buổi trong ngày ở Hà Nội, để trời ngoài phố và ngoài ban công đổi theo giờ thật. */
export function partOfDay(now = Date.now()) {
  const hour = new Date(now + HANOI).getUTCHours();
  if (hour >= 5 && hour < 10) return "morning";
  if (hour >= 10 && hour < 16) return "noon";
  if (hour >= 16 && hour < 18) return "evening";
  return "night";
}
