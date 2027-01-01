// Giỏ của khách: { items, toppings }. Mỗi hàm trả về giỏ mới, không sửa giỏ cũ.
const MAX = 20; // máy chủ cũng chặn ở số này (priceItems trong server/services/orders.js)
const clamp = (value) => Math.max(0, Math.min(MAX, value));

export const EMPTY_CART = { items: [], toppings: 0 };

/** Topping đi kèm món, nên hết món là hết topping. */
const tidy = (cart) => (cart.items.length > 0 ? cart : EMPTY_CART);

export function addItem(cart, item, quantity = 1, toppings = 0) {
  const isThere = cart.items.some(({ id }) => id === item.id);
  return {
    items: isThere
      ? cart.items.map((line) => (line.id === item.id ? { ...line, quantity: clamp(line.quantity + quantity) } : line))
      : [...cart.items, { ...item, quantity: clamp(quantity) }],
    toppings: clamp(cart.toppings + toppings),
  };
}

export function setQuantity(cart, id, quantity) {
  const items = cart.items.map((line) => (line.id === id ? { ...line, quantity: clamp(quantity) } : line));
  return tidy({ ...cart, items: items.filter((line) => line.quantity > 0) });
}

export const setToppings = (cart, toppings) => tidy({ ...cart, toppings: clamp(toppings) });

/** Giỏ đã lưu trong trình duyệt. */
export function readCart({ cartItems, toppings } = {}) {
  return tidy({
    items: Array.isArray(cartItems) ? cartItems : [],
    toppings: Number.isSafeInteger(toppings) ? clamp(toppings) : 0,
  });
}

/** Bớt khỏi giỏ phần quán đã nhận ở lần gửi trước, để gửi tiếp không bị gọi trùng. */
export function withoutSent(cart, { items, toppings }) {
  const sent = new Map(items.map(({ menuItemId, quantity }) => [menuItemId, quantity]));
  const left = cart.items.map((line) => ({ ...line, quantity: clamp(line.quantity - (sent.get(line.id) ?? 0)) }));
  return tidy({ items: left.filter(({ quantity }) => quantity > 0), toppings: clamp(cart.toppings - toppings) });
}
