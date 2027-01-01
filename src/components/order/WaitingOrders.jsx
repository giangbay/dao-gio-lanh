import { SHORT_STATUS } from "../../utils/sentOrders.js";

/** Các đơn đã gửi còn đang chờ, mỗi đơn một dòng. Có onOpen thì bấm vào để xem đơn. */
export default function WaitingOrders({ orders, onOpen }) {
  if (orders.length === 0) return null;
  const Line = onOpen ? "button" : "span";
  return (
    <div className="waiting-orders" role="status">
      {orders.map(({ clientKey, id, status }) => (
        <Line key={clientKey} className={status === "ready" ? "is-ready" : undefined} {...(onOpen && { type: "button", onClick: onOpen })}>
          Đơn #{id} <b>{SHORT_STATUS[status] ?? "đã gửi"}</b>
        </Line>
      ))}
    </div>
  );
}
