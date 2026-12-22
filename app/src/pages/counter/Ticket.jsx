import { useState } from "react";
import { TOPPING_PRICE } from "../../cafe.js";
import Icon from "../../components/Icon.jsx";
import { formatPrice } from "../../format.js";
import { PAYMENT_LABELS } from "../admin/orderActions.js";

function Stepper({ name, quantity, onChange }) {
  return (
    <span className="stepper">
      <button type="button" aria-label={`Bớt ${name}`} disabled={quantity === 0} onClick={() => onChange(quantity - 1)}><Icon name="minus" /></button>
      <b key={quantity}>{quantity}</b>
      <button type="button" aria-label={`Thêm ${name}`} onClick={() => onChange(quantity + 1)}><Icon name="plus" /></button>
    </span>
  );
}

/** Đơn đang gõ: các món, thông tin nhận món và ba nút tạo đơn theo cách khách trả tiền. */
export default function Ticket({ ticket, error, isSaving, onCreate }) {
  const { lines, toppings, total, count, fulfillment, change } = ticket;

  if (lines.length === 0) {
    return (
      <div className="ticket-empty">
        <Icon name="receipt" />
        <p><strong>Chưa có món nào</strong>Bấm vào món để thêm vào đơn. Bấm nhiều lần để tăng số ly.</p>
      </div>
    );
  }

  return (
    <div className="ticket-form">
      <div className="ticket-scroll">
        <ul className="ticket-lines">
          {lines.map(({ item, quantity }) => (
            <li key={item.id} className={item.status === "soldout" ? "is-soldout" : undefined}>
              <span>
                <strong>{item.name}</strong>
                <small>{item.status === "soldout" ? "Vừa báo hết, bạn bỏ món này" : formatPrice(item.price * quantity)}</small>
              </span>
              <Stepper name={item.name} quantity={quantity} onChange={(next) => ticket.setQuantity(item.id, next)} />
            </li>
          ))}
          <li className="ticket-topping">
            <span><strong>Topping</strong><small>{formatPrice(TOPPING_PRICE)} một phần</small></span>
            <Stepper name="topping" quantity={toppings} onChange={ticket.setToppings} />
          </li>
        </ul>

        <div className="ticket-details">
          <div className="segmented" role="group" aria-label="Cách nhận món">
            <button type="button" aria-pressed={fulfillment === "takeaway"} onClick={() => change({ fulfillment: "takeaway" })}>Mang đi</button>
            <button type="button" aria-pressed={fulfillment === "dine_in"} onClick={() => change({ fulfillment: "dine_in" })}>Tại quán</button>
          </div>
          {fulfillment === "dine_in" && (
            <label className="ticket-table">
              <span>Bàn</span>
              <input value={ticket.tableNumber} maxLength={20} autoComplete="off" placeholder="Số bàn, có thể bỏ trống" onChange={(event) => change({ tableNumber: event.target.value })} />
            </label>
          )}
          <label>
            <span>Ghi chú</span>
            <input value={ticket.note} maxLength={300} autoComplete="off" placeholder="Ít đường, ít đá…" onChange={(event) => change({ note: event.target.value })} />
          </label>
          <details open={Boolean(ticket.customerName || ticket.customerPhone)}>
            <summary>Tên và số điện thoại khách</summary>
            <label><span>Tên</span><input value={ticket.customerName} maxLength={120} autoComplete="off" placeholder="Khách lẻ" onChange={(event) => change({ customerName: event.target.value })} /></label>
            <label><span>Điện thoại</span><input type="tel" value={ticket.customerPhone} maxLength={40} autoComplete="off" placeholder="Không bắt buộc" onChange={(event) => change({ customerPhone: event.target.value })} /></label>
          </details>
        </div>
      </div>

      <div className="ticket-pay">
        {error && <p className="form-message form-message-error" role="alert">{error}</p>}
        <p><span>{count} món{toppings > 0 && `, ${toppings} topping`}</span><strong>{formatPrice(total)}</strong></p>
        <div>
          <button className="button" type="button" disabled={isSaving} onClick={() => onCreate("cash")}><Icon name="cash" />Thu tiền mặt</button>
          <button className="button" type="button" disabled={isSaving} onClick={() => onCreate("transfer")}><Icon name="transfer" />Chuyển khoản</button>
          <button className="button button-outline" type="button" disabled={isSaving} onClick={() => onCreate(null)}>Tạo đơn, thu tiền sau</button>
        </div>
      </div>
    </div>
  );
}

const NOTES = [10_000, 20_000, 50_000, 100_000, 200_000, 500_000];

/** Các tờ tiền khách hay đưa cho đơn này: đủ trả, tối đa bốn lựa chọn. */
function suggestCash(total) {
  const rounded = NOTES.map((note) => Math.ceil(total / note) * note);
  return [...new Set(rounded)].filter((amount) => amount > total).sort((a, b) => a - b).slice(0, 4);
}

function ChangeHelper({ total }) {
  const [given, setGiven] = useState(0);
  const amounts = suggestCash(total);
  return (
    <div className="ticket-change">
      <h3>Khách đưa</h3>
      <div>
        {amounts.map((amount) => (
          <button key={amount} type="button" aria-pressed={given === amount} onClick={() => setGiven(amount)}>{amount / 1000}k</button>
        ))}
      </div>
      <p role="status">{given ? <>Trả lại <strong key={given}>{formatPrice(given - total)}</strong></> : "Bấm số tiền để tính tiền thừa"}</p>
    </div>
  );
}

/** Màn hình sau khi tạo đơn: mã đơn, tiền thừa, đơn tiếp theo. */
export function TicketDone({ order, onNext, onDeliver, onCancel, isSaving, error }) {
  return (
    <div className="ticket-done" role="status">
      <span className="ticket-done-mark" aria-hidden="true"><Icon name="check" /></span>
      <h3>Đơn #{order.id}</h3>
      <p>{formatPrice(order.total)}, {order.payment ? PAYMENT_LABELS[order.payment].toLowerCase() : "chưa thu tiền"}. Đơn đang ở cột Đang làm.</p>
      {order.total !== order.expected && (
        <p className="form-message form-message-error" role="alert">
          Tổng tiền đã lưu khác với lúc bạn bấm ({formatPrice(order.expected)}). Bạn xem lại đơn #{order.id} ở bảng đơn trước khi thu tiền.
        </p>
      )}
      {order.payment === "cash" && <ChangeHelper total={order.total} />}
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      <button className="button" type="button" autoFocus onClick={onNext}><Icon name="plus" />Đơn tiếp theo</button>
      <button className="button button-outline" type="button" disabled={isSaving} onClick={onDeliver}>
        <Icon name="check" />{order.payment ? "Đã giao món" : "Đã giao và thu tiền"}
      </button>
      <button className="order-cancel" type="button" disabled={isSaving} onClick={onCancel}>Huỷ đơn này</button>
    </div>
  );
}
