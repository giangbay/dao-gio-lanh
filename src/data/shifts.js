/** Các tuần trên Lịch ca, theo thứ tự hiện ra. Giao diện và máy chủ cùng đọc danh sách này. */
export const SCHEDULE_WEEKS = ["Tuần trước", "Tuần này", "Tuần sau", "2 tuần nữa"];
/** Vị trí của tuần này trong danh sách trên: trang mở ở đây, các tuần đứng trước chỉ để xem lại. */
export const THIS_WEEK = SCHEDULE_WEEKS.indexOf("Tuần này");
/** Đăng ký trước được mấy tuần sau tuần này. */
export const WEEKS_AHEAD = SCHEDULE_WEEKS.length - 1 - THIS_WEEK;
