// Đơn tạo tại quầy. Phần mềm bán hàng trên máy POS sau này cũng gửi đơn vào đây.
import express from "express";
import { requireAuth, requireStaffOrAdmin } from "../auth.js";
import { asyncRoute, userError } from "../http.js";
import { CLIENT_KEY, getOrderByClientKey, priceItems, saveOrder, text } from "../orders.js";

const PAYMENTS = ["cash", "transfer"];
const WALK_IN = "Khách lẻ";

function readTicket(body = {}) {
  const ticket = {
    clientKey: body.clientKey,
    fulfillment: body.fulfillment,
    tableNumber: body.fulfillment === "dine_in" ? text(body.tableNumber) : "",
    customerName: text(body.customerName) || WALK_IN,
    customerPhone: text(body.customerPhone),
    note: text(body.note),
    payment: body.payment ?? null,
    toppings: body.toppings ?? 0,
  };
  const problem =
    (!CLIENT_KEY.test(ticket.clientKey ?? "") && "Đơn hàng không hợp lệ.") ||
    (!["dine_in", "takeaway"].includes(ticket.fulfillment) && "Vui lòng chọn tại quán hoặc mang đi.") ||
    (ticket.tableNumber.length > 20 && "Số bàn tối đa 20 ký tự.") ||
    (ticket.customerName.length > 120 && "Tên khách tối đa 120 ký tự.") ||
    (ticket.customerPhone && !/^[+\d().\s-]{7,40}$/.test(ticket.customerPhone) && "Số điện thoại chưa đúng.") ||
    (ticket.note.length > 300 && "Ghi chú tối đa 300 ký tự.") ||
    (ticket.payment !== null && !PAYMENTS.includes(ticket.payment) && "Cách trả tiền không hợp lệ.") ||
    (!(Number.isSafeInteger(ticket.toppings) && ticket.toppings >= 0 && ticket.toppings <= 99) && "Số topping không hợp lệ.");
  if (problem) throw userError(400, problem);
  return ticket;
}

export function createCounterRouter({ announceOrder }) {
  const router = express.Router();

  router.post("/api/staff/orders", requireAuth, requireStaffOrAdmin, asyncRoute(async (request, response) => {
    const { toppings, ...ticket } = readTicket(request.body);
    const sent = await getOrderByClientKey(ticket.clientKey);
    if (sent) {
      response.json(sent);
      return;
    }
    // Nhân viên đang đứng ở quầy nên không xét giờ mở cửa hay việc web tạm ngừng nhận đơn.
    const { items, total } = await priceItems(request.body.items, { maxQuantity: 99, toppings });
    const { isNew, ...order } = await saveOrder({
      ...ticket, items, total, channel: "counter", status: "preparing", createdBy: request.user.id,
    });
    response.status(isNew ? 201 : 200).json(order);
    if (isNew) announceOrder(order.id, "counter");
  }));

  return router;
}
