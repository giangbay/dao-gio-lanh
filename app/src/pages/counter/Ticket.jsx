import { useState } from "react";
import Icon from "../../components/Icon.jsx";
import ReceiptButton from "../../components/ReceiptButton.jsx";
import { formatPrice } from "../../format.js";
import { PAYMENT_LABELS } from "../admin/orderActions.js";

function Stepper({ name, quantity, canAdd = true, onChange }) {
  return (
    <span className="stepper">
      <button type="button" aria-label={`Bớt ${name}`} disabled={quantity === 0} onClick={() => onChange(quantity - 1)}><Icon name="minus" /></button>
      <b key={quantity}>{quantity}</b>
      <button type="button" aria-label={`Thêm ${name}`} disabled={!canAdd} onClick={() => onChange(quantity + 1)}><Icon name="plus" /></button>
    </span>
  );
}

function getLineNote({ price, quantity, isSoldOut, isKept }) {
  if (!isSoldOut) return formatPrice(price * quantity);
  return isKept ? `${formatPrice(price * quantity)}, đã hết nên không gọi thêm được` : "Vừa báo hết, bạn bỏ món này";
}

/** Lưu đơn đang sửa: tổng mới và chênh lệch so với trước. */
function SaveChanges({ order, total, isSaving, isEmpty, onSave, onLeave }) {
  const difference = total - order.total;
  return (
    <>
      {difference !== 0 && (
        <p className="ticket-difference">
          <span>{order.payment ? (difference > 0 ? "Thu thêm của khách" : "Trả lại khách") : difference > 0 ? "Tăng so với lúc đầu" : "Giảm so với lúc đầu"}</span>
          <strong>{formatPrice(Math.abs(difference))}</strong>
        </p>
      )}
      <div>
        <button className="button button-outline" type="button" disabled={isSaving} onClick={onLeave}>Không sửa nữa</button>
        <button className="button" type="button" disabled={isSaving || isEmpty} onClick={onSave}><Icon name="check" />{isSaving ? "Đang lưu…" : "Lưu đơn"}</button>
      </div>
    </>
  );
}

/** Đơn đang gõ: các món, thông tin nhận món và ba nút tạo đơn theo cách khách trả tiền. */
export default function Ticket({ ticket, order, error, isSaving, onCreate, onSave, onLeave }) {
  const { lines, toppings, toppingPrice, total, count, fulfillment, change } = ticket;

  if (lines.length === 0 && !order) {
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
          {lines.length === 0 && <li className="ticket-none">Chưa còn món nào. Khách không lấy nữa thì bạn huỷ đơn ở bảng đơn.</li>}
          {lines.map((line) => (
            <li key={line.id} className={line.isSoldOut && !line.isKept ? "is-soldout" : undefined}>
              <span>
                <strong>{line.name}</strong>
                <small>{getLineNote(line)}</small>
              </span>
              <Stepper name={line.name} quantity={line.quantity} canAdd={line.canAdd} onChange={(next) => ticket.setQuantity(line.id, next)} />
            </li>
          ))}
          <li className="ticket-topping">
            <span><strong>Topping</strong><small>{formatPrice(toppingPrice)} một phần</small></span>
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
        {order ? (
          <SaveChanges order={order} total={total} isSaving={isSaving} isEmpty={lines.length === 0} onSave={onSave} onLeave={onLeave} />
        ) : (
          <div>
            <button className="button" type="button" disabled={isSaving} onClick={() => onCreate("cash")}><Icon name="cash" />Thu tiền mặt</button>
            <button className="button" type="button" disabled={isSaving} onClick={() => onCreate("transfer")}><Icon name="transfer" />Chuyển khoản</button>
            <button className="button button-outline" type="button" disabled={isSaving} onClick={() => onCreate(null)}>Tạo đơn, thu tiền sau</button>
          </div>
        )}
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

function ChangeHelper({ total, given, onGiven }) {
  const amounts = suggestCash(total);
  return (
    <div className="ticket-change">
      <h3>Khách đưa</h3>
      <div>
        {amounts.map((amount) => (
          <button key={amount} type="button" aria-pressed={given === amount} onClick={() => onGiven(amount)}>{amount / 1000}k</button>
        ))}
      </div>
      <p role="status">{given ? <>Trả lại <strong key={given}>{formatPrice(given - total)}</strong></> : "Bấm số tiền để tính tiền thừa"}</p>
    </div>
  );
}

/** Màn hình sau khi tạo đơn: mã đơn, tiền thừa, đơn tiếp theo. */
export function TicketDone({ order, onNext, onDeliver, onCancel, isSaving, error }) {
  const [given, setGiven] = useState(0);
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
      {order.payment === "cash" && <ChangeHelper total={order.total} given={given} onGiven={setGiven} />}
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      <button className="button" type="button" autoFocus onClick={onNext}><Icon name="plus" />Đơn tiếp theo</button>
      <ReceiptButton clientKey={order.clientKey} given={given} />
      <button className="button button-outline" type="button" disabled={isSaving} onClick={onDeliver}>
        <Icon name="check" />{order.payment ? "Đã giao món" : "Đã giao và thu tiền"}
      </button>
      <button className="order-cancel" type="button" disabled={isSaving} onClick={onCancel}>Huỷ đơn này</button>
    </div>
  );
}

/** Màn hình sau khi lưu đơn vừa sửa, nhắc phần tiền còn phải thu thêm hay trả lại. */
export function EditDone({ result, onClose }) {
  const difference = result.total - result.previousTotal;
  return (
    <div className="ticket-done" role="status">
      <span className="ticket-done-mark" aria-hidden="true"><Icon name="check" /></span>
      <h3>Đã lưu đơn #{result.id}</h3>
      <p>Tổng mới {formatPrice(result.total)}{!result.payment && ", thu khi giao món"}.</p>
      {result.payment && difference !== 0 && (
        <div className="ticket-change">
          <h3>{difference > 0 ? "Thu thêm của khách" : "Trả lại khách"}</h3>
          <p><strong>{formatPrice(Math.abs(difference))}</strong></p>
        </div>
      )}
      <button className="button" type="button" autoFocus onClick={onClose}>Về bảng đơn</button>
      {result.clientKey && <ReceiptButton clientKey={result.clientKey}>In hoá đơn mới</ReceiptButton>}
    </div>
  );
}
