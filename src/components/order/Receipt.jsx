import "../../styles/receipt.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fetchApi } from "../../api.js";
import { PHONE, SITE_NAME, SITE_URL, STREET, CAFE } from "../../data/cafe.js";
import { formatPrice } from "../../utils/format.js";
import { tableTitle } from "../../utils/tableLabel.js";
import Drawer from "../layout/Drawer.jsx";
import Icon from "../common/Icon.jsx";
import QrCode from "./QrCode.jsx";

const WIDTHS = [80, 58];
const WIDTH_KEY = "cafe448:kho-giay";
const PAID = { cash: "Đã thu tiền mặt", transfer: "Đã chuyển khoản" };
const number = (value) => Number(value).toLocaleString("vi-VN");
const PRINTED_AT = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export const receiptUrl = (clientKey) => `${SITE_URL}/hoa-don/${clientKey}`;

/** Tờ hoá đơn. Đơn chưa trả tiền thì ghi là phiếu tạm tính, để không nhầm với đã thanh toán. */
export function ReceiptPaper({ order, given = 0, width = 80, showQr = true }) {
  const isPaid = order.status === "completed" || (order.paidAmount > 0 && order.paidAmount === order.total);
  const count = order.items.reduce((sum, { quantity }) => sum + quantity, 0);
  const place = order.fulfillment !== "dine_in" ? "Mang đi" : order.tableNumber ? tableTitle(order.tableNumber) : "Tại quán";
  return (
    <article className="receipt" style={{ width: `${width}mm` }} data-narrow={width < 70 || undefined}>
      <header>
        <p className="receipt-brand">{SITE_NAME}</p>
        <p>{STREET}, {CAFE.address.district}, {CAFE.address.city}<br />ĐT {PHONE}</p>
      </header>
      <h2>{order.status === "cancelled" ? "Đơn đã huỷ" : isPaid ? "Hoá đơn thanh toán" : "Phiếu tạm tính"}</h2>
      <dl className="receipt-facts">
        <div><dt>Số</dt><dd>#{order.id}</dd></div>
        <div><dt>Ngày</dt><dd>{PRINTED_AT.format(new Date(order.createdAt))}</dd></div>
        <div><dt>Nhận món</dt><dd>{place}</dd></div>
        {order.customerName && !order.customerName.startsWith("Khách ") && <div><dt>Khách</dt><dd>{order.customerName}</dd></div>}
        {order.createdBy && <div><dt>Thu ngân</dt><dd>{order.createdBy}</dd></div>}
      </dl>
      <table>
        <thead><tr><th>Món</th><th>SL</th><th>Đơn giá</th><th>Tiền</th></tr></thead>
        <tbody>
          {order.items.map((item, index) => (
            <tr key={`${item.name}-${index}`}><td>{item.name}</td><td>{item.quantity}</td><td>{number(item.unitPrice)}</td><td>{number(item.quantity * item.unitPrice)}</td></tr>
          ))}
        </tbody>
      </table>
      <dl className="receipt-total">
        <div><dt>Tổng cộng ({count})</dt><dd>{formatPrice(order.total)}</dd></div>
        {given > order.total && (
          <>
            <div><dt>Khách đưa</dt><dd>{formatPrice(given)}</dd></div>
            <div><dt>Trả lại</dt><dd>{formatPrice(given - order.total)}</dd></div>
          </>
        )}
      </dl>
      <p className="receipt-paid">{order.status === "cancelled" ? "Không thu tiền" : isPaid ? PAID[order.payment] ?? "Đã thanh toán" : "Chưa thanh toán"}</p>
      {order.note && <p className="receipt-note">Ghi chú: {order.note}</p>}
      {showQr && order.clientKey && (
        <div className="receipt-qr">
          <QrCode text={receiptUrl(order.clientKey)} label={`Mã QR xem hoá đơn #${order.id}`} />
          <p>Quét để xem hoá đơn trên điện thoại</p>
        </div>
      )}
      <footer>Cảm ơn bạn đã ghé quán!<br />cafe448.com</footer>
    </article>
  );
}

function readWidth() {
  const saved = Number(window.localStorage.getItem(WIDTH_KEY));
  return WIDTHS.includes(saved) ? saved : WIDTHS[0];
}

/**
 * Bản dùng để in: nằm ngoài #root, chỉ hiện khi in, và khổ giấy vừa đúng chiều dài hoá đơn
 * để máy in nhiệt không nhả thừa giấy.
 */
function PrintCopy({ order, given, width, paperRef }) {
  useLayoutEffect(() => {
    const height = Math.ceil((paperRef.current.offsetHeight / 96) * 25.4) + 6;
    const style = document.createElement("style");
    style.textContent = `@page { size: ${width}mm ${height}mm; margin: 0; }`;
    document.head.append(style);
    document.body.classList.add("prints-receipt");
    return () => {
      style.remove();
      document.body.classList.remove("prints-receipt");
    };
  });
  return createPortal(<div className="receipt-print"><ReceiptPaper order={order} given={given} width={width} /></div>, document.body);
}

/** Xem trước và in hoá đơn. Truyền order khi đã có đủ thông tin, hoặc clientKey để hỏi máy chủ. */
export default function ReceiptSheet({ order: known, clientKey, given, onClose }) {
  const [loaded, setLoaded] = useState(null);
  const [error, setError] = useState("");
  const [width, setWidth] = useState(readWidth);
  const paperRef = useRef(null);
  const order = known ?? loaded;

  useEffect(() => {
    if (known) return;
    fetchApi(`/orders/receipt/${clientKey}`)
      .then((receipt) => setLoaded({ ...receipt, clientKey }))
      .catch((requestError) => setError(requestError.message));
  }, [known, clientKey]);

  function choose(next) {
    setWidth(next);
    window.localStorage.setItem(WIDTH_KEY, String(next));
  }

  return (
    <Drawer className="receipt-sheet" title={order ? `Hoá đơn #${order.id}` : "Hoá đơn"} onClose={onClose}>
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      {!order && !error && <p className="resource-message">Đang mở hoá đơn…</p>}
      {order && (
        <>
          <div className="receipt-desk"><div ref={paperRef}><ReceiptPaper order={order} given={given} width={width} /></div></div>
          <PrintCopy order={order} given={given} width={width} paperRef={paperRef} />
          <div className="receipt-actions">
            <div className="segmented" role="group" aria-label="Khổ giấy">
              {WIDTHS.map((value) => <button key={value} type="button" aria-pressed={width === value} onClick={() => choose(value)}>Giấy {value}mm</button>)}
            </div>
            <button className="button" type="button" autoFocus onClick={() => window.print()}><Icon name="print" />In hoá đơn</button>
          </div>
        </>
      )}
    </Drawer>
  );
}
