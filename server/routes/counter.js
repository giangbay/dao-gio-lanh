// Đơn tạo tại quầy. Phần mềm bán hàng trên máy POS sau này cũng gửi đơn vào đây.
import express from "express";
import { requireAuth, requireStaffOrAdmin } from "../auth.js";
import { asyncRoute, userError } from "../lib/http.js";
import { CLIENT_KEY, getOrderByClientKey, priceItems, resendOrder, reviseOrder, saveOrder, text } from "../services/orders.js";

const PAYMENTS = ["cash", "transfer"];
const WALK_IN = "Khách lẻ";

function readTicket(body = {}, { isNew = true } = {}) {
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
    (isNew && !CLIENT_KEY.test(ticket.clientKey ?? "") && "Đơn hàng không hợp lệ.") ||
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
    // Bấm hai lần thì trả về đơn đã lưu; đã đổi món sau khi rớt mạng thì báo lỗi kèm đơn đó, máy quầy sẽ sửa đơn cho khớp.
    const answerSent = async (sent) => response.json({
      ...(await resendOrder(sent, { ...ticket, items: request.body.items, toppings })), payment: sent.payment,
    });
    const sent = await getOrderByClientKey(ticket.clientKey);
    if (sent) {
      await answerSent(sent);
      return;
    }
    // Nhân viên đang đứng ở quầy nên không xét giờ mở cửa hay việc web tạm ngừng nhận đơn.
    const { items, total } = await priceItems(request.body.items, { maxQuantity: 99, toppings });
    const { isNew, ...order } = await saveOrder({
      ...ticket, items, total, channel: "counter", status: "preparing", createdBy: request.user.id,
    });
    if (!isNew) {
      await answerSent(order);
      return;
    }
    response.status(201).json(order);
    announceOrder(order.id, "counter");
  }));

  router.put("/api/staff/orders/:id", requireAuth, requireStaffOrAdmin, asyncRoute(async (request, response) => {
    const id = Number(request.params.id);
    if (!Number.isSafeInteger(id) || id < 1) throw userError(400, "Đơn hàng không hợp lệ.");
    const { clientKey: _key, payment: _payment, ...details } = readTicket(request.body, { isNew: false });
    // Không gửi tên hay số điện thoại nghĩa là giữ như cũ, không phải xoá đi.
    for (const field of ["customerName", "customerPhone"]) if (request.body?.[field] === undefined) details[field] = null;
    const result = await reviseOrder(id, { ...details, seen: request.body.seen, items: request.body.items }, request.user);
    response.json(result);
    announceOrder(id, "updated");
  }));

  return router;
}
