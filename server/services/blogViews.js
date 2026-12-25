// Lượt xem từng bài blog, lấy từ bảng đếm theo ngày (không có thông tin người xem).
import { many } from "../database.js";
import { shiftVietnamDate, vietnamDate } from "../lib/clock.js";

export async function blogViews(days) {
  const rows = await many(
    "SELECT path, SUM(views) AS views FROM site_page_views WHERE view_date > ? AND path LIKE '/blog/%' GROUP BY path",
    [shiftVietnamDate(vietnamDate(), -days)],
  );
  return Object.fromEntries(rows.map(({ path, views }) => [path.slice("/blog/".length), Number(views)]));
}
