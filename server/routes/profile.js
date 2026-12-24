import express from "express";
import { TOPPING_NAME } from "../../src/data/cafe.js";
import { requireAuth } from "../auth.js";
import { execute, many, one } from "../database.js";
import { asyncRoute, userError } from "../lib/http.js";
import { CUSTOMER_STATUS, text } from "../services/orders.js";

/** Hồ sơ của người đang đăng nhập. Mọi câu hỏi dữ liệu đều lọc theo tài khoản của phiên, không nhận mã người dùng từ trình duyệt. */
export function createProfileRouter() {
  const router = express.Router();
  router.use("/api/profile", requireAuth, (_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });

  router.get("/api/profile", asyncRoute(async ({ user }, response) => {
    const [account, counted, favourites, orders] = await Promise.all([
      one("SELECT created_at AS since FROM users WHERE id = ?", [user.id]),
      one("SELECT COUNT(*) AS total FROM orders WHERE user_id = ?", [user.id]),
      many(
        `SELECT order_items.item_name AS name, SUM(order_items.quantity) AS quantity
         FROM order_items JOIN orders ON orders.id = order_items.order_id
         WHERE orders.user_id = ? AND orders.status <> 'cancelled' AND order_items.item_name <> ?
         GROUP BY order_items.item_name ORDER BY quantity DESC, MAX(orders.id) DESC LIMIT 4`,
        [user.id, TOPPING_NAME],
      ),
      many(
        `SELECT id, ${CUSTOMER_STATUS} AS status, total, fulfillment, table_number AS tableNumber,
           client_key AS clientKey, created_at AS createdAt
         FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 10`,
        [user.id],
      ),
    ]);
    const items = orders.length
      ? await many(
          `SELECT order_id AS orderId, item_name AS name, quantity, unit_price AS unitPrice
           FROM order_items WHERE order_id IN (${orders.map(() => "?").join(", ")}) ORDER BY id`,
          orders.map(({ id }) => id),
        )
      : [];
    response.json({
      since: account.since,
      orderCount: Number(counted.total),
      favourites: favourites.map(({ name, quantity }) => ({ name, quantity: Number(quantity) })),
      orders: orders.map((order) => ({
        ...order,
        id: Number(order.id),
        total: Number(order.total),
        items: items
          .filter(({ orderId }) => String(orderId) === String(order.id))
          .map(({ name, quantity, unitPrice }) => ({ name, quantity: Number(quantity), unitPrice: Number(unitPrice) })),
      })),
    });
  }));

  router.patch("/api/profile", asyncRoute(async (request, response) => {
    const name = text(request.body?.name);
    if (name.length < 2 || name.length > 60) throw userError(400, "Tên cần có từ 2 đến 60 ký tự.");
    await execute("UPDATE users SET name = ? WHERE id = ?", [name, request.user.id]);
    response.json({ user: { ...request.user, name } });
  }));
  return router;
}
