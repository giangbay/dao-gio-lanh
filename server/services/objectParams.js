// Tham số của trang /admin/object: danh sách, cách kiểm tra và cách đếm bài theo tuần.
// Không đụng tới database, để kiểm thử và trang quản trị dùng chung được.
const DAY = 86_400_000;
const WEEKS = 8;

/** Danh sách tham số. Mỗi tham số đều có chỗ dùng thật trong website, ghi ở "help". */
export const OBJECT_PARAMS = [
  {
    key: "orderingEnabled", group: "Bán hàng", type: "switch", default: true,
    label: "Nhận đơn trên web",
    help: "Tắt khi quán quá đông hoặc nghỉ. Khách vẫn xem được menu, chỉ không gửi được đơn. Cùng công tắc với trang Tổng quan.",
  },
  {
    key: "reminderMinutes", group: "Bán hàng", type: "range", min: 1, max: 15, step: 1, unit: "phút", default: 3,
    label: "Nhắc đơn chưa ai nhận sau",
    help: "Đơn khách đặt trên web chờ lâu hơn chừng này mà chưa ai nhận thì máy nhân viên reo lại một lần.",
  },
  {
    key: "postsPerWeek", group: "Nội dung", type: "range", min: 0, max: 14, step: 1, unit: "bài", default: 3,
    label: "Mục tiêu bài blog mỗi tuần",
    help: "Dùng cho vòng tiến độ và biểu đồ 8 tuần ở trang này.",
  },
];

/** Kiểm tra từng tham số theo kiểu và khoảng. Trả về giá trị sạch và lỗi theo từng ô. */
export function checkParams(input) {
  const values = {};
  const errors = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return { values, errors: { _: "Dữ liệu gửi lên không hợp lệ." } };
  for (const [key, value] of Object.entries(input)) {
    const param = OBJECT_PARAMS.find((item) => item.key === key);
    if (!param) {
      errors[key] = "Không có tham số này.";
    } else if (param.type === "switch") {
      if (typeof value === "boolean") values[key] = value;
      else errors[key] = "Chỉ nhận bật hoặc tắt.";
    } else if (!Number.isInteger(value) || value < param.min || value > param.max) {
      errors[key] = `Nhập số nguyên từ ${param.min} đến ${param.max}.`;
    } else {
      values[key] = value;
    }
  }
  return { values, errors };
}

// ---- Tiến độ bài blog theo tuần (tuần bắt đầu thứ Hai, giờ Việt Nam) ----
const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
const mondayOf = (date) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

export function weeklyPosts(dates, today, weeks = WEEKS) {
  const first = addDays(mondayOf(today), -7 * (weeks - 1));
  const series = Array.from({ length: weeks }, (_, index) => ({ week: addDays(first, index * 7), posts: 0 }));
  for (const date of dates) {
    if (date < first || date > today) continue;
    series[Math.floor((Date.parse(date) - Date.parse(first)) / (7 * DAY))].posts += 1;
  }
  return series;
}
