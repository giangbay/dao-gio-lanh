// Tờ đơn ở quầy: phần tính toán, mỗi hàm trả về bản mới. Trạng thái nằm ở src/pages/counter/useTicket.js.
import { TOPPING_NAME } from "../data/cafe.js";

const MAX_QUANTITY = 99; // máy chủ cũng chặn ở số này (server/routes/counter.js)
export const clampQuantity = (quantity) => Math.max(0, Math.min(MAX_QUANTITY, quantity));

/**
 * Đổi số ly của một món, về 0 thì bỏ món. Đơn mới hết món là hết topping: lúc đó tờ đơn trống nên nhân viên
 * không thấy topping cũ, mà nó lại tính tiền vào món chọn sau. Đơn đang sửa (có seen) thì topping vẫn hiện, để nguyên.
 */
export function withQuantity(draft, id, quantity) {
  const lines = draft.lines
    .map((line) => (line.id === id ? { ...line, quantity: clampQuantity(quantity) } : line))
    .filter((line) => line.quantity > 0);
  return { ...draft, lines, toppings: lines.length > 0 || draft.seen ? draft.toppings : 0 };
}

/** Đơn đã lưu ở lần bấm trước mà tờ đơn nay đã khác: viết lại tờ đơn thành một lần sửa của đơn đó (PUT /api/staff/orders/:id). */
export function asRevision(order, { lines, toppings }) {
  const topping = order.items.find(({ name }) => name === TOPPING_NAME);
  const items = lines.map(({ id, quantity }) => {
    const saved = order.items.find((item) => item !== topping && item.menuItemId === id);
    return saved ? { itemId: saved.id, quantity } : { menuItemId: id, quantity };
  });
  if (topping && toppings > 0) items.push({ itemId: topping.id, quantity: toppings });
  return { seen: order.items.map(({ id }) => id), items, toppings: topping ? 0 : toppings };
}
