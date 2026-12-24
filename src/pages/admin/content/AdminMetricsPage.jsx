import { useState } from "react";
import { fetchApi, useApiResource } from "../../../api.js";
import ResourceStatus from "../../../components/common/ResourceStatus.jsx";
import { formatDate } from "../../../utils/format.js";
import { formatCount, PLATFORMS, today } from "./labels.js";
import { Empty, Field, Heading, Options } from "./parts.jsx";

const NUMBERS = {
  posts: "Số bài đã đăng", views: "Lượt xem", followers: "Tổng người theo dõi", newFollowers: "Theo dõi mới",
  clicks: "Lượt bấm về website", orders: "Đơn từ nền tảng này",
};
const dayMonth = (week) => week.split("-").slice(1).reverse().join("/");

function mondayOf(date) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}
const blankRow = () => ({ week: mondayOf(today()), platform: "facebook", posts: "", views: "", followers: "", newFollowers: "", clicks: "", orders: "", note: "" });

/** Mỗi tuần một thanh ngang kèm con số, nên không cần chú giải hay rê chuột. */
function WeeklyBars({ title, rows, metric }) {
  const max = Math.max(1, ...rows.map((row) => row[metric]));
  return (
    <section className="admin-analytics-chart">
      <header><h3>{title}</h3></header>
      <ol>
        {rows.map((row) => (
          <li key={row.week}>
            <time dateTime={row.week}>{dayMonth(row.week)}</time>
            <span className="admin-analytics-bar"><span style={{ width: `${(row[metric] / max) * 100}%` }} /></span>
            <strong>{formatCount(row[metric])}</strong>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function AdminMetricsPage() {
  const { data: rows, loading, error, setData } = useApiResource("/admin/cms/metrics");
  const [platform, setPlatform] = useState("");
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const shown = rows
    .filter((row) => !platform || row.platform === platform)
    .sort((a, b) => b.week.localeCompare(a.week) || a.platform.localeCompare(b.platform));
  const weeks = [...new Set(shown.map((row) => row.week))].slice(0, 12).reverse().map((week) => {
    const ofWeek = shown.filter((row) => row.week === week);
    const total = (key) => ofWeek.reduce((sum, row) => sum + row[key], 0);
    return { week, views: total("views"), clicks: total("clicks") };
  });

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      const saved = await fetchApi("/admin/cms/metrics", { method: "POST", body: JSON.stringify({ ...form, week: mondayOf(form.week) }) });
      setData((current) => [saved, ...current.filter((row) => row.id !== saved.id)]);
      setForm(null);
    } catch (requestError) {
      setProblem(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Xoá số liệu ${PLATFORMS[form.platform]} tuần ${formatDate(form.week)}?`)) return;
    try {
      await fetchApi(`/admin/cms/metrics/${form.id}`, { method: "DELETE" });
      setData((current) => current.filter((row) => row.id !== form.id));
      setForm(null);
    } catch (requestError) {
      setProblem(requestError.message);
    }
  }

  const change = (key) => ({ target }) => setForm((current) => ({ ...current, [key]: target.value }));

  return (
    <section className="admin-insight-page" id="so-lieu-mang-xa-hoi" data-section-label="Số liệu theo tuần">
      <Heading
        eyebrow="Theo dõi"
        title="Số liệu theo tuần"
        actions={!form && <button className="button" type="button" onClick={() => setForm(blankRow())}>Nhập số liệu tuần</button>}
      >
        Cuối tuần, mở từng ứng dụng xem số liệu 7 ngày rồi ghi lại ở đây để biết kênh nào có ích.
      </Heading>
      <ResourceStatus loading={loading} error={error || problem} />

      {form && (
        <form className="content-panel metric-form" onSubmit={submit}>
          <Field label="Tuần (tính từ thứ Hai)"><input type="date" required value={form.week} disabled={Boolean(form.id)} onChange={change("week")} /></Field>
          <Field label="Nền tảng">
            <select value={form.platform} disabled={Boolean(form.id)} onChange={change("platform")}><Options from={PLATFORMS} /></select>
          </Field>
          {Object.entries(NUMBERS).map(([key, label]) => (
            <Field key={key} label={label}>
              <input type="number" inputMode="numeric" min={key === "newFollowers" ? undefined : 0} placeholder="0" value={form[key]} onChange={change(key)} />
            </Field>
          ))}
          <div className="metric-form-note"><Field label="Ghi chú"><input maxLength={500} value={form.note} onChange={change("note")} /></Field></div>
          <div className="content-actions">
            <button className="button" type="submit" disabled={busy}>{busy ? "Đang lưu…" : "Lưu số liệu"}</button>
            <button className="button button-outline" type="button" onClick={() => setForm(null)}>Thôi</button>
            {form.id && <button className="content-delete" type="button" onClick={remove}>Xoá dòng này</button>}
          </div>
        </form>
      )}

      {!loading && !error && rows.length === 0 && !form && <Empty>Chưa có số liệu tuần nào.</Empty>}
      {rows.length > 0 && (
        <>
          <div className="content-filters">
            <select aria-label="Nền tảng" value={platform} onChange={(event) => setPlatform(event.target.value)}>
              <option value="">Mọi nền tảng</option>
              <Options from={PLATFORMS} />
            </select>
          </div>
          <div className="ops-columns">
            <WeeklyBars title="Lượt xem mỗi tuần" rows={weeks} metric="views" />
            <WeeklyBars title="Lượt bấm về website" rows={weeks} metric="clicks" />
          </div>
          <div className="content-panel content-table">
            <table>
              <thead>
                <tr><th>Tuần</th><th>Nền tảng</th><th>Bài</th><th>Lượt xem</th><th>Theo dõi</th><th>Mới</th><th>Bấm về web</th><th>Đơn</th><th><span className="visually-hidden">Sửa</span></th></tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <tr key={row.id}>
                    <td>{dayMonth(row.week)}</td>
                    <td>{PLATFORMS[row.platform]}</td>
                    <td>{formatCount(row.posts)}</td>
                    <td>{formatCount(row.views)}</td>
                    <td>{formatCount(row.followers)}</td>
                    <td>{row.newFollowers > 0 ? "+" : ""}{formatCount(row.newFollowers)}</td>
                    <td>{formatCount(row.clicks)}</td>
                    <td>{formatCount(row.orders)}</td>
                    <td><button type="button" onClick={() => setForm(row)} aria-label={`Sửa ${PLATFORMS[row.platform]} tuần ${formatDate(row.week)}`}>Sửa</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
