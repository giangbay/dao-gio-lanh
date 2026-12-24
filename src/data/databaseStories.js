/** Sơ đồ database giải thích bằng ví dụ. Tên và con số trong ví dụ là minh hoạ, không phải dữ liệu thật của quán.
 *  test/object.test.js kiểm tra bảng và cột nhắc ở đây có thật trong MySQL. */

/** Tên dễ hiểu của từng bảng, xếp theo cột trên sơ đồ. Bảng mới chưa có ở đây vẫn hiện trong nhóm "Khác". */
export const TABLE_GROUPS = [
  { column: 1, name: "Nhân sự", tone: "staff", tables: { staff_shifts: "Ca làm", staff_shift_history: "Ai sửa ca" } },
  {
    column: 1, name: "Website", tone: "site",
    tables: { site_visitors: "Khách ghé web", site_visitor_days: "Ngày khách ghé", site_page_views: "Lượt xem trang", cms_items: "Bài viết", settings: "Cài đặt", locations: "Địa chỉ quán" },
  },
  {
    column: 2, name: "Tài khoản", tone: "account",
    tables: { users: "Tài khoản", sessions: "Đang đăng nhập", password_resets: "Quên mật khẩu", account_changes: "Ai đổi vai trò", push_subscriptions: "Máy nhận thông báo" },
  },
  {
    column: 3, name: "Bán hàng", tone: "sale",
    tables: { orders: "Đơn hàng", order_items: "Món trong đơn", order_payments: "Tiền đã nhận", order_changes: "Ai sửa đơn", menu_items: "Món trong menu" },
  },
  { column: 3, name: "Khách góp ý", tone: "talk", tables: { menu_reviews: "Chấm điểm món", posts: "Bài cộng đồng", comments: "Bình luận" } },
];

// row: vài cột của một dòng ví dụ. pair: cột nào mang con số nối, cùng chữ cái là cùng một con số.
// copies: dữ liệu được chép từ bảng đầu sang bảng sau, không phải mối nối.
export const STORIES = [
  {
    id: "dat-mon", icon: "receipt", title: "Khách đặt món", lead: "Lan gọi 2 ly cà phê muối trên điện thoại.", copies: ["menu_items", "order_items"],
    steps: [
      { table: "menu_items", row: { name: "Cà phê muối", price: "35.000", status: "active" }, text: "Web đọc tên và giá món ở đây. Món báo hết thì status đổi thành soldout và nút đặt biến mất." },
      { table: "orders", row: { id: "128", customer_name: "Lan", total: "70.000", status: "pending" }, pair: { id: "a" }, text: "Lan bấm gửi, một dòng mới ra đời và nhận số 128." },
      { table: "order_items", row: { order_id: "128", item_name: "Cà phê muối", quantity: "2", unit_price: "35.000" }, pair: { order_id: "a" }, text: "Mỗi món là một dòng. order_id 128 nghĩa là món này của đơn 128. Giá được chép lại, nên sau này tăng giá thì đơn cũ không đổi." },
    ],
  },
  {
    id: "thu-tien", icon: "cash", title: "Thu tiền", lead: "Hiền nhận 70.000đ tiền mặt cho đơn 128.",
    steps: [
      { table: "orders", row: { id: "128", total: "70.000", status: "preparing" }, pair: { id: "a" }, text: "Đơn 128 cần thu 70.000đ." },
      { table: "order_payments", row: { order_id: "128", amount: "70.000", method: "cash", actor_id: "7" }, pair: { order_id: "a", actor_id: "b" }, text: "Bấm “Xác nhận đã nhận” thì thêm một dòng. Cộng các dòng có order_id 128 là biết đơn đã trả đủ chưa. Trả lại tiền thì thêm một dòng số âm." },
      { table: "users", row: { id: "7", name: "Hiền", role: "staff" }, pair: { id: "b" }, text: "actor_id 7 chỉ về tài khoản số 7, nên luôn biết ai là người nhận tiền." },
    ],
  },
  {
    id: "ca-lam", icon: "calendar", title: "Nhân viên đi làm", lead: "Hiền làm ca sáng, quên bấm giờ nên tự khai.",
    steps: [
      { table: "users", row: { id: "7", name: "Hiền", role: "staff" }, pair: { id: "a" }, text: "Hiền là tài khoản số 7, vai trò nhân viên." },
      { table: "staff_shifts", row: { user_id: "7", shift_date: "24/12", start_time: "07:00", claimed_out_at: "12:05", is_completed: "0" }, pair: { user_id: "a" }, text: "Ca này của người số 7. is_completed đang là 0, nghĩa là chưa tính lương. Quản trị viên xác nhận thì thành 1." },
      { table: "staff_shift_history", row: { staff_name: "Hiền", action: "approved", actor_name: "Giang" }, text: "Mỗi lần xếp, duyệt hay huỷ ca đều để lại một dòng, xem lại được ai đã làm." },
    ],
  },
  {
    id: "cham-mon", icon: "feedback", title: "Khách chấm món", lead: "Lan cho cà phê muối 5 sao.",
    steps: [
      { table: "users", row: { id: "41", name: "Lan", role: "customer" }, pair: { id: "a" }, text: "Người chấm là tài khoản số 41." },
      { table: "menu_reviews", row: { user_id: "41", menu_item_id: "12", rating: "5", content: "Thơm, vừa vị" }, pair: { user_id: "a", menu_item_id: "b" }, text: "Dòng này nối hai bảng: ai chấm (41) và chấm món nào (12). Mỗi người chỉ chấm một món một lần." },
      { table: "menu_items", row: { id: "12", name: "Cà phê muối" }, pair: { id: "b" }, text: "Trang món số 12 gom mọi dòng có menu_item_id 12 để tính điểm trung bình." },
    ],
  },
  {
    id: "luot-khach", icon: "analytics", title: "Đếm khách mới, cũ", lead: "Lan mở web hôm 20, rồi quay lại hôm 24.",
    steps: [
      { table: "site_visitors", row: { visitor: "9f3a…", first_date: "20/12", last_date: "24/12", user_id: "41" }, pair: { visitor: "a", user_id: "b" }, text: "Lần đầu mở web, trình duyệt nhận một mã ngẫu nhiên. first_date là ngày đầu tiên ghé." },
      { table: "site_visitor_days", row: { visitor: "9f3a…", view_date: "24/12", views: "6" }, pair: { visitor: "a" }, text: "Mỗi ngày ghé là một dòng. Ngày 24 muộn hơn first_date nên Lan là khách quay lại." },
      { table: "users", row: { id: "41", name: "Lan" }, pair: { id: "b" }, text: "Lan có đăng nhập nên báo cáo hiện được tên. Khách không đăng nhập thì chỉ là một mã." },
    ],
  },
  {
    id: "bao-don", icon: "bell", title: "Báo đơn mới", lead: "Đơn 128 tới, điện thoại của Hiền rung.",
    steps: [
      { table: "orders", row: { id: "128", status: "pending" }, text: "Có đơn mới đang chờ." },
      { table: "users", row: { id: "7", name: "Hiền", role: "staff" }, pair: { id: "a" }, text: "Máy chủ tìm những tài khoản là nhân viên hoặc quản trị viên." },
      { table: "push_subscriptions", row: { user_id: "7", endpoint_hash: "c41e…" }, pair: { user_id: "a" }, text: "Đây là địa chỉ điện thoại của người số 7. Hiền thôi làm nhân viên thì dòng này bị xoá, máy không rung nữa." },
    ],
  },
  {
    id: "cong-dong", icon: "chat", title: "Bảng tin cộng đồng", lead: "Minh bình luận dưới bài của Lan.",
    steps: [
      { table: "users", row: { id: "41", name: "Lan" }, pair: { id: "a" }, text: "Lan là tài khoản số 41." },
      { table: "posts", row: { id: "15", user_id: "41", content: "Hôm nay quán đông" }, pair: { id: "b", user_id: "a" }, text: "Bài số 15 do người số 41 viết." },
      { table: "comments", row: { post_id: "15", name: "Minh", message: "Mai mình ghé" }, pair: { post_id: "b" }, text: "post_id 15 nghĩa là bình luận này nằm dưới bài 15. Xoá bài thì bình luận đi theo." },
    ],
  },
];
