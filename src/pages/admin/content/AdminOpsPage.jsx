import { useApiResource } from "../../../api.js";
import ResourceStatus from "../../../components/common/ResourceStatus.jsx";
import { formatDateTime } from "../../../utils/format.js";
import { Heading, Pill } from "./parts.jsx";
import ShopSheet from "./ShopSheet.jsx";

const STATUSES = {
  ok: ["Xong", ""], run: ["Đang chạy", "is-info"], doing: ["Đang làm", "is-info"], next: ["Sắp tới", "is-muted"],
  wait: ["Chờ bạn", "is-warning"], no: ["Chưa có", "is-error"],
};
const isLink = (value) => /^https:\/\//.test(value ?? "");

function Status({ value, label }) {
  const [fallback, tone] = STATUSES[value] ?? STATUSES.next;
  return <Pill tone={tone}>{label || fallback}</Pill>;
}

export default function AdminOpsPage() {
  const { data, loading, error } = useApiResource("/admin/cms/ops");
  if (loading || error) return <section className="admin-insight-page"><ResourceStatus loading={loading} error={error} /></section>;
  const { site, posts, lighthouse, connections, plan, planTitle, teams, reports, updated, whiteboard } = data;

  return (
    <section className="admin-insight-page" id="lich-trinh-ket-noi" data-section-label="Lịch trình và kết nối">
      <Heading
        eyebrow="Vận hành"
        title="Lịch trình và kết nối"
        actions={isLink(whiteboard) && <a className="button button-outline" href={whiteboard} target="_blank" rel="noopener">Mở bảng kế hoạch</a>}
      >
        Kế hoạch, các đội tự động và những dịch vụ đang nối với website.
        {updated && ` Các đội cập nhật lúc ${formatDateTime(updated)}.`}
      </Heading>

      <div className="content-stats">
        <article><span>Website</span><strong>Hoạt động</strong><small>bản {site.commit || "?"} · chạy từ {formatDateTime(site.startedAt)}</small></article>
        <article><span>Bài trên blog</span><strong>{posts.published}</strong><small>{posts.scheduled} bài sắp đăng</small></article>
        {lighthouse && (
          <article><span>Điểm Google đo trên điện thoại</span><strong>{lighthouse.performance}/100</strong><small>tốc độ · SEO {lighthouse.seo}/100</small></article>
        )}
        <article>
          <span>Kết nối</span>
          <strong>{connections.filter(({ status }) => status === "ok").length}/{connections.length}</strong>
          <small>đang hoạt động</small>
        </article>
      </div>

      <ShopSheet />

      {plan.length > 0 && (
        <section className="content-group">
          <h3>{planTitle || "Kế hoạch"}</h3>
          <div className="ops-plan">
            {plan.map((week) => (
              <article className="content-panel" key={week.title}>
                <h4>{week.title}</h4>
                <ul>{(week.items ?? []).map((item) => <li key={item.text}><span>{item.text}</span><Status value={item.status} label={item.label} /></li>)}</ul>
              </article>
            ))}
          </div>
        </section>
      )}

      <div className="ops-columns">
        <section className="content-group">
          <h3>Đội tự động</h3>
          <ul className="content-panel ops-rows">
            {teams.map((team) => (
              <li key={team.name}>
                <div>
                  <strong>{team.name}</strong>
                  <span>{[team.schedule, team.desc].filter(Boolean).join(" · ")}</span>
                  {team.lastResult && <p>{team.lastResult}</p>}
                </div>
                <Pill tone={team.lastRun ? "" : "is-muted"}>{team.lastRun ? `Chạy ${formatDateTime(team.lastRun)}` : "Chưa chạy"}</Pill>
              </li>
            ))}
          </ul>
        </section>
        <section className="content-group">
          <h3>Kết nối</h3>
          <ul className="content-panel ops-rows">
            {connections.map((connection) => (
              <li key={connection.name}>
                <div>
                  <strong>{connection.name}</strong>
                  <span>{[connection.desc, connection.note].filter(Boolean).join(" · ")}</span>
                  {isLink(connection.href) && <a href={connection.href} target="_blank" rel="noopener">{connection.action || "Mở"}</a>}
                </div>
                <Status value={connection.status} label={connection.label} />
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="content-group">
        <h3>Báo cáo gần đây</h3>
        <ol className="content-panel ops-reports">
          {reports.slice(0, 8).map((report) => (
            <li key={`${report.at}${report.text}`}>
              <span>{formatDateTime(report.at)} · {report.who}</span>
              <p>{report.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </section>
  );
}
