/** Các trang làm việc của nhân viên và quản trị viên, dùng khung riêng thay cho đầu trang của khách. */
export const WORK_PAGES = /^\/(admin|shifts|orders|payroll)(\/|$)/;
export const isWorker = (user) => ["staff", "admin"].includes(user?.role);
export const usesWorkShell = (pathname, user) =>
  WORK_PAGES.test(pathname) || (pathname === "/chat" && isWorker(user));
