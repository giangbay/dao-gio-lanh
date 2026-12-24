// Trang "Tham số & database" (/admin/object): tham số chỉnh trực quan và sơ đồ MySQL đọc thẳng từ information_schema.
import express from "express";
import { requireAdmin, requireAuth } from "../auth.js";
import { vietnamDate } from "../lib/clock.js";
import { publicPosts } from "../content/posts.js";
import { many, one } from "../database.js";
import { asyncRoute, userError } from "../lib/http.js";
import { checkParams, OBJECT_PARAMS, weeklyPosts } from "../services/objectParams.js";
import { getOrderingState, getSetting, setSetting } from "../services/settings.js";

const KEY = "object"; // tên dòng trong bảng settings
const EXACT_COUNT_LIMIT = 200_000; // bảng lớn hơn thì dùng số ước tính, tránh quét cả bảng

/** Đọc tham số đã lưu, thiếu thì lấy mặc định. Dùng chung cho chỗ khác của máy chủ (nhắc đơn). */
export async function readObjectParams() {
  const saved = await getSetting(KEY, {});
  const { enabled } = await getOrderingState();
  const values = {};
  for (const param of OBJECT_PARAMS) {
    values[param.key] = param.key === "orderingEnabled" ? enabled : (saved?.[param.key] ?? param.default);
  }
  return values;
}

async function paramsPayload() {
  const values = await readObjectParams();
  const row = await one("SELECT updated_at AS updatedAt FROM settings WHERE name = ?", [KEY]);
  const today = vietnamDate();
  const weeks = weeklyPosts(publicPosts().map((post) => post.date), today);
  return {
    params: OBJECT_PARAMS.map((param) => ({ ...param, value: values[param.key] })),
    updatedAt: row?.updatedAt ?? null,
    content: { today, target: values.postsPerWeek, weeks },
  };
}

// ---- Sơ đồ database ----
// Chú thích cho từng bảng và chỉ mục: chỉ mục dùng ở đâu thì mới biết nó có đáng giữ không.
const TABLE_NOTE = {
  settings: "Cài đặt của website, mỗi cài đặt một dòng JSON (gồm tham số ở trang này).",
  menu_items: "Món trong menu: giá, ảnh, nhóm, trạng thái còn hay hết.",
  menu_reviews: "Khách chấm điểm và nhận xét từng món.",
  users: "Tài khoản khách, nhân viên và quản trị viên.",
  sessions: "Phiên đăng nhập đang mở.",
  password_resets: "Mã đặt lại mật khẩu gửi qua thư.",
  staff_shifts: "Ca làm của nhân viên, giờ vào ra và tăng ca.",
  staff_shift_history: "Lịch sử sửa ca: ai sửa, sửa gì.",
  posts: "Bảng tin cộng đồng ở trang Cộng đồng.",
  comments: "Bình luận dưới bảng tin cộng đồng.",
  cms_items: "Bài soạn trong trang quản trị, quyết định duyệt bài, số liệu theo tuần.",
  site_page_views: "Lượt xem mỗi trang mỗi ngày (không lưu thông tin người xem).",
  orders: "Đơn hàng từ web và tại quầy.",
  order_items: "Món trong từng đơn, giữ giá lúc đặt.",
  order_changes: "Lịch sử sửa đơn.",
  order_payments: "Từng lần nhận hoặc trả lại tiền của đơn, ai nhận và lúc nào.",
  account_changes: "Ai đã đổi vai trò, phòng ban của tài khoản nào.",
  site_visitors: "Mỗi trình duyệt ghé web là một dòng, chỉ có mã đã băm.",
  site_visitor_days: "Mỗi khách xem bao nhiêu trang trong từng ngày.",
  push_subscriptions: "Máy nhân viên nhận thông báo đơn mới.",
  locations: "Địa chỉ và giờ mở cửa của quán.",
};

const INDEX_USE = {
  PRIMARY: "Khoá chính, tìm đúng một dòng",
  menu_reviews_item_created_idx: "Nhận xét của một món, mới nhất trước",
  menu_reviews_item_user_unique: "Mỗi người chấm một món một lần",
  sessions_user_id_idx: "Đăng xuất mọi phiên của một người",
  sessions_expiry_idx: "Dọn phiên hết hạn",
  password_resets_user_active_idx: "Tìm mã đặt lại còn hiệu lực",
  password_resets_expiry_idx: "Dọn mã hết hạn",
  staff_shifts_date_idx: "Lịch ca theo ngày và giờ",
  staff_shift_history_created_idx: "Lịch sử sửa ca, mới nhất trước",
  posts_created_at_idx: "Bảng tin, bài mới nhất trước",
  comments_post_idx: "Bình luận của một bài",
  client_key: "Khách xem lại đơn và hoá đơn bằng mã riêng",
  site_visitors_last_date_idx: "Dọn khách nghỉ lâu quá 180 ngày",
  endpoint_hash: "Không đăng ký thông báo trùng máy",
};

const safeName = (name) => /^[A-Za-z0-9_]+$/.test(name);

async function readDatabase() {
  const [tables, columns, indexes, links, version] = await Promise.all([
    many(`SELECT TABLE_NAME AS name, ENGINE AS engine, TABLE_ROWS AS estimate,
            DATA_LENGTH AS dataBytes, INDEX_LENGTH AS indexBytes
          FROM information_schema.TABLES
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME`),
    many(`SELECT TABLE_NAME AS tableName, COLUMN_NAME AS name, COLUMN_TYPE AS type, IS_NULLABLE AS nullable,
            COLUMN_KEY AS columnKey, EXTRA AS extra
          FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION`),
    many(`SELECT TABLE_NAME AS tableName, INDEX_NAME AS name, MIN(NON_UNIQUE) AS nonUnique,
            GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',') AS columnList
          FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE()
          GROUP BY TABLE_NAME, INDEX_NAME ORDER BY TABLE_NAME, INDEX_NAME <> 'PRIMARY', INDEX_NAME`),
    many(`SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName, CONSTRAINT_NAME AS name,
            REFERENCED_TABLE_NAME AS refTable, REFERENCED_COLUMN_NAME AS refColumn
          FROM information_schema.KEY_COLUMN_USAGE
          WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME, CONSTRAINT_NAME`),
    one("SELECT VERSION() AS version"),
  ]);

  // Số dòng chính xác cho bảng nhỏ; information_schema chỉ cho số ước tính của InnoDB.
  const counts = await Promise.all(tables.map(async ({ name, estimate }) => {
    if (!safeName(name) || Number(estimate) > EXACT_COUNT_LIMIT) return null;
    return Number((await one(`SELECT COUNT(*) AS n FROM \`${name}\``)).n);
  }));

  const list = tables.map((table, index) => ({
    name: table.name,
    note: TABLE_NOTE[table.name] ?? "",
    engine: table.engine,
    rows: counts[index] ?? Number(table.estimate ?? 0),
    exact: counts[index] !== null,
    dataBytes: Number(table.dataBytes ?? 0),
    indexBytes: Number(table.indexBytes ?? 0),
    columns: columns.filter((column) => column.tableName === table.name).map(({ name, type, nullable, columnKey, extra }) => ({
      name, type, nullable: nullable === "YES", key: columnKey, extra,
    })),
    indexes: indexes.filter((item) => item.tableName === table.name).map(({ name, nonUnique, columnList }) => ({
      name, unique: Number(nonUnique) === 0, columns: String(columnList).split(","), use: INDEX_USE[name] ?? "",
    })),
    links: links.filter((link) => link.tableName === table.name).map(({ name, columnName, refTable, refColumn }) => ({
      name, column: columnName, table: refTable, refColumn,
    })),
  }));

  return {
    version: version.version,
    tables: list,
    totals: {
      tables: list.length,
      rows: list.reduce((sum, table) => sum + table.rows, 0),
      dataBytes: list.reduce((sum, table) => sum + table.dataBytes, 0),
      indexBytes: list.reduce((sum, table) => sum + table.indexBytes, 0),
      indexes: list.reduce((sum, table) => sum + table.indexes.length, 0),
      links: list.reduce((sum, table) => sum + table.links.length, 0),
    },
  };
}

export function createObjectRouter() {
  const router = express.Router();
  const admin = [requireAuth, requireAdmin];

  router.get("/api/admin/object", ...admin, asyncRoute(async (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json(await paramsPayload());
  }));

  router.put("/api/admin/object", ...admin, asyncRoute(async (request, response) => {
    const { values, errors } = checkParams(request.body?.values);
    if (Object.keys(errors).length) throw userError(400, "Có tham số chưa đúng, xem từng ô bên dưới.", { errors });
    const { orderingEnabled, ...rest } = values;
    if (orderingEnabled !== undefined) await setSetting("ordering", { enabled: orderingEnabled });
    if (Object.keys(rest).length) {
      const saved = await getSetting(KEY, {});
      // Chỉ giữ tham số còn trong danh sách, tham số cũ đã bỏ thì xoá luôn.
      const kept = Object.fromEntries(Object.entries(saved ?? {}).filter(([key]) => OBJECT_PARAMS.some((param) => param.key === key)));
      await setSetting(KEY, { ...kept, ...rest });
    }
    response.json(await paramsPayload());
  }));

  router.get("/api/admin/object/database", ...admin, asyncRoute(async (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json(await readDatabase());
  }));

  return router;
}
