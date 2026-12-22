// Phần chung của mọi đơn hàng: khách đặt trên web và nhân viên tạo tại quầy.
import { TOPPING_NAME, TOPPING_PRICE } from "../src/cafe.js";
import { database, many, one } from "./database.js";
import { userError } from "./http.js";

export const CLIENT_KEY = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// "ready" (xong, chờ giao) là đơn đang làm đã có giờ xong. Trong bảng nó vẫn là "preparing",
// nên khi phải quay về bản cũ của website, đơn đang dở vẫn giao tiếp được.
export const ORDER_STATUS = "IF(orders.status = 'preparing' AND orders.ready_at IS NOT NULL, 'ready', orders.status)";

export const text = (value) => (typeof value === "string" ? value.trim() : "");

export async function getOrderByClientKey(clientKey) {
  const order = await one(`SELECT id, ${ORDER_STATUS} AS status, total, payment FROM orders WHERE client_key = ?`, [clientKey]);
  return order && { id: Number(order.id), status: order.status, total: Number(order.total), payment: order.payment };
}

/** Kiểm tra danh sách món rồi tính giá theo menu. Giá và tổng tiền gửi kèm từ trình duyệt đều bị bỏ qua. */
export async function priceItems(requested, { maxQuantity = 20, toppings = 0 } = {}) {
  if (!Array.isArray(requested) || requested.length < 1 || requested.length > 30) {
    throw userError(400, "Đơn hàng cần có từ 1 đến 30 món.");
  }
  const quantities = new Map();
  for (const item of requested) {
    const { menuItemId, quantity } = item ?? {};
    const isValid =
      Number.isSafeInteger(menuItemId) && menuItemId > 0 && !quantities.has(menuItemId) &&
      Number.isSafeInteger(quantity) && quantity > 0 && quantity <= maxQuantity;
    if (!isValid) throw userError(400, "Danh sách món trong đơn không hợp lệ.");
    quantities.set(menuItemId, quantity);
  }

  const ids = [...quantities.keys()];
  const menuItems = await many(
    `SELECT id, name, price, status FROM menu_items WHERE id IN (${ids.map(() => "?").join(", ")})`,
    ids,
  );
  const byId = new Map(menuItems.map((item) => [Number(item.id), item]));
  const unavailable = ids.filter((id) => byId.get(id)?.status !== "active");
  if (unavailable.length > 0) {
    const names = unavailable.map((id) => byId.get(id)?.name).filter(Boolean);
    throw userError(
      409,
      names.length
        ? `Quán vừa hết ${names.join(", ")}. Bạn bỏ món này hoặc chọn món khác nhé.`
        : "Một món trong giỏ không còn trong menu. Bạn bỏ món đó rồi gửi lại nhé.",
      { unavailable },
    );
  }

  const items = ids.map((id) => ({ name: byId.get(id).name, quantity: quantities.get(id), unitPrice: Number(byId.get(id).price) }));
  if (toppings > 0) items.push({ name: TOPPING_NAME, quantity: toppings, unitPrice: TOPPING_PRICE });
  const total = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  if (!Number.isSafeInteger(total) || total < 1 || total > 4_294_967_295) {
    throw userError(400, "Tổng giá trị đơn hàng không hợp lệ.");
  }
  return { items, total };
}

/** Lưu đơn cùng các món. Hai yêu cầu cùng khoá thì chỉ một đơn được lưu, yêu cầu sau nhận { isNew: false }. */
export async function saveOrder({ clientKey, items, ...order }) {
  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();
    const [{ insertId }] = await connection.execute(
      `INSERT INTO orders
        (user_id, created_by, channel, customer_name, customer_phone, fulfillment, table_number,
          status, total, payment, note, client_key, mail_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        order.userId ?? null, order.createdBy ?? null, order.channel, order.customerName, order.customerPhone,
        order.fulfillment, order.tableNumber || null, order.status, order.total, order.payment ?? null, order.note, clientKey,
        order.channel === "web" ? "pending" : "off",
      ],
    );
    for (const item of items) {
      await connection.execute(
        "INSERT INTO order_items (order_id, item_name, quantity, unit_price) VALUES (?, ?, ?, ?)",
        [insertId, item.name, item.quantity, item.unitPrice],
      );
    }
    await connection.commit();
    return { isNew: true, id: Number(insertId), status: order.status, total: order.total, payment: order.payment ?? null };
  } catch (error) {
    await connection.rollback();
    const existing = error.code === "ER_DUP_ENTRY" && clientKey ? await getOrderByClientKey(clientKey) : null;
    if (existing) return { isNew: false, ...existing };
    throw error;
  } finally {
    connection.release();
  }
}
