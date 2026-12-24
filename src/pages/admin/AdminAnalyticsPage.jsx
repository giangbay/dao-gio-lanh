import { useEffect, useState } from "react";
import { fetchApi } from "../../api.js";
import "../../styles/insight.css";
import Icon from "../../components/common/Icon.jsx";
import { formatDate } from "../../utils/format.js";
import { ColumnsChart, useCountUp, VisitorsChart } from "./dashboard/charts.jsx";

const count = (value) => value.toLocaleString("vi-VN");
const shortDay = (date) => formatDate(date, { day: "numeric", month: "numeric" });
const RANGES = [7, 30, 90];

function Stat({ label, value, order, children }) {
  const shown = useCountUp(value);
  return (
    <article className="kpi" style={{ "--order": order }}>
      <h2>{label}</h2>
      <strong aria-label={count(value)}>{count(shown)}</strong>
      <p className="kpi-note">{children}</p>
    </article>
  );
}

const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : "0%");

export default function AdminAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchApi(`/admin/analytics/page-views?days=${days}`, { signal: controller.signal })
      .then(setReport)
      .catch((requestError) => requestError.name !== "AbortError" && setError(requestError.message))
      .finally(() => !controller.signal.aborted && setLoading(false));
    return () => controller.abort();
  }, [days]);

  const visitors = report?.visitors;
  const labels = (report?.dailyViews ?? []).map(({ date }) => ({ short: shortDay(date), long: formatDate(date, { weekday: "long", day: "numeric", month: "numeric" }) }));

  return (
    <div className="dash visits" id="phan-tich-truy-cap">
      <header className="page-head">
        <div>
          <h1>Lượt khách trên web</h1>
          <p>Ai mới ghé lần đầu, ai quay lại, và họ xem trang nào nhiều nhất.</p>
        </div>
        <div className="segmented" role="group" aria-label="Khoảng thời gian">
          {RANGES.map((value) => <button key={value} type="button" aria-pressed={days === value} onClick={() => setDays(value)}>{value} ngày</button>)}
        </div>
      </header>

      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      {!report && loading && <div className="dash-skeleton" aria-label="Đang tải lượt khách"><i /><i /><i /><i /></div>}
      {report && (
        <div className={`dash-body${loading ? " is-refreshing" : ""}`}>
          <div className="kpis visits-kpis">
            <Stat label={`Khách trong ${report.days} ngày`} value={visitors.total} order={0}>Mỗi người tính một lần, dù ghé nhiều ngày</Stat>
            <Stat label="Khách mới" value={visitors.fresh} order={1}>{percent(visitors.fresh, visitors.total)} số khách, mới ghé một ngày</Stat>
            <Stat label="Khách quay lại" value={visitors.returning} order={2}>{percent(visitors.returning, visitors.total)} số khách, đã ghé từ ngày khác</Stat>
            <Stat label="Lượt xem trang" value={report.totalViews} order={3}>Hôm nay {count(report.todayViews)} lượt</Stat>
          </div>

          <div className="visits-charts">
            <section className="panel" aria-labelledby="khach-theo-ngay">
              <header><h2 id="khach-theo-ngay">Khách theo ngày</h2><span>{shortDay(report.startDate)} đến {shortDay(report.endDate)}</span></header>
              <VisitorsChart daily={visitors.daily} labels={labels} />
              <p className="panel-note">{visitors.since ? `Bắt đầu đếm khách từ ${formatDate(visitors.since)}. Trước đó web chỉ đếm lượt xem trang.` : "Web bắt đầu đếm khách từ lần mở trang đầu tiên sau bản cập nhật này."}</p>
            </section>
            <section className="panel" aria-labelledby="khach-co-tai-khoan">
              <header><h2 id="khach-co-tai-khoan">Khách có tài khoản</h2><span>Ghé nhiều nhất trước</span></header>
              {visitors.accounts.length === 0 ? (
                <div className="panel-empty"><Icon name="user" /><p><strong>Chưa có ai đăng nhập</strong>Khách đăng nhập rồi xem web thì tên sẽ hiện ở đây.</p></div>
              ) : (
                <table className="visits-accounts">
                  <thead><tr><th scope="col">Khách</th><th scope="col">Số ngày ghé</th><th scope="col">Trang đã xem</th><th scope="col">Đơn</th><th scope="col">Lần cuối</th></tr></thead>
                  <tbody>
                    {visitors.accounts.map((person) => (
                      <tr key={person.id}><th scope="row">{person.name}</th><td>{person.days}</td><td>{count(person.views)}</td><td>{person.orders}</td><td>{shortDay(person.lastDate)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <div className="visits-charts">
            <section className="panel" aria-labelledby="luot-xem-theo-ngay">
              <header><h2 id="luot-xem-theo-ngay">Lượt xem trang theo ngày</h2></header>
              <ColumnsChart
                title="Lượt xem"
                currentName="theo ngày"
                series={report.dailyViews.map(({ date, views }) => ({ key: date, total: views }))}
                labels={labels}
                emptyText="Chưa ghi nhận lượt xem nào trong khoảng này."
                formatTick={count}
                describe={({ total }) => `${count(total)} lượt xem`}
              />
            </section>
            <section className="panel" aria-labelledby="trang-pho-bien">
              <header><h2 id="trang-pho-bien">Trang được xem nhiều</h2></header>
              {report.popularPages.length === 0 ? <p className="resource-message">Chưa có lượt xem được ghi nhận.</p> : (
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
          </div>
          <p className="panel-note">Khách được nhận ra bằng một mã ngẫu nhiên trong trình duyệt, nên xoá dữ liệu trình duyệt hay đổi máy thì thành khách mới, trừ khi đăng nhập. Máy từng đăng nhập tài khoản của quán không tính là khách. Web không lưu địa chỉ IP và không ghi khách nào xem trang nào.</p>
        </div>
      )}
    </div>
  );
}
