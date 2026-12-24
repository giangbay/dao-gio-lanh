// Số liệu cho trang tổng quan của quản trị viên. Mọi mốc ngày, giờ đều theo giờ Việt Nam.
import express from "express";
import { CLOSES, OPENS, TOPPING_NAME } from "../../src/data/cafe.js";
import { displayImage } from "../../src/data/stockPhotos.js";
import { requireAdmin, requireAuth } from "../auth.js";
import { vietnamDate, vietnamDateTime } from "../lib/clock.js";
import { contentOverview } from "../content/posts.js";
import { many, one } from "../database.js";
import { listFeedback } from "../services/feedback.js";
import { asyncRoute, userError } from "../lib/http.js";
import { countVisitors } from "../services/visitors.js";

/** Ca chờ quản trị viên xác nhận công: nhân viên đã khai giờ, đã bấm ra, hoặc quên bấm ra ở ngày trước. */
export const UNCONFIRMED_SHIFTS = `staff_shifts.is_completed = 0 AND (staff_shifts.claimed_in_at IS NOT NULL
  OR (staff_shifts.check_in_at IS NOT NULL AND (staff_shifts.check_out_at IS NOT NULL OR staff_shifts.shift_date < ?)))`;

const RHYTHM_DAYS = 28;
const LOCAL = "DATE_ADD(orders.created_at, INTERVAL 7 HOUR)";
const DAY = 86_400_000;

const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const listDays = (from, to) => Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => addDays(from, index));

/** Ngày đầu kỳ này và kỳ trước. Kỳ trước chỉ tính tới cùng giờ để so sánh công bằng. */
function readPeriod(range, today) {
  if (range === "today") return { from: today, previousFrom: addDays(today, -1), previousTo: addDays(today, -1) };
  if (range === "7d") return { from: addDays(today, -6), previousFrom: addDays(today, -13), previousTo: addDays(today, -7) };
  if (range === "30d") return { from: addDays(today, -29), previousFrom: addDays(today, -59), previousTo: addDays(today, -30) };
  if (range === "month") {
    const from = `${today.slice(0, 8)}01`;
    const lastMonthEnd = addDays(from, -1);
    const sameDay = Math.min(Number(today.slice(8)), Number(lastMonthEnd.slice(8)));
    const previousFrom = `${lastMonthEnd.slice(0, 8)}01`;
    return { from, previousFrom, previousTo: addDays(previousFrom, sameDay - 1) };
  }
  throw userError(400, "Khoảng thời gian không hợp lệ.");
}

async function sumOrders(from, until) {
  const row = await one(
    `SELECT COALESCE(SUM(IF(status = 'completed', total, 0)), 0) AS revenue,
       COUNT(IF(status = 'completed', 1, NULL)) AS orders,
       COUNT(IF(status = 'cancelled', 1, NULL)) AS cancelled
     FROM orders WHERE ${LOCAL} >= ? AND ${LOCAL} <= ?`,
    [from, until],
  );
  const revenue = Number(row.revenue);
  const orders = Number(row.orders);
  return { revenue, orders, average: orders ? Math.round(revenue / orders) : 0, cancelled: Number(row.cancelled) };
}

async function sumViews(from, to) {
  const row = await one("SELECT COALESCE(SUM(views), 0) AS views FROM site_page_views WHERE view_date BETWEEN ? AND ?", [from, to]);
  return Number(row.views);
}

async function completedBy(pattern, from, to) {
  const rows = await many(
    `SELECT DATE_FORMAT(${LOCAL}, ?) AS bucket, SUM(total) AS total, COUNT(*) AS orderCount
     FROM orders WHERE status = 'completed' AND ${LOCAL} >= ? AND ${LOCAL} < ? GROUP BY bucket`,
    [pattern, from, addDays(to, 1)],
  );
  return new Map(rows.map((row) => [row.bucket, { total: Number(row.total), orders: Number(row.orderCount) }]));
}

async function readSeries(range, { from, previousFrom, previousTo }, today) {
  const nothing = { total: 0, orders: 0 };
  if (range === "today") {
    const [current, previous] = await Promise.all([completedBy("%H", from, today), completedBy("%H", previousFrom, previousTo)]);
    const seen = [...current.keys(), ...previous.keys()].map(Number);
    const first = Math.min(Number(OPENS.slice(0, 2)), ...seen);
    const last = Math.max(Number(CLOSES.slice(0, 2)) - 1, ...seen);
    return Array.from({ length: last - first + 1 }, (_, index) => {
      const key = String(first + index).padStart(2, "0");
      return { key, ...(current.get(key) ?? nothing), previous: (previous.get(key) ?? nothing).total };
    });
  }
  const [current, previous] = await Promise.all([
    completedBy("%Y-%m-%d", from, today),
    completedBy("%Y-%m-%d", previousFrom, previousTo),
  ]);
  return listDays(from, today).map((key, index) => ({
    key,
    ...(current.get(key) ?? nothing),
    previous: (previous.get(addDays(previousFrom, index)) ?? nothing).total,
  }));
}

export function createDashboardRouter() {
  const router = express.Router();

  router.get("/api/admin/dashboard", requireAuth, requireAdmin, asyncRoute(async (request, response) => {
    const { range } = request.query;
    const today = vietnamDate();
    const localNow = vietnamDateTime();
    const clock = localNow.slice(11);
    const period = readPeriod(range, today);
    const { from, previousFrom, previousTo } = period;

    const [current, previous, views, previousViews, series, topItems, fulfillment, rhythm, shifts, waiting, soldOut, channels, unconfirmed, visitors] = await Promise.all([
      sumOrders(from, `${today} 23:59:59`),
      sumOrders(previousFrom, `${previousTo} ${clock}:59`),
      sumViews(from, today),
      sumViews(previousFrom, previousTo),
      readSeries(range, period, today),
      many(
        `SELECT order_items.item_name AS name, SUM(order_items.quantity) AS quantity,
           SUM(order_items.quantity * order_items.unit_price) AS total,
           MAX(menu_items.image) AS image
         FROM order_items
         JOIN orders ON orders.id = order_items.order_id
         LEFT JOIN menu_items ON menu_items.name = order_items.item_name
         WHERE orders.status = 'completed' AND ${LOCAL} >= ? AND order_items.item_name <> ?
         GROUP BY order_items.item_name ORDER BY quantity DESC, total DESC LIMIT 6`,
        [from, TOPPING_NAME],
      ),
      many(`SELECT fulfillment, COUNT(*) AS orderCount FROM orders WHERE status = 'completed' AND ${LOCAL} >= ? GROUP BY fulfillment`, [from]),
      many(
        `SELECT WEEKDAY(${LOCAL}) + 1 AS weekday, HOUR(${LOCAL}) AS hour, COUNT(*) AS orderCount
         FROM orders WHERE status <> 'cancelled' AND ${LOCAL} >= ? GROUP BY weekday, hour ORDER BY weekday, hour`,
        [addDays(today, 1 - RHYTHM_DAYS)],
      ),
      many(
        `SELECT staff_shifts.id, users.name, TIME_FORMAT(start_time, '%H:%i') AS startTime, TIME_FORMAT(end_time, '%H:%i') AS endTime,
           is_approved AS approved, check_in_at AS checkIn, check_out_at AS checkOut
         FROM staff_shifts JOIN users ON users.id = staff_shifts.user_id
         WHERE shift_date = ? ORDER BY start_time, staff_shifts.id`,
        [today],
      ),
      one("SELECT COUNT(*) AS total FROM staff_shifts WHERE is_approved = 0 AND shift_date >= ?", [today]),
      many("SELECT id, name FROM menu_items WHERE status = 'soldout' ORDER BY sort_order, id"),
      many(`SELECT channel, COUNT(*) AS orderCount FROM orders WHERE status = 'completed' AND ${LOCAL} >= ? GROUP BY channel`, [from]),
      one(`SELECT COUNT(*) AS total FROM staff_shifts WHERE ${UNCONFIRMED_SHIFTS}`, [today]),
      countVisitors(from, today),
    ]);
    const places = Object.fromEntries(channels.map((row) => [row.channel, Number(row.orderCount)]));
    const ways = Object.fromEntries(fulfillment.map((row) => [row.fulfillment, Number(row.orderCount)]));
    const content = contentOverview();

    response.setHeader("Cache-Control", "no-store");
    response.json({
      range,
      now: localNow,
      from,
      to: today,
      previousFrom,
      previousTo,
      current: { ...current, views },
      // Lượt xem chỉ đếm theo ngày, nên hôm nay chưa hết ngày thì không so với hôm qua.
      previous: { ...previous, views: range === "today" ? null : previousViews },
      visitors,
      series,
      topItems: topItems.map((row) => ({
        name: row.name,
        quantity: Number(row.quantity),
        total: Number(row.total),
        image: row.image ? displayImage(row.image, 480) : null,
      })),
      fulfillment: { takeaway: ways.takeaway ?? 0, dineIn: ways.dine_in ?? 0 },
      channels: { counter: places.counter ?? 0, web: places.web ?? 0 },
      rhythm: { days: RHYTHM_DAYS, cells: rhythm.map((row) => [Number(row.weekday), Number(row.hour), Number(row.orderCount)]) },
      shifts: {
        today: shifts.map((row) => ({
          id: Number(row.id), name: row.name, start: row.startTime, end: row.endTime,
          approved: Boolean(row.approved), working: Boolean(row.checkIn) && !row.checkOut, done: Boolean(row.checkOut),
        })),
        waiting: Number(waiting.total),
        unconfirmed: Number(unconfirmed.total),
      },
      soldOut: soldOut.map((row) => ({ id: Number(row.id), name: row.name })),
      content: {
        published: content.published,
        drafts: content.drafts,
        upcoming: content.upcoming.length,
        pending: content.pending.length,
        nextDeadline: content.pending[0]?.deadline || content.pending[0]?.date || null,
        unreadFeedback: listFeedback().filter((entry) => !entry.read).length,
      },
    });
  }));

  return router;
}
