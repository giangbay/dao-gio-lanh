import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchApi } from "../../api.js";
import Icon from "../../components/common/Icon.jsx";
import { ReceiptPaper } from "../../components/order/Receipt.jsx";

/** /hoa-don/<khoá>: hoá đơn khách mở từ mã QR. In ra hoặc lưu thành PDF bằng chính trình duyệt. */
export default function ReceiptPage() {
  const { clientKey } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    // Khách mở lại trang sau khi trả tiền thì phiếu tạm tính đổi thành hoá đơn.
    const load = () => fetchApi(`/orders/receipt/${clientKey}`).then(setOrder).catch((requestError) => setError(requestError.message));
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [clientKey]);

  return (
    <main className="receipt-page">
      {error && !order && <p role="alert">{error}</p>}
      {!order && !error && <p>Đang mở hoá đơn…</p>}
      {order && <ReceiptPaper order={order} />}
      <div className="receipt-page-actions">
        {order && <button className="button" type="button" onClick={() => window.print()}><Icon name="print" />In hoặc lưu PDF</button>}
        <Link className="button button-outline" to="/menu">Xem menu</Link>
      </div>
    </main>
  );
}
