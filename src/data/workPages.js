/** Các trang làm việc của nhân viên và quản trị viên, dùng khung riêng thay cho đầu trang của khách. */
export const WORK_PAGES = /^\/(admin|shifts|orders|payroll)(\/|$)/;
/** Trang chiếm trọn màn hình, không có đầu trang hay chân trang: gọi món trên máy tính bảng, hoá đơn, tờ thực đơn mở từ mã trên bàn. */
export const BARE_PAGES = /^\/(dat-mon|hoa-don|tai-ban)(\/|$)/;
export const isWorker = (user) => ["staff", "admin"].includes(user?.role);
export const usesWorkShell = (pathname, user) =>
  WORK_PAGES.test(pathname) || (pathname === "/chat" && isWorker(user));
