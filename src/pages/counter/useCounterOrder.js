import { useState } from "react";
import { fetchApi } from "../../api.js";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";

/** Gửi đơn từ tờ đơn ở quầy rồi giao, huỷ hoặc sang đơn tiếp theo. Dùng cho trang Tạo đơn và màn hình tablet. */
export function useCounterOrder(ticket, { reloadMenu, onNext }) {
  const { reload: reloadOrders } = useStaffOrders();
  const [done, setDone] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  async function run(work) {
    setError("");
    setIsSaving(true);
    try {
      await work();
    } catch (requestError) {
      setError(requestError.message);
      if (requestError.unavailable) await reloadMenu();
    } finally {
      setIsSaving(false);
      reloadOrders();
    }
  }

  function next() {
    setDone(null);
    setError("");
    onNext?.();
  }

  const create = (payment) => run(async () => {
    const { clientKey, fulfillment, tableNumber, customerName, customerPhone, note, toppings, lines, total } = ticket;
    const created = await fetchApi("/staff/orders", {
      method: "POST",
      body: JSON.stringify({
        clientKey, fulfillment, tableNumber, customerName, customerPhone, note, toppings, payment,
        items: lines.map((line) => ({ menuItemId: line.id, quantity: line.quantity })),
      }),
    });
    setDone({ ...created, paidAmount: 0, clientKey, expected: total });
    ticket.clear();
  });

  const setStatus = (status) => run(async () => {
    await fetchApi(`/orders/${done.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    next();
  });

  /** Bước xác nhận tiền. received = false: khách sẽ chuyển khoản, đang chờ tiền vào. given: số khách đưa, để in tiền thừa lên hoá đơn. */
  const pay = (method, received, given = 0) => run(async () => {
    const result = await fetchApi(`/orders/${done.id}/payment`, { method: "POST", body: JSON.stringify({ method, received }) });
    setDone((current) => ({ ...current, ...result, given, waiting: !received }));
  });

  function cancel() {
    const warning = done.paidAmount > 0 ? " Bạn nhớ trả lại tiền cho khách." : "";
    if (window.confirm(`Huỷ đơn #${done.id}?${warning}`)) setStatus("cancelled");
  }

  return { done, setDone, error, setError, isSaving, run, create, pay, next, deliver: () => setStatus(done.paidAmount === done.total ? "completed" : "served"), cancel };
}
