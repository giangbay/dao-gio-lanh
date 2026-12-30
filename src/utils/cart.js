// Luật của giỏ hàng khách, tách khỏi giao diện để kiểm thử được.
import { isShopCategory } from "../menuCategories.js";

const MAX_QUANTITY = 20;

/** Topping chỉ đi với đồ uống. Giỏ chỉ có hàng mang về thì giao diện không hiện dòng topping. */
export const hasDrinks = (items) => items.some((item) => !isShopCategory(item.category));

const tidy = (items, toppings) => ({ items, toppings: hasDrinks(items) ? toppings : 0 });

/** Đổi số lượng một món, 0 là bỏ món đó. */
export function changeQuantity({ items, toppings }, itemId, quantity) {
  const changed = quantity < 1
    ? items.filter((item) => item.id !== itemId)
    : items.map((item) => (item.id === itemId ? { ...item, quantity: Math.min(quantity, MAX_QUANTITY) } : item));
  return tidy(changed, toppings);
}

/** Phần còn lại trong giỏ sau khi trừ đơn quán đã nhận: chỉ còn món khách gọi thêm. */
export function cartAfterSent({ items, toppings }, sentOrder) {
  const sent = new Map(sentOrder.items.map((item) => [item.menuItemId, item.quantity]));
  const left = items
    .map((item) => ({ ...item, quantity: item.quantity - (sent.get(item.id) ?? 0) }))
    .filter((item) => item.quantity > 0);
  return tidy(left, Math.max(0, toppings - sentOrder.toppings));
}
