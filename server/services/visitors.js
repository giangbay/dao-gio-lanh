// Đếm khách mới và khách quay lại. Mỗi trình duyệt giữ một mã ngẫu nhiên trong cookie; máy chủ chỉ lưu mã đã băm,
// số trang đã xem từng ngày và tài khoản (nếu khách đăng nhập). Không lưu địa chỉ IP, không lưu khách đã xem trang nào.
import { createHash, randomBytes } from "node:crypto";
import { getSessionUser, readSessionToken } from "../auth.js";
import { shiftVietnamDate, vietnamDate } from "../lib/clock.js";
import { execute, many, one } from "../database.js";

const COOKIE = "cafe448_khach";
const KEEP_DAYS = 180;
const KEY = /^[\w-]{22}$/;

function readKey(request) {
  const pair = (request.headers.cookie ?? "").split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`));
  const key = pair?.slice(COOKIE.length + 1);
  return KEY.test(key ?? "") ? key : null;
}

/** Trình duyệt báo không muốn bị theo dõi thì chỉ cộng lượt xem trang, không gắn mã. */
const declines = (request) => request.headers["sec-gpc"] === "1" || request.headers.dnt === "1";

export async function trackVisitor(request, response, { secure }) {
  if (declines(request)) return;
  const user = await getSessionUser(readSessionToken(request));
  const isStaff = ["staff", "admin"].includes(user?.role);
  const today = vietnamDate();
  const key = readKey(request) ?? randomBytes(16).toString("base64url");
  const visitor = createHash("sha256").update(key).digest("hex");
  const known = await one(
    "SELECT user_id AS userId, is_staff AS isStaff, DATE_FORMAT(last_date, '%Y-%m-%d') AS lastDate FROM site_visitors WHERE visitor = ?",
    [visitor],
  );
  if (known?.lastDate !== today) {
    response.append("Set-Cookie", `${COOKIE}=${key}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${KEEP_DAYS * 86_400}${secure ? "; Secure" : ""}`);
  }
  if (!known) await execute("DELETE FROM site_visitors WHERE last_date < ? LIMIT 200", [shiftVietnamDate(today, -KEEP_DAYS)]);
  // Máy từng đăng nhập bằng tài khoản của quán thì không tính là khách, kể cả sau khi đăng xuất.
  await execute(
    `INSERT INTO site_visitors (visitor, first_date, last_date, user_id, is_staff) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE last_date = VALUES(last_date), user_id = COALESCE(VALUES(user_id), user_id), is_staff = is_staff OR VALUES(is_staff)`,
    [visitor, today, today, isStaff ? null : (user?.id ?? null), isStaff],
  );
  if (isStaff || known?.isStaff) return;
  await execute("INSERT INTO site_visitor_days (view_date, visitor, views) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE views = views + 1", [today, visitor]);
}

// Một người đăng nhập trên điện thoại và máy tính vẫn là một khách.
const PERSON = "COALESCE(CONCAT('u', site_visitors.user_id), site_visitors.visitor)";
const VISITS = `site_visitor_days
  JOIN site_visitors ON site_visitors.visitor = site_visitor_days.visitor AND site_visitors.is_staff = 0
  JOIN (SELECT ${PERSON} AS person, MIN(first_date) AS first_date FROM site_visitors WHERE is_staff = 0 GROUP BY person) AS people
    ON people.person = ${PERSON}`;

/** Trong kỳ có bao nhiêu khách mới chỉ ghé lần đầu, bao nhiêu khách đã từng ghé ở một ngày trước đó. */
export async function countVisitors(from, to) {
  const row = await one(
    `SELECT COUNT(*) AS total, COALESCE(SUM(came_back), 0) AS returning_people FROM (
       SELECT people.person, MAX(site_visitor_days.view_date > people.first_date) AS came_back
       FROM ${VISITS} WHERE site_visitor_days.view_date BETWEEN ? AND ? GROUP BY people.person
     ) AS seen`,
    [from, to],
  );
  const returning = Number(row.returning_people);
  return { total: Number(row.total), fresh: Number(row.total) - returning, returning };
}

export async function visitorReport(from, to, days) {
  const [totals, daily, accounts, since] = await Promise.all([
    countVisitors(from, to),
    many(
      `SELECT DATE_FORMAT(site_visitor_days.view_date, '%Y-%m-%d') AS date, COUNT(DISTINCT people.person) AS total,
         COUNT(DISTINCT IF(site_visitor_days.view_date > people.first_date, people.person, NULL)) AS returning_people
       FROM ${VISITS} WHERE site_visitor_days.view_date BETWEEN ? AND ? GROUP BY date`,
      [from, to],
    ),
    many(
      `SELECT users.id, users.name, COUNT(DISTINCT site_visitor_days.view_date) AS days, SUM(site_visitor_days.views) AS views,
         DATE_FORMAT(MAX(site_visitor_days.view_date), '%Y-%m-%d') AS lastDate,
         (SELECT COUNT(*) FROM orders WHERE orders.user_id = users.id AND orders.status <> 'cancelled') AS orderCount
       FROM site_visitor_days
       JOIN site_visitors ON site_visitors.visitor = site_visitor_days.visitor
       JOIN users ON users.id = site_visitors.user_id AND users.role = 'customer'
       WHERE site_visitor_days.view_date BETWEEN ? AND ?
       GROUP BY users.id, users.name ORDER BY days DESC, views DESC, users.id LIMIT 20`,
      [from, to],
    ),
    one("SELECT DATE_FORMAT(MIN(first_date), '%Y-%m-%d') AS date FROM site_visitors"),
  ]);
  const byDate = new Map(daily.map((row) => [row.date, row]));
  return {
    ...totals,
    since: since.date,
    daily: days.map((date) => {
      const row = byDate.get(date);
      const returning = Number(row?.returning_people ?? 0);
      return { date, fresh: Number(row?.total ?? 0) - returning, returning };
    }),
    accounts: accounts.map((row) => ({ id: Number(row.id), name: row.name, days: Number(row.days), views: Number(row.views), lastDate: row.lastDate, orders: Number(row.orderCount) })),
  };
}
