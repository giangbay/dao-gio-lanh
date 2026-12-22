import { useEffect, useState } from "react";
import { fetchApi } from "../../api.js";
import { formatDate as formatDay } from "../../format.js";
import { ColumnsChart, useCountUp } from "./dashboard/charts.jsx";

const count = (value) => value.toLocaleString("vi-VN");
const CountUp = ({ value }) => count(useCountUp(value));

function formatDate(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("vi-VN", {
    day: "numeric",
    month: "short",
  });
}

export default function AdminAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchApi(`/admin/analytics/page-views?days=${days}`, {
      signal: controller.signal,
    })
      .then(setReport)
      .catch((requestError) => {
        if (requestError.name !== "AbortError") setError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [days]);

  return (
    <section className="admin-insight-page" id="phan-tich-truy-cap" data-section-label="Phân tích truy cập">
      <header className="admin-section-heading">
        <div>
          <span className="eyebrow">Thống kê truy cập</span>
          <h2>Lượt xem website</h2>
          <p>Thống kê lượt xem trang ghi nhận từ trình duyệt trong website.</p>
        </div>
        <label className="admin-analytics-range">
          <span>Khoảng thời gian</span>
          <select
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          >
            <option value={7}>7 ngày</option>
            <option value={30}>30 ngày</option>
            <option value={90}>90 ngày</option>
          </select>
        </label>
      </header>

      {loading && <p className="resource-message">Đang tải lượt truy cập…</p>}
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      {report && (
        <>
          <div className="admin-analytics-totals">
            <article>
              <span>Lượt xem trong {report.days} ngày</span>
              <strong><CountUp value={report.totalViews} /></strong>
            </article>
            <article>
              <span>Lượt xem hôm nay</span>
              <strong><CountUp value={report.todayViews} /></strong>
            </article>
          </div>
          <section className="admin-analytics-chart" id="luot-xem-theo-ngay" data-section-label="Lượt xem theo ngày">
            <header>
              <h3>Lượt xem theo ngày</h3>
              <span>{formatDate(report.startDate)} – {formatDate(report.endDate)}</span>
            </header>
            <ColumnsChart
              title="Lượt xem"
              currentName="theo ngày"
              series={report.dailyViews.map(({ date, views }) => ({ key: date, total: views }))}
              labels={report.dailyViews.map(({ date }) => ({
                short: formatDay(date, { day: "numeric", month: "numeric" }),
                long: formatDay(date, { weekday: "long", day: "numeric", month: "numeric" }),
              }))}
              emptyText="Chưa ghi nhận lượt xem nào trong khoảng này."
              formatTick={count}
              describe={({ total }) => `${count(total)} lượt xem`}
            />
          </section>
          <section className="admin-analytics-pages" id="trang-pho-bien" data-section-label="Trang được xem nhiều">
            <h3>Trang được xem nhiều</h3>
            {report.popularPages.length === 0 ? (
              <p className="resource-message">Chưa có lượt xem được ghi nhận.</p>
            ) : (
              <ol className="popular-pages">
                {report.popularPages.map(({ path, views }) => (
                  <li key={path}>
                    <a href={path} target="_blank" rel="noopener">{path === "/" ? "Trang chủ" : path}</a>
                    <span className="top-items-bar"><i style={{ width: `${(views / report.popularPages[0].views) * 100}%` }} /></span>
                    <strong>{count(views)}</strong>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <p className="admin-analytics-note">
            Đây là lượt xem trang, không phải số khách truy cập duy nhất. Trang quản trị và các trang đăng nhập được loại khỏi thống kê; không lưu địa chỉ IP hoặc thông tin cá nhân.
          </p>
        </>
      )}
    </section>
  );
}
