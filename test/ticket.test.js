// Tờ đơn ở quầy: phần tính toán, không cần trình duyệt hay MySQL.
import assert from "node:assert/strict";
import { test } from "node:test";
import { asRevision, withQuantity } from "../src/utils/ticket.js";

const draft = (lines, toppings = 0, more = {}) => ({ clientKey: "k", lines: lines.map(([id, quantity]) => ({ id, quantity })), toppings, note: "ít đá", ...more });
const quantities = ({ lines }) => lines.map(({ id, quantity }) => [id, quantity]);

test("quầy bỏ hết món thì topping cũng hết, không tính tiền vào món chọn sau", () => {
  const empty = withQuantity(draft([[4, 1]], 2), 4, 0);
  assert.deepEqual([quantities(empty), empty.toppings], [[], 0]);
  assert.equal(empty.note, "ít đá", "chỉ topping đi theo món, ghi chú giữ nguyên");
});

test("quầy bỏ một món mà còn món khác thì giữ topping; số ly nằm trong 0 tới 99", () => {
  const left = withQuantity(draft([[4, 1], [2, 1]], 2), 4, 0);
  assert.deepEqual([quantities(left), left.toppings], [[[2, 1]], 2]);
  assert.deepEqual(quantities(withQuantity(draft([[4, 1]]), 4, 150)), [[4, 99]]);
});

test("đang sửa đơn đã tạo thì topping của đơn vẫn hiện trên tờ đơn nên không tự bỏ", () => {
  assert.equal(withQuantity(draft([[4, 1]], 2, { seen: [10, 11] }), 4, 0).toppings, 2);
});

test("đơn đã lưu ở lần bấm trước: món cũ giữ dòng cũ, món thêm là dòng mới, topping cộng đúng", () => {
  const order = { items: [{ id: 10, menuItemId: 4, name: "Cà phê muối", quantity: 1 }, { id: 11, menuItemId: null, name: "Topping", quantity: 1 }] };
  assert.deepEqual(asRevision(order, draft([[4, 2], [9, 1]], 3)), {
    seen: [10, 11], toppings: 0,
    items: [{ itemId: 10, quantity: 2 }, { menuItemId: 9, quantity: 1 }, { itemId: 11, quantity: 3 }],
  });
  assert.deepEqual(asRevision(order, draft([[9, 1]], 0)), { seen: [10, 11], toppings: 0, items: [{ menuItemId: 9, quantity: 1 }] });
  assert.deepEqual(asRevision({ items: [order.items[0]] }, draft([[4, 1]], 2)), { seen: [10], toppings: 2, items: [{ itemId: 10, quantity: 1 }] });
});
