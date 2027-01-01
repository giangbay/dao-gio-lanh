import { useId } from "react";
import { STREET, TOPPING_PRICE } from "../../data/cafe.js";
import { useOrder } from "../../context/OrderContext.jsx";
import { formatPrice } from "../../utils/format.js";
import { tableLabel } from "../../utils/tableLabel.js";
import Icon from "../common/Icon.jsx";
import ReceiptButton from "./ReceiptButton.jsx";
import WaitingOrders from "./WaitingOrders.jsx";
import { focusStyle } from "../../utils/photoFocus.js";

const STATUS_MESSAGES = {
  pending: "Đơn đã tới quán, đang chờ nhân viên bắt đầu làm.",
  preparing: "Quán đang làm món cho bạn.",
  ready: "Món xong rồi, mời bạn ra quầy nhận!",
  completed: "Bạn đã nhận món. Cảm ơn bạn đã ghé quán!",
  cancelled: "Quán đã huỷ đơn này. Bạn hỏi nhân viên tại quầy hoặc đặt lại nhé.",
};
const FINISHED = ["completed", "cancelled"];

function Quantity({ name, value, max = 20, onChange }) {
  return (
    <div className="customer-order-quantity">
      <button type="button" aria-label={`Giảm số lượng ${name}`} disabled={value === 0} onClick={() => onChange(value - 1)}>−</button>
      <span>{value}</span>
      <button type="button" aria-label={`Tăng số lượng ${name}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}

function OrderSent({ cart, anotherLabel, onMore }) {
  const { result } = cart;
  const isDineIn = result.fulfillment === "dine_in";
  const message = result.status === "ready" && isDineIn
    ? "Món xong rồi, quán đang mang ra bàn cho bạn."
    : STATUS_MESSAGES[result.status] ?? STATUS_MESSAGES.pending;
  return (
    <div className="customer-order-thank-you" role="status">
      <span className={`order-confirmation-mark${result.status === "ready" ? " is-ready" : ""}`} aria-hidden="true"><Icon name="check" /></span>
      <h3>{result.includesProducts ? "Cảm ơn bạn đã đặt hàng!" : "Cảm ơn bạn đã đặt món!"}</h3>
      <p className="customer-order-status">{message}</p>
      {cart.error && <p className="form-message form-message-error" role="alert">{cart.error}</p>}
      <p>Tổng đơn: {formatPrice(result.total)}</p>
      {!FINISHED.includes(result.status) && (
        <p>
          {isDineIn
            ? `Quán mang món ra ${result.table ? tableLabel(result.table) : "bàn"}. Bạn trả tiền ở quầy, đọc mã đơn #${result.id}.`
            : `Bạn đọc mã đơn #${result.id} ở quầy, trả tiền và nhận món tại quán, ${STREET}.`}
        </p>
      )}
      {result.clientKey && result.status !== "cancelled" && <ReceiptButton clientKey={result.clientKey}>Xem hoá đơn</ReceiptButton>}
      <WaitingOrders orders={cart.waiting} />
      <button className="button" type="button" onClick={() => { cart.finish(); onMore?.(); }}>
        {anotherLabel ?? (result.includesProducts ? "Tiếp tục mua sắm" : "Tiếp tục xem menu")}
      </button>
    </div>
  );
}

function ContactFields({ cart, id }) {
  return (
    <>
      <label htmlFor={`${id}-name`}>Tên người nhận</label>
      <input id={`${id}-name`} value={cart.customerName} onChange={(event) => cart.setCustomerName(event.target.value)} minLength={2} maxLength={120} autoComplete="name" required />
      <label htmlFor={`${id}-phone`}>Số điện thoại</label>
      <input id={`${id}-phone`} type="tel" value={cart.customerPhone} onChange={(event) => cart.setCustomerPhone(event.target.value)} maxLength={40} autoComplete="tel" required />
      {!cart.isOnlyShopOrder && (
        <div className="segmented" role="group" aria-label="Nhận món">
          <button type="button" aria-pressed={cart.fulfillment === "takeaway"} onClick={() => cart.setFulfillment("takeaway")}>{cart.hasShopProducts ? "Nhận tại quán" : "Mang đi"}</button>
          <button type="button" aria-pressed={cart.fulfillment === "dine_in"} onClick={() => cart.setFulfillment("dine_in")}>Dùng tại quán</button>
        </div>
      )}
      {cart.fulfillment === "dine_in" && (
        <>
          <label htmlFor={`${id}-table`}>Số bàn</label>
          <input id={`${id}-table`} value={cart.tableNumber} onChange={(event) => cart.setTableNumber(event.target.value)} maxLength={20} required />
        </>
      )}
    </>
  );
}

/** Giỏ hàng của khách: dùng trong ngăn kéo trên website và ở cột phải của màn hình gọi món. */
export default function CustomerCart({ anotherLabel, onMore }) {
  const { cart, table, leaveTable } = useOrder();
  const id = useId(); // giỏ có thể hiện ở hai chỗ cùng lúc: ngăn kéo và điện thoại ở trang Cách đặt món
  if (cart.result) return <OrderSent cart={cart} anotherLabel={anotherLabel} onMore={onMore} />;

  return (
    <form className="cart-form" onSubmit={cart.submit}>
      <div className="cart-scroll customer-order-form">
        <WaitingOrders orders={cart.waiting} />
        <div className="customer-order-items">
          {cart.items.map((item) => (
            <div className="customer-order-item" key={item.id}>
              <img style={focusStyle(item.image)} src={item.image} alt="" loading="lazy" />
              <div>
                <strong>{item.name}</strong>
                <span>{formatPrice(item.price)}</span>
                {item.status === "soldout" && <span className="customer-order-soldout">Vừa hết, bạn bỏ món này nhé</span>}
              </div>
              <Quantity name={item.name} value={item.quantity} onChange={(quantity) => cart.updateQuantity(item.id, quantity)} />
            </div>
          ))}
          {!cart.isOnlyShopOrder && (
            <div className="customer-order-item is-topping">
              <div><strong>Thêm topping</strong><span>{formatPrice(TOPPING_PRICE)} một phần, ghi loại topping vào ghi chú</span></div>
              <Quantity name="topping" value={cart.toppings} onChange={cart.setToppings} />
            </div>
          )}
        </div>
        {cart.isAtTable ? (
          <p className="order-table">
            <span className="plate">{table.name}</span>
            <span><strong>Gọi cho {tableLabel(table.name)}</strong>Quán mang ra tận bàn.</span>
            <button className="text-link" type="button" onClick={leaveTable}>Đổi</button>
          </p>
        ) : <ContactFields cart={cart} id={id} />}
        <label htmlFor={`${id}-note`}>Ghi chú (không bắt buộc)</label>
        <textarea
          id={`${id}-note`}
          value={cart.note}
          onChange={(event) => cart.setNote(event.target.value)}
          maxLength={300}
          rows={2}
          placeholder={cart.isAtTable ? "Ví dụ: ít đường, ít đá" : "Ví dụ: ít đường, 15 phút nữa tôi tới lấy"}
        />
      </div>
      <div className="cart-pay">
        {(cart.error || !cart.canOrder) && <p className="form-message form-message-error" role="alert">{cart.error || cart.closedMessage}</p>}
        <div className="customer-order-total"><span>Tạm tính</span><strong key={cart.total}>{formatPrice(cart.total)}</strong></div>
        <button className="button customer-order-submit" type="submit" disabled={cart.isSubmitting || !cart.canOrder}>
          {cart.isSubmitting ? "Đang gửi đơn…" : cart.isAtTable ? "Gọi món" : "Gửi đơn cho quán"}
        </button>
        <p className="customer-order-note">
          {cart.isAtTable ? "Không cần đăng nhập. Bạn trả tiền ở quầy." : "Trả tiền ở quầy khi nhận món. Quán chưa giao tận nơi."}
        </p>
      </div>
    </form>
  );
}
