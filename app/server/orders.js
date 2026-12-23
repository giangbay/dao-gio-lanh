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

  const items = ids.map((id) => ({ menuItemId: id, name: byId.get(id).name, quantity: quantities.get(id), unitPrice: Number(byId.get(id).price) }));
  if (toppings > 0) items.push({ name: TOPPING_NAME, quantity: toppings, unitPrice: TOPPING_PRICE });
  const total = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  if (!Number.isSafeInteger(total) || total < 1 || total > 4_294_967_295) {
    throw userError(400, "Tổng giá trị đơn hàng không hợp lệ.");
  }
  return { items, total };
}

async function insertItems(connection, orderId, items) {
  for (const item of items) {
    await connection.execute(
      "INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price) VALUES (?, ?, ?, ?, ?)",
      [orderId, item.menuItemId ?? null, item.name, item.quantity, item.unitPrice],
    );
  }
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
    await insertItems(connection, insertId, items);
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

const isQuantity = (value) => Number.isSafeInteger(value) && value > 0 && value <= 99;

/** { summary: "thêm 2 Bạc xỉu, bớt 1 Trà gừng", hasMore: true } */
function describeChange(before, after) {
  const count = (items) => items.reduce((sums, { name, quantity }) => sums.set(name, (sums.get(name) ?? 0) + quantity), new Map());
  const [old, now] = [count(before), count(after)];
  const differences = [...new Set([...now.keys(), ...old.keys()])].map((name) => [name, (now.get(name) ?? 0) - (old.get(name) ?? 0)]);
  const more = differences.filter(([, change]) => change > 0).map(([name, change]) => `thêm ${change} ${name}`);
  const fewer = differences.filter(([, change]) => change < 0).map(([name, change]) => `bớt ${-change} ${name}`);
  return { summary: [...more, ...fewer].join(", "), hasMore: more.length > 0 };
}

/**
 * Sửa đơn chưa giao. Món đã có trong đơn được nhắc tới bằng itemId và giữ giá lúc gọi; món thêm vào
 * dùng menuItemId và theo giá hiện tại. seen là mã các dòng mà người sửa đang nhìn thấy: mỗi lần lưu,
 * các dòng được ghi lại với mã mới, nên lệch mã nghĩa là người khác vừa sửa.
 */
export async function reviseOrder(orderId, { seen, items: requested, toppings, ...details }, actor) {
  if (!Array.isArray(requested) || !Array.isArray(seen)) throw userError(400, "Danh sách món trong đơn không hợp lệ.");
  const added = requested.filter((line) => line?.itemId === undefined);
  const kept = requested.filter((line) => line?.itemId !== undefined);
  const fresh = added.length > 0 ? (await priceItems(added, { maxQuantity: 99 })).items : [];

  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();
    const [[order]] = await connection.execute(`SELECT ${ORDER_STATUS} AS status, total, payment FROM orders WHERE id = ? FOR UPDATE`, [orderId]);
    if (!order) throw userError(404, "Không tìm thấy đơn hàng.");
    if (!["awaiting_payment", "pending", "preparing", "ready"].includes(order.status)) {
      throw userError(409, "Đơn này đã giao hoặc đã huỷ nên không sửa được nữa.");
    }
    const [rows] = await connection.execute(
      `SELECT order_items.id, menu_item_id AS menuItemId, item_name AS name, quantity, unit_price AS unitPrice, menu_items.status
       FROM order_items LEFT JOIN menu_items ON menu_items.id = order_items.menu_item_id WHERE order_id = ? ORDER BY order_items.id`,
      [orderId],
    );
    const byId = new Map(rows.map((row) => [Number(row.id), row]));
    if (seen.length !== byId.size || !seen.every((id) => byId.has(id))) {
      throw userError(409, "Đơn này vừa được người khác sửa. Bạn mở lại đơn để xem bản mới nhất.");
    }
    if (new Set(kept.map(({ itemId }) => itemId)).size !== kept.length || !kept.every(({ itemId, quantity }) => byId.has(itemId) && isQuantity(quantity))) {
      throw userError(400, "Danh sách món trong đơn không hợp lệ.");
    }
    const soldOut = kept.filter(({ itemId, quantity }) => quantity > byId.get(itemId).quantity && byId.get(itemId).menuItemId && byId.get(itemId).status !== "active");
    if (soldOut.length > 0) {
      throw userError(409, `Quán đã hết ${soldOut.map(({ itemId }) => byId.get(itemId).name).join(", ")} nên không gọi thêm được.`, { unavailable: soldOut.map(({ itemId }) => Number(byId.get(itemId).menuItemId)) });
    }

    const items = [
      ...kept.map(({ itemId, quantity }) => ({ ...byId.get(itemId), quantity })),
      ...fresh,
      ...(toppings > 0 ? [{ name: TOPPING_NAME, quantity: toppings, unitPrice: TOPPING_PRICE }] : []),
    ];
    if (!items.some(({ name }) => name !== TOPPING_NAME)) throw userError(400, "Đơn phải còn ít nhất một món. Khách không lấy nữa thì bạn huỷ đơn.");
    const total = items.reduce((sum, item) => sum + item.quantity * Number(item.unitPrice), 0);
    // Có món thêm vào thì đơn chưa xong nữa, phải làm tiếp rồi mới báo khách.
    const { summary, hasMore: needsWork } = describeChange(rows, items);

    await connection.execute("DELETE FROM order_items WHERE order_id = ?", [orderId]);
    await insertItems(connection, orderId, items);
    await connection.execute(
      `UPDATE orders SET total = ?, note = ?, fulfillment = ?, table_number = ?, customer_name = COALESCE(?, customer_name), customer_phone = COALESCE(?, customer_phone)${needsWork ? ", ready_at = NULL" : ""} WHERE id = ?`,
      [total, details.note, details.fulfillment, details.tableNumber || null, details.customerName, details.customerPhone, orderId],
    );
    if (summary) {
      await connection.execute(
        "INSERT INTO order_changes (order_id, actor_name, summary, old_total, new_total) VALUES (?, ?, ?, ?, ?)",
        [orderId, actor.name, summary.slice(0, 500), order.total, total],
      );
    }
    await connection.commit();
    return { id: orderId, total, previousTotal: Number(order.total), payment: order.payment, status: needsWork && order.status === "ready" ? "preparing" : order.status };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
