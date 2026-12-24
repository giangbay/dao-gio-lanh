import { useEffect, useMemo, useState } from "react";
import { TOPPING_NAME, TOPPING_PRICE } from "../../data/cafe.js";
import { createClientKey } from "../../utils/clientKey.js";

const STORAGE_KEY = "cafe448:don-tai-quay";
const MAX_QUANTITY = 99;
const NAMELESS = ["Khách lẻ", "Khách tại bàn"];
const blank = () => ({
  clientKey: createClientKey(), lines: [], toppings: 0,
  fulfillment: "takeaway", tableNumber: "", customerName: "", customerPhone: "", note: "",
});

function readDraft() {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved?.lines) && saved.clientKey ? { ...blank(), ...saved } : blank();
  } catch {
    return blank();
  }
}

/**
 * Đơn đã tạo, mở ra để sửa. Món cũ mang theo itemId, tên và giá lúc gọi; món đã rời menu có mã riêng
 * để vẫn hiện trong đơn.
 */
function readOrder(order) {
  const topping = order.items.find(({ name }) => name === TOPPING_NAME);
  return {
    ...blank(),
    seen: order.items.map(({ id }) => id),
    toppingItem: topping ? { itemId: topping.id, price: topping.unitPrice } : null,
    toppings: topping?.quantity ?? 0,
    lines: order.items.filter((item) => item !== topping).map((item) => ({
      id: item.menuItemId ?? `cu-${item.id}`, quantity: item.quantity, itemId: item.id, name: item.name, price: item.unitPrice, ordered: item.quantity,
    })),
    fulfillment: order.fulfillment,
    tableNumber: order.tableNumber ?? "",
    customerName: NAMELESS.includes(order.customerName) ? "" : order.customerName,
    customerPhone: order.customerPhone,
    note: order.note,
  };
}

const clamp = (quantity) => Math.max(0, Math.min(MAX_QUANTITY, quantity));

/** Đơn đang gõ ở quầy (mở trang khác rồi quay lại vẫn còn), hoặc đơn đã tạo đang được sửa. */
export function useTicket(menu, order) {
  const [draft, setDraft] = useState(() => (order ? readOrder(order) : readDraft()));
  useEffect(() => {
    if (order) return;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Trình duyệt chặn lưu trữ thì đơn chỉ còn trong lúc mở trang này.
    }
  }, [draft, order]);

  const byId = useMemo(() => new Map(menu.map((item) => [item.id, item])), [menu]);
  // Món vừa bị ẩn khỏi menu thì tự rời khỏi đơn mới; đơn đã tạo thì giữ nguyên món khách đã gọi.
  const lines = draft.lines.filter(({ id, itemId }) => itemId || byId.has(id)).map(({ id, quantity, itemId, name, price, ordered = 0 }) => {
    const item = byId.get(id);
    const isSoldOut = item?.status !== "active";
    return { id, itemId, quantity, name: name ?? item.name, price: price ?? item.price, isSoldOut, canAdd: !isSoldOut || quantity < ordered, isKept: quantity <= ordered };
  });
  const toppingPrice = draft.toppingItem?.price ?? TOPPING_PRICE;
  const change = (changes) => setDraft((current) => ({ ...current, ...changes }));

  return {
    ...draft,
    lines,
    toppingPrice,
    count: lines.reduce((sum, { quantity }) => sum + quantity, 0),
    total: lines.reduce((sum, { price, quantity }) => sum + price * quantity, draft.toppings * toppingPrice),
    quantityOf: (id) => draft.lines.find((line) => line.id === id)?.quantity ?? 0,
    change,
    add: (id) => setDraft((current) => ({
      ...current,
      lines: current.lines.some((line) => line.id === id)
        ? current.lines.map((line) => (line.id === id ? { ...line, quantity: clamp(line.quantity + 1) } : line))
        : [...current.lines, { id, quantity: 1 }],
    })),
    setQuantity: (id, quantity) => setDraft((current) => ({
      ...current,
      lines: current.lines.map((line) => (line.id === id ? { ...line, quantity: clamp(quantity) } : line)).filter((line) => line.quantity > 0),
    })),
    setToppings: (toppings) => change({ toppings: clamp(toppings) }),
    clear: () => setDraft(blank()),
    /** Danh sách món theo dạng máy chủ cần. */
    toItems: () => [
      ...lines.map(({ id, itemId, quantity }) => (itemId ? { itemId, quantity } : { menuItemId: id, quantity })),
      ...(draft.toppingItem && draft.toppings > 0 ? [{ itemId: draft.toppingItem.itemId, quantity: draft.toppings }] : []),
    ],
    newToppings: draft.toppingItem ? 0 : draft.toppings,
  };
}
