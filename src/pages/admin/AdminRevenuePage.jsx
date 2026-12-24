import { useEffect, useMemo, useState } from "react";
import { fetchApi } from "../../api.js";
import { formatDateTime } from "../../utils/format.js";
import { ColumnsChart, useCountUp } from "./dashboard/charts.jsx";

const MONTH_NAMES = [
  "Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6",
  "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12",
];

function formatPrice(amount) {
  return `${Number(amount).toLocaleString("vi-VN")}đ`;
}

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

const CountUp = ({ value }) => formatPrice(useCountUp(value));

export default function AdminRevenuePage() {
  const [month, setMonth] = useState(getCurrentMonth);
  const [selectedYear, setSelectedYear] = useState(() => getCurrentMonth().slice(0, 4));
  const [view, setView] = useState("daily");
  const [report, setReport] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loadingReport, setLoadingReport] = useState(true);
  const [loadingTransactions, setLoadingTransactions] = useState(true);
  const [reportError, setReportError] = useState("");
  const [transactionsError, setTransactionsError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchApi("/admin/revenue?month=" + month, { signal: controller.signal })
      .then(setReport)
      .catch((requestError) => {
        if (requestError.name !== "AbortError") setReportError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingReport(false);
      });
    return () => controller.abort();
  }, [month]);

  useEffect(() => {
    const controller = new AbortController();
    fetchApi("/orders", { signal: controller.signal })
      .then(({ revenue: revenueReport }) => {
        setTransactions(revenueReport?.transactions ?? []);
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") setTransactionsError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingTransactions(false);
      });
    return () => controller.abort();
  }, []);

  const rows = useMemo(() => {
    if (!report) return [];
    if (view === "monthly") {
      const byMonth = new Map(report.monthly.map((item) => [item.period, item]));
      return MONTH_NAMES.map((label, index) => {
        const period = `${report.year}-${String(index + 1).padStart(2, "0")}`;
        return { label, period, ...(byMonth.get(period) ?? { total: 0, orderCount: 0 }) };
      });
    }

    const [year, monthNumber] = month.split("-").map(Number);
    const daysInMonth = new Date(year, monthNumber, 0).getDate();
    const byDay = new Map(report.daily.map((item) => [item.period, item]));
    return Array.from({ length: daysInMonth }, (_, index) => {
      const day = String(index + 1).padStart(2, "0");
      const period = `${month}-${day}`;
      const label = new Intl.DateTimeFormat("vi-VN", {
        weekday: "short",
        day: "numeric",
        month: "numeric",
      }).format(new Date(`${period}T12:00:00`));
      return { label, period, ...(byDay.get(period) ?? { total: 0, orderCount: 0 }) };
    });
  }, [month, report, view]);

  const total = rows.reduce((sum, item) => sum + item.total, 0);
  const orderCount = rows.reduce((sum, item) => sum + item.orderCount, 0);
  const best = rows.reduce((top, item) => (item.total > (top?.total ?? 0) ? item : top), null);
  const maxRevenue = Math.max(1, ...rows.map((item) => item.total));
  const labels = rows.map((item) => ({
    short: view === "daily" ? String(Number(item.period.slice(8))) : `T${Number(item.period.slice(5))}`,
    long: item.label,
  }));
  const [showAll, setShowAll] = useState(false);

  return (
    <section className="admin-revenue-page" id="bao-cao-doanh-thu" data-section-label="Báo cáo doanh thu">
      <header className="admin-section-heading">
        <div>
          <span className="eyebrow">Báo cáo kinh doanh</span>
          <h2>Doanh thu</h2>
          <p>Tính các đơn đã giao, cả trên web và tại quầy, theo giờ Việt Nam.</p>
        </div>
      </header>

      <div className="revenue-report-toolbar">
        <div className="revenue-report-tabs" role="tablist" aria-label="Khoảng thời gian báo cáo">
          <button
            type="button"
            role="tab"
            aria-selected={view === "daily"}
            className={view === "daily" ? "is-active" : ""}
            onClick={() => setView("daily")}
          >
            Theo ngày
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "monthly"}
            className={view === "monthly" ? "is-active" : ""}
            onClick={() => setView("monthly")}
          >
            Theo tháng
          </button>
        </div>
        <label>
          {view === "daily" ? "Tháng cần xem" : "Năm cần xem"}
          <input
            type={view === "daily" ? "month" : "number"}
            min={view === "monthly" ? 1000 : undefined}
            max={view === "monthly" ? 9998 : undefined}
            value={view === "daily" ? month : selectedYear}
            onChange={(event) => {
              const value = event.target.value;
              if (view === "monthly") {
                setSelectedYear(value);
                if (!/^\d{4}$/.test(value) || Number(value) < 1000 || Number(value) > 9998) return;
              }
              const nextMonth = view === "daily"
                ? (/^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : "")
                : `${value}-${month.slice(5)}`;
              if (!nextMonth) return;
              setLoadingReport(true);
              setReportError("");
              setMonth(nextMonth);
              if (view === "daily") setSelectedYear(value.slice(0, 4));
            }}
          />
        </label>
      </div>

      {reportError && <p className="form-message form-message-error" role="alert">{reportError}</p>}
      {loadingReport && <p className="resource-message">Đang tải báo cáo…</p>}
      {!loadingReport && !reportError && report && (
        <>
          <div className="revenue-report-summary">
            <article>
              <span>{view === "daily" ? "Doanh thu trong tháng" : `Doanh thu năm ${report.year}`}</span>
              <strong><CountUp value={total} /></strong>
            </article>
            <article>
              <span>Đơn đã giao</span>
              <strong>{orderCount.toLocaleString("vi-VN")}</strong>
            </article>
            <article>
              <span>{view === "daily" ? "Ngày cao nhất" : "Tháng cao nhất"}</span>
              <strong>{best ? formatPrice(best.total) : "–"}</strong>
              {best && <small>{best.label}</small>}
            </article>
          </div>

          <section
            className="revenue-report-card"
            id="doanh-thu-theo-ky"
            data-section-label="Doanh thu theo kỳ"
            aria-label="Bảng doanh thu theo thời gian"
          >
            <div className="revenue-report-heading">
              <div>
                <h3>{view === "daily" ? "Doanh thu từng ngày" : "Doanh thu từng tháng"}</h3>
                <p>{view === "daily" ? month : report.year}</p>
              </div>
            </div>
            <ColumnsChart series={rows.map((item) => ({ key: item.period, total: item.total, orders: item.orderCount }))} labels={labels} currentName={view === "daily" ? "từng ngày" : "từng tháng"} />
            <details className="number-table">
            <summary>Xem bảng số</summary>
            <div className="table-scroll">
              <table className="revenue-report-table">
                <thead>
                  <tr><th>Thời gian</th><th>Đơn đã giao</th><th>Doanh thu</th><th>So sánh</th></tr>
                </thead>
                <tbody>
                  {rows.map((item) => (
                    <tr key={item.period}>
                      <td>{item.label}</td>
                      <td>{item.orderCount.toLocaleString("vi-VN")}</td>
                      <td>{formatPrice(item.total)}</td>
                      <td>
                        <span className="revenue-report-bar-track">
                          <span
                            className="revenue-report-bar"
                            style={{ width: `${(item.total / maxRevenue) * 100}%` }}
                          />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </details>
          </section>
        </>
      )}

      <section className="order-revenue-transactions" id="giao-dich-hoan-tat" data-section-label="Giao dịch hoàn tất">
        <h3>Đơn đã giao gần đây</h3>
        {transactionsError && (
          <p className="form-message form-message-error" role="alert">{transactionsError}</p>
        )}
        {loadingTransactions && <p className="resource-message">Đang tải giao dịch…</p>}
        {!loadingTransactions && !transactionsError && transactions.length === 0 ? (
          <p className="resource-message">Chưa giao đơn nào.</p>
        ) : !loadingTransactions && !transactionsError ? (
          <div className="table-scroll">
            <table className="order-revenue-table">
              <thead>
                <tr><th>Mã đơn</th><th>Thời gian</th><th>Khách hàng</th><th>Hình thức</th><th>Doanh thu</th></tr>
              </thead>
              <tbody>
                {transactions.slice(0, showAll ? undefined : 12).map((transaction) => (
                  <tr key={transaction.id}>
                    <td>#{transaction.id}</td>
                    <td>{formatDateTime(transaction.createdAt)}</td>
                    <td>
                      <strong>{transaction.customerName}</strong>
                      {transaction.customerPhone && <small>{transaction.customerPhone}</small>}
                    </td>
                    <td>
                      {transaction.fulfillment === "dine_in"
                        ? `Tại quán, bàn ${transaction.tableNumber}`
                        : "Mang đi"}
                    </td>
                    <td>{formatPrice(transaction.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!showAll && transactions.length > 12 && (
              <button className="button button-outline button-small" type="button" onClick={() => setShowAll(true)}>Xem cả {transactions.length} giao dịch</button>
            )}
          </div>
        ) : null}
      </section>
    </section>
  );
}
