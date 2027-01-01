// Các đơn khách đã gửi từ máy này, cũ trước mới sau. Khách gọi thêm thì có thể có vài đơn cùng chờ.
const FINISHED = ["completed", "cancelled"];
// Quán quên bấm xong thì đơn không nằm mãi trong máy khách.
const LASTS = 12 * 60 * 60 * 1000;

export const SHORT_STATUS = {
  pending: "đã gửi",
  preparing: "đang làm",
  ready: "món đã xong",
  completed: "đã nhận món",
  cancelled: "đã huỷ",
};

export const isFinished = ({ status }) => FINISHED.includes(status);

export const waitingOrders = (orders, now = Date.now()) =>
  orders.filter((order) => !isFinished(order) && now - order.sentAt < LASTS);

/** Nhớ thêm đơn vừa gửi; đơn cũ còn chờ thì vẫn giữ. */
export const keepOrder = (orders, order, now = Date.now()) => [
  ...waitingOrders(orders, now).filter(({ clientKey }) => clientKey !== order.clientKey),
  { ...order, sentAt: order.sentAt ?? now },
];

export const updateOrder = (orders, clientKey, changes) =>
  orders.map((order) => (order.clientKey === clientKey ? { ...order, ...changes } : order));

/** Đơn đáng báo nhất: đơn có món đã xong, không thì đơn mới nhất. */
export const mainOrder = (orders) => orders.find(({ status }) => status === "ready") ?? orders.at(-1) ?? null;

/** Đơn đã lưu trong trình duyệt. orderResult là cách lưu cũ, chỉ nhớ một đơn. */
export function readOrders({ orders, orderResult } = {}, now = Date.now()) {
  const saved = Array.isArray(orders) ? orders : orderResult ? [orderResult] : [];
  return waitingOrders(saved.map((order) => ({ ...order, sentAt: order.sentAt ?? now })), now);
}
