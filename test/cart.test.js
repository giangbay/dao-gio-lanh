// Giỏ của khách và các đơn đã gửi: phần tính toán, không cần trình duyệt hay MySQL.
import assert from "node:assert/strict";
import { test } from "node:test";
import { addItem, EMPTY_CART, readCart, setQuantity, setToppings, withoutSent } from "../src/utils/cart.js";
import { keepOrder, mainOrder, readOrders, updateOrder, waitingOrders } from "../src/utils/sentOrders.js";

const brown = { id: 2, name: "Cà phê nâu", price: 25000 };
const salt = { id: 4, name: "Cà phê muối", price: 35000 };
const quantities = ({ items }) => items.map(({ id, quantity }) => [id, quantity]);

test("bỏ hết món thì topping cũng hết, không theo sang món gọi sau", () => {
  const cart = setToppings(addItem(EMPTY_CART, brown), 2);
  const empty = setQuantity(cart, brown.id, 0);
  assert.deepEqual(empty, { items: [], toppings: 0 });
  assert.equal(addItem(empty, salt).toppings, 0);
});

test("bỏ một món mà giỏ còn món khác thì giữ topping", () => {
  const cart = setToppings(addItem(addItem(EMPTY_CART, brown), salt), 2);
  assert.deepEqual(quantities(setQuantity(cart, brown.id, 0)), [[salt.id, 1]]);
  assert.equal(setQuantity(cart, brown.id, 0).toppings, 2);
});

test("một món và topping không vượt quá 20, topping không âm", () => {
  assert.deepEqual(quantities(addItem(addItem(EMPTY_CART, brown, 15), brown, 15)), [[brown.id, 20]]);
  assert.deepEqual(quantities(setQuantity(addItem(EMPTY_CART, brown), brown.id, 99)), [[brown.id, 20]]);
  assert.equal(addItem(EMPTY_CART, brown, 1, 30).toppings, 20);
  assert.equal(setToppings(addItem(EMPTY_CART, brown), -1).toppings, 0);
});

test("giỏ lưu trong máy chỉ còn topping mà không còn món thì mở lại là giỏ trống", () => {
  assert.deepEqual(readCart({ cartItems: [], toppings: 2 }), EMPTY_CART);
  assert.deepEqual(readCart({}), EMPTY_CART);
  assert.deepEqual(readCart({ cartItems: [{ ...brown, quantity: 1 }], toppings: 2 }), { items: [{ ...brown, quantity: 1 }], toppings: 2 });
});

test("quán đã nhận một phần thì giỏ chỉ còn phần khách thêm sau đó", () => {
  const cart = setToppings(addItem(addItem(EMPTY_CART, brown, 3), salt), 2);
  const rest = withoutSent(cart, { items: [{ menuItemId: brown.id, quantity: 1 }], toppings: 1 });
  assert.deepEqual(quantities(rest), [[brown.id, 2], [salt.id, 1]]);
  assert.equal(rest.toppings, 1);
  assert.deepEqual(withoutSent(addItem(EMPTY_CART, brown), { items: [{ menuItemId: brown.id, quantity: 2 }], toppings: 0 }), EMPTY_CART);
});

const now = Date.parse("2027-01-01T20:00:00+07:00");
const sent = (id, status = "pending", sentAt = now) => ({ id, status, clientKey: `khoa-${id}`, total: 25000, sentAt });
const ids = (orders) => orders.map(({ id }) => id);

test("gọi thêm món không làm mất đơn đang chờ; đơn đã nhận hoặc đã huỷ thì thôi theo dõi", () => {
  const orders = [sent(1, "completed"), sent(2, "preparing"), sent(3, "cancelled"), sent(4, "ready")];
  assert.deepEqual(ids(waitingOrders(orders, now)), [2, 4]);
});

test("gửi đơn thứ hai thì vẫn theo dõi đơn đầu; gửi lại cùng khoá không thành hai dòng", () => {
  const both = keepOrder([sent(1, "preparing")], sent(2), now);
  assert.deepEqual(ids(both), [1, 2]);
  assert.deepEqual(ids(keepOrder(both, sent(2), now)), [1, 2]);
  assert.deepEqual(ids(keepOrder([sent(1, "completed")], sent(2), now)), [2]);
});

test("đơn quán quên bấm xong thì nửa ngày sau tự thôi hiện", () => {
  assert.deepEqual(ids(waitingOrders([sent(1, "preparing", now - 13 * 3_600_000), sent(2, "preparing", now - 3_600_000)], now)), [2]);
});

test("món của đơn nào xong thì đơn đó được báo trước, không thì báo đơn mới nhất", () => {
  assert.equal(mainOrder([sent(1, "ready"), sent(2)]).id, 1);
  assert.equal(mainOrder([sent(1, "preparing"), sent(2)]).id, 2);
  assert.equal(mainOrder([]), null);
});

test("cập nhật trạng thái đúng đơn", () => {
  const orders = updateOrder([sent(1), sent(2)], "khoa-1", { status: "ready" });
  assert.deepEqual(orders.map(({ status }) => status), ["ready", "pending"]);
});

test("khách đang chờ đơn lúc web lên bản mới vẫn thấy đơn: đọc được cách lưu cũ", () => {
  const { sentAt: _sentAt, ...old } = sent(7, "preparing");
  assert.deepEqual(readOrders({ orderResult: old }, now), [{ ...old, sentAt: now }]);
  assert.deepEqual(readOrders({ orderResult: { ...old, status: "completed" } }, now), []);
  assert.deepEqual(ids(readOrders({ orders: [sent(1), sent(2, "cancelled")] }, now)), [1]);
  assert.deepEqual(readOrders({}, now), []);
});
