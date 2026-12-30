// Luật của giỏ hàng khách: topping đi theo đồ uống, và món đã tới quán thì không gửi lần nữa.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cartAfterSent, changeQuantity, hasDrinks } from "../src/utils/cart.js";

const coffee = { id: 1, name: "Cà phê đen", category: "coffee", price: 22000, quantity: 1 };
const tea = { id: 2, name: "Trà gừng", category: "tea", price: 30000, quantity: 2 };
const beans = { id: 3, name: "Cà phê hạt", category: "coffee-goods", price: 200000, quantity: 1 };
const sent = (items, toppings = 0) => ({ id: 12, toppings, items: items.map(([menuItemId, quantity]) => ({ menuItemId, quantity })) });

test("bớt hết đồ uống thì topping cũng hết, không tính tiền vào món gọi sau", () => {
  assert.deepEqual(changeQuantity({ items: [coffee], toppings: 2 }, 1, 0), { items: [], toppings: 0 });
});

test("giỏ chỉ còn hàng mang về thì không còn topping, vì khách không thấy dòng đó để bớt", () => {
  assert.deepEqual(changeQuantity({ items: [coffee, beans], toppings: 2 }, 1, 0), { items: [beans], toppings: 0 });
});

test("còn đồ uống thì topping giữ nguyên, mỗi món tối đa 20", () => {
  assert.deepEqual(changeQuantity({ items: [coffee, tea], toppings: 2 }, 1, 0), { items: [tea], toppings: 2 });
  assert.deepEqual(changeQuantity({ items: [coffee, tea], toppings: 2 }, 1, 25), { items: [{ ...coffee, quantity: 20 }, tea], toppings: 2 });
});

test("giỏ lưu trong máy khách chỉ được lấy lại topping khi còn đồ uống", () => {
  assert.equal(hasDrinks([]), false);
  assert.equal(hasDrinks([beans]), false);
  assert.equal(hasDrinks([beans, tea]), true);
});

test("quán đã nhận đơn trước thì giỏ chỉ còn phần gọi thêm", () => {
  assert.deepEqual(
    cartAfterSent({ items: [{ ...coffee, quantity: 3 }, tea], toppings: 3 }, sent([[1, 1]], 1)),
    { items: [{ ...coffee, quantity: 2 }, tea], toppings: 2 },
  );
});

test("khách chỉ bớt món hoặc chỉ thêm topping thì giỏ trống: không có gì để gửi thành đơn mới", () => {
  assert.deepEqual(cartAfterSent({ items: [coffee], toppings: 0 }, sent([[1, 2]])), { items: [], toppings: 0 });
  assert.deepEqual(cartAfterSent({ items: [coffee], toppings: 2 }, sent([[1, 1]])), { items: [], toppings: 0 });
});
