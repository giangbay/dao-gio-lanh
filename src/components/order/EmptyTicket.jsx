/** Đơn còn trống: tách cà phê đeo biển số nhà, khói bay nhẹ. */
export default function EmptyTicket() {
  return (
    <div className="ticket-empty">
      <svg className="empty-cup" viewBox="0 0 120 112" fill="none" aria-hidden="true">
        <g className="empty-cup-steam" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
          <path d="M43 34c-6-7 6-11 0-20" /><path d="M59 32c-6-8 6-13 0-24" /><path d="M75 34c-6-7 6-11 0-20" />
        </g>
        <path d="M90 56h7a13 13 0 0 1 0 26h-10" stroke="currentColor" strokeWidth="6" />
        <path d="M24 46h70v30a22 22 0 0 1-22 22H46a22 22 0 0 1-22-22z" fill="#fff" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" />
        <rect x="36" y="58" width="46" height="23" rx="6" fill="currentColor" />
        <rect x="38.5" y="60.5" width="41" height="18" rx="4" stroke="#fff" strokeWidth="1.6" />
        <text x="59" y="75" textAnchor="middle" fill="#fff">448</text>
        <path d="M14 106h90" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      </svg>
      <p><strong>Chưa có món nào</strong>Bấm dấu + ở món để thêm vào đơn. Bấm nhiều lần để tăng số ly.</p>
    </div>
  );
}
