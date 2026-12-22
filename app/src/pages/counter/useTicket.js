import { useEffect, useMemo, useState } from "react";
import { TOPPING_PRICE } from "../../cafe.js";
import { createClientKey } from "../../clientKey.js";

const STORAGE_KEY = "cafe448:don-tai-quay";
const MAX_QUANTITY = 99;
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

const clamp = (quantity) => Math.max(0, Math.min(MAX_QUANTITY, quantity));

/** Đơn đang gõ ở quầy. Mở trang khác rồi quay lại vẫn còn; đóng trình duyệt thì xoá. */
export function useTicket(menu) {
  const [draft, setDraft] = useState(readDraft);
  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Trình duyệt chặn lưu trữ thì đơn chỉ còn trong lúc mở trang này.
    }
  }, [draft]);

  const byId = useMemo(() => new Map(menu.map((item) => [item.id, item])), [menu]);
  // Món vừa bị ẩn khỏi menu thì tự rời khỏi đơn.
  const lines = draft.lines.filter(({ id }) => byId.has(id)).map(({ id, quantity }) => ({ item: byId.get(id), quantity }));
  const change = (changes) => setDraft((current) => ({ ...current, ...changes }));

  return {
    ...draft,
    lines,
    count: lines.reduce((sum, { quantity }) => sum + quantity, 0),
    total: lines.reduce((sum, { item, quantity }) => sum + item.price * quantity, draft.toppings * TOPPING_PRICE),
    quantityOf: (id) => draft.lines.find((line) => line.id === id)?.quantity ?? 0,
    change,
    add: (id) => setDraft((current) => ({
      ...current,
      lines: current.lines.some((line) => line.id === id)
        ? current.lines.map((line) => (line.id === id ? { id, quantity: clamp(line.quantity + 1) } : line))
        : [...current.lines, { id, quantity: 1 }],
    })),
    setQuantity: (id, quantity) => setDraft((current) => ({
      ...current,
      lines: current.lines.map((line) => (line.id === id ? { id, quantity: clamp(quantity) } : line)).filter((line) => line.quantity > 0),
    })),
    setToppings: (toppings) => change({ toppings: clamp(toppings) }),
    clear: () => setDraft(blank()),
  };
}
