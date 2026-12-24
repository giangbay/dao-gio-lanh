import "../../styles/counter.css";
import { useState } from "react";
import Drawer from "../../components/layout/Drawer.jsx";
import Icon from "../../components/common/Icon.jsx";
import { formatPrice } from "../../utils/format.js";
import { amountDue } from "./orderActions.js";

const NOTES = [10_000, 20_000, 50_000, 100_000, 200_000, 500_000];

/** Các tờ tiền khách hay đưa cho số tiền này: vừa đủ, rồi tới các mức tròn hơn. */
export function suggestCash(total) {
  return [...new Set([total, ...NOTES.map((note) => Math.ceil(total / note) * note)])].sort((a, b) => a - b).slice(0, 5);
}

/**
 * Bước xác nhận đã nhận tiền. Tiền mặt: bấm số khách đưa để biết tiền thừa. Chuyển khoản: mở ứng dụng ngân hàng xem tiền đã vào chưa,
 * chưa vào thì để đơn nằm chờ. Chỉ khi bấm nút xác nhận thì sổ thu tiền mới ghi.
 */
export function PaymentPanel({ order, isSaving, error, onPay }) {
  const due = amountDue(order);
  const [method, setMethod] = useState(order.payment === "transfer" ? "transfer" : "cash");
  const [given, setGiven] = useState(0);
  if (due < 0) {
    return (
      <div className="pay">
        <p className="pay-total"><span>Trả lại khách</span><strong>{formatPrice(-due)}</strong></p>
        <p className="pay-guide">Đơn bớt món sau khi đã thu tiền. Trả phần chênh cho khách rồi bấm xác nhận.</p>
        {error && <p className="form-message form-message-error" role="alert">{error}</p>}
        <button className="button" type="button" disabled={isSaving} onClick={() => onPay(order.payment ?? "cash", true)}><Icon name="check" />Đã trả lại {formatPrice(-due)}</button>
      </div>
    );
  }
  return (
    <div className="pay">
      <p className="pay-total"><span>{order.paidAmount > 0 ? "Thu thêm" : "Cần thu"}</span><strong>{formatPrice(due)}</strong></p>
      <div className="segmented pay-methods" role="group" aria-label="Cách khách trả tiền">
        <button type="button" aria-pressed={method === "cash"} onClick={() => setMethod("cash")}><Icon name="cash" />Tiền mặt</button>
        <button type="button" aria-pressed={method === "transfer"} onClick={() => setMethod("transfer")}><Icon name="transfer" />Chuyển khoản</button>
      </div>
      {method === "cash" ? (
        <>
          <p className="pay-label">Khách đưa</p>
          <div className="pay-notes">
            {suggestCash(due).map((amount) => (
              <button key={amount} type="button" aria-pressed={given === amount} onClick={() => setGiven(amount)}>{amount === due ? "Vừa đủ" : `${(amount / 1000).toLocaleString("vi-VN")}k`}</button>
            ))}
          </div>
          <p className="pay-change" role="status">{given > due ? <>Trả lại khách <strong key={given}>{formatPrice(given - due)}</strong></> : given === due ? "Không phải trả lại tiền thừa" : "Bấm số tiền khách đưa để tính tiền thừa"}</p>
        </>
      ) : (
        <ol className="pay-guide">
          <li>Khách chuyển đúng <b>{formatPrice(due)}</b>, nội dung ghi <b>448 {order.id}</b>.</li>
          <li>Bạn mở ứng dụng ngân hàng của quán, thấy tiền vào rồi mới xác nhận.</li>
        </ol>
      )}
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      <button className="button" type="button" disabled={isSaving} onClick={() => onPay(method, true, method === "cash" ? given : 0)}>
        <Icon name="check" />{isSaving ? "Đang ghi…" : `Xác nhận đã nhận ${formatPrice(due)}`}
      </button>
      {method === "transfer" && order.payment !== "transfer" && (
        <button className="button button-outline" type="button" disabled={isSaving} onClick={() => onPay("transfer", false)}>Tiền chưa vào, để đơn chờ</button>
      )}
    </div>
  );
}

export default function PaymentSheet({ order, actions, onClose }) {
  async function pay(method, received) {
    if (await actions.pay(order, method, received)) onClose();
  }
  return (
    <Drawer title={`Thu tiền đơn #${order.id}`} onClose={onClose} className="pay-drawer">
      <ul className="pay-items">
        {order.items.map((item, index) => <li key={index}><b>{item.quantity}</b><span>{item.name}</span><span>{formatPrice(item.unitPrice * item.quantity)}</span></li>)}
      </ul>
      <PaymentPanel order={order} isSaving={actions.updatingId === order.id} error={actions.error} onPay={pay} />
    </Drawer>
  );
}
