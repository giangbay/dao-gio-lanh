import { lazy, Suspense, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "../common/Icon.jsx";

// Hoá đơn và mã QR chỉ tải khi có người bấm xem.
const ReceiptSheet = lazy(() => import("./Receipt.jsx"));

/** Nút mở hoá đơn: ở màn hình xong đơn, bảng đơn và giỏ hàng của khách. */
export default function ReceiptButton({ order, clientKey, given, className = "button button-outline", children = "In hoá đơn" }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button className={className} type="button" onClick={() => setIsOpen(true)}>
        {className.startsWith("button") && <Icon name="print" />}{children}
      </button>
      {/* Đặt ở ngoài cùng trang để kiểu chữ của khung chứa nút không lẫn vào tờ hoá đơn. */}
      {isOpen && createPortal(
        <Suspense fallback={null}>
          <ReceiptSheet order={order} clientKey={clientKey} given={given} onClose={() => setIsOpen(false)} />
        </Suspense>,
        document.body,
      )}
    </>
  );
}
