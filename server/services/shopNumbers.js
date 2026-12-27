// Số tổng của quán theo ngày, giờ Việt Nam. Trang Tổng quan và file Google Sheets "Số quán" cùng lấy từ đây nên luôn khớp nhau.
import { TOPPING_NAME } from "../../src/data/cafe.js";
import { many, one } from "../database.js";
import { countVisitors } from "./visitors.js";

export const LOCAL = "DATE_ADD(orders.created_at, INTERVAL 7 HOUR)";

/** Chỉ đơn đã giao mới tính vào số đơn và doanh thu. */
export async function sumOrders(from, until) {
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

/** Món bán nhiều nhất tính theo số phần đã giao, không kể topping. */
export async function topItems(from, limit) {
  const rows = await many(
    `SELECT order_items.item_name AS name, SUM(order_items.quantity) AS quantity,
       SUM(order_items.quantity * order_items.unit_price) AS total,
       MAX(menu_items.image) AS image
     FROM order_items
     JOIN orders ON orders.id = order_items.order_id
     LEFT JOIN menu_items ON menu_items.name = order_items.item_name
     WHERE orders.status = 'completed' AND ${LOCAL} >= ? AND order_items.item_name <> ?
     GROUP BY order_items.item_name ORDER BY quantity DESC, total DESC, name LIMIT ${Number(limit)}`,
    [from, TOPPING_NAME],
  );
  return rows.map((row) => ({ name: row.name, quantity: Number(row.quantity), total: Number(row.total), image: row.image }));
}

export async function dayNumbers(date) {
  const [orders, visitors] = await Promise.all([sumOrders(date, `${date} 23:59:59`), countVisitors(date, date)]);
  return { date, ...orders, visitors: visitors.total };
}
