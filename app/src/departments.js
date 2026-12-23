/** Vai trò và phòng ban của tài khoản. Thêm phòng ban mới thì thêm một dòng ở đây. */
export const ROLES = {
  customer: { label: "Khách hàng", note: "Đặt món, chấm món, xem đơn của mình" },
  staff: { label: "Nhân viên", note: "Thêm quyền xem đơn, tạo đơn, đăng ký ca và khai giờ làm" },
  admin: { label: "Quản trị viên", note: "Toàn quyền: giá, lương, tài khoản, nội dung" },
};

/** Vai trò mà quản trị viên cấp được ngay trên web. Quyền quản trị viên thì không cấp ở đây, để tránh bấm nhầm. */
export const GRANTABLE_ROLES = ["customer", "staff"];

/** Phòng ban mới chỉ là nhãn để sắp xếp nhân sự, chưa đổi quyền xem hay sửa. */
export const DEPARTMENTS = {
  "pha-che": "Pha chế",
  "phuc-vu": "Phục vụ",
  bep: "Bếp",
  "truyen-thong": "Truyền thông",
  "ke-toan": "Kế toán",
  "van-hanh": "Vận hành",
};
