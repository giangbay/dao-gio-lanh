/** Đơn còn việc phải làm: chưa giao xong hoặc chưa thu đủ tiền. */
export const isOpenOrder = ({ status }) => ["awaiting_payment", "pending", "preparing", "ready", "served"].includes(status);
