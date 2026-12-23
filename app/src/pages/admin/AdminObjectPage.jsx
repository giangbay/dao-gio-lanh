// Trang "Tham số & database" (/admin/object): chỉnh tham số bằng công tắc, thanh trượt; xem cấu trúc MySQL và số liệu từng bảng.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { fetchApi } from "../../api.js";
import Icon from "../../components/Icon.jsx";
import { useSite } from "../../context/SiteContext.jsx";
import { ColumnsChart, useCountUp } from "./dashboard/charts.jsx";

const TABS = { params: "Tham số", database: "Database" };

const number = (value) => Number(value).toLocaleString("vi-VN");
const bytes = (value) =>
  value >= 1_048_576
    ? `${(value / 1_048_576).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(value / 1024)).toLocaleString("vi-VN")} KB`;
const dayMonth = (date) => `${Number(date.slice(8))}/${Number(date.slice(5, 7))}`;
const timeOf = (value) => new Date(value).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" });

/** Tải dữ liệu một lần, gọi reload() để tải lại. */
function useLoad(path) {
  const [state, setState] = useState({ data: null, error: "", loading: true });
  const [round, setRound] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState((current) => ({ ...current, loading: true, error: "" }));
    fetchApi(path, { signal: controller.signal })
      .then((data) => setState({ data, error: "", loading: false }))
      .catch((error) => error.name !== "AbortError" && setState((current) => ({ ...current, error: error.message, loading: false })));
    return () => controller.abort();
  }, [path, round]);
  const reload = useCallback(() => setRound((current) => current + 1), []);
  return { ...state, setData: (data) => setState({ data, error: "", loading: false }), reload };
}

export default function AdminObjectPage() {
  const [search, setSearch] = useSearchParams();
  const tab = search.get("xem") === "database" ? "database" : "params";
  return (
    <div className="dash obj">
      <header className="dash-head">
        <div>
          <h1>Tham số &amp; database</h1>
          <p>chỉnh cách website chạy và xem dữ liệu được lưu thế nào.</p>
        </div>
      </header>
      <div className="dash-tools">
        <div className="segmented" role="group" aria-label="Phần cần xem">
          {Object.entries(TABS).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setSearch(key === "params" ? {} : { xem: key }, { replace: true })}>
              <Icon name={key === "params" ? "sliders" : "database"} />{label}
            </button>
          ))}
        </div>
      </div>
      {tab === "params" ? <ParamsTab /> : <DatabaseTab />}
    </div>
  );
}

// ---------- Tab Tham số ----------
function ParamsTab() {
  const { data, error, loading, setData } = useLoad("/admin/object");
  const { refreshSite } = useSite();
  const [draft, setDraft] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  // Bản nháp bắt đầu bằng giá trị đã lưu; mỗi lần lưu xong thì làm lại từ đầu.
  useEffect(() => {
    if (data) setDraft(Object.fromEntries(data.params.map(({ key, value }) => [key, value])));
  }, [data]);

  const changed = useMemo(() => (data ? data.params.filter(({ key, value }) => key in draft && draft[key] !== value).map(({ key }) => key) : []), [data, draft]);

  const save = useCallback(async () => {
    if (!changed.length || saving) return;
    setSaving(true);
    setMessage("");
    try {
      const next = await fetchApi("/admin/object", { method: "PUT", body: JSON.stringify({ values: Object.fromEntries(changed.map((key) => [key, draft[key]])) }) });
      setErrors({});
      setData(next);
      setMessage(`Đã lưu ${changed.length} tham số.`);
      if (changed.includes("orderingEnabled")) refreshSite();
    } catch (saveError) {
      setErrors(saveError.details ?? {});
      setMessage(saveError.message);
    } finally {
      setSaving(false);
    }
  }, [changed, draft, refreshSite, saving, setData]);

  // Ctrl S để lưu; rời trang khi còn thay đổi chưa lưu thì trình duyệt hỏi lại.
  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        save();
      }
    };
    const onLeave = (event) => {
      if (changed.length) event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [changed, save]);

  if (error && !data) return <p className="form-message form-message-error" role="alert">{error}</p>;
  if (loading && !data) return <div className="dash-skeleton" aria-label="Đang tải tham số"><i /><i /><i /></div>;

  const groups = [...new Set(data.params.map(({ group }) => group))];
  const set = (key, value) => setDraft((current) => ({ ...current, [key]: value }));

  return (
    <div className="dash-body obj-params">
      <div className="obj-grid">
        <div className="obj-groups">
          {groups.map((group, index) => (
            <section className="panel obj-group" key={group} style={{ "--order": index }} aria-labelledby={`nhom-${index}`}>
              <header><h2 id={`nhom-${index}`}>{group}</h2></header>
              {data.params.filter((param) => param.group === group).map((param) => (
                <Param key={param.key} param={param} value={draft[param.key] ?? param.value} saved={param.value}
                  error={errors[param.key]} onChange={(value) => set(param.key, value)} />
              ))}
            </section>
          ))}
          {data.updatedAt && <p className="panel-note">Lần lưu gần nhất: {timeOf(data.updatedAt)}</p>}
        </div>
        <PostGoal content={data.content} target={draft.postsPerWeek ?? data.content.target} />
      </div>

      <div className={`obj-savebar${changed.length ? " is-open" : ""}`} role="region" aria-label="Lưu tham số" aria-hidden={!changed.length && !message}>
        <p role="status">{changed.length ? `${changed.length} thay đổi chưa lưu` : message}</p>
        {changed.length > 0 && (
          <>
            <button type="button" className="button button-outline" onClick={() => { setDraft(Object.fromEntries(data.params.map(({ key, value }) => [key, value]))); setErrors({}); }}>Bỏ thay đổi</button>
            <button type="button" className="button" onClick={save} disabled={saving}>{saving ? "Đang lưu…" : "Lưu"}<kbd>Ctrl S</kbd></button>
          </>
        )}
      </div>
      {!changed.length && message && <p className="form-message obj-saved" role="status">{message}</p>}
    </div>
  );
}

function Param({ param, value, saved, error, onChange }) {
  const id = `tham-so-${param.key}`;
  const isChanged = value !== saved;
  return (
    <div className={`obj-param${isChanged ? " is-changed" : ""}${error ? " has-error" : ""}`}>
      <div className="obj-param-text">
        <label htmlFor={id}>{param.label}</label>
        <p id={`${id}-goi-y`}>{param.help}</p>
        {error && <p className="obj-param-error" role="alert">{error}</p>}
      </div>
      {param.type === "switch" ? (
        <div className="obj-control">
          <button id={id} type="button" role="switch" aria-checked={value} aria-describedby={`${id}-goi-y`} onClick={() => onChange(!value)}><span /></button>
          <span className="obj-value">{value ? "Bật" : "Tắt"}</span>
        </div>
      ) : (
        <div className="obj-control obj-range" style={{ "--fill": `${((value - param.min) / (param.max - param.min)) * 100}%` }}>
          <input id={id} type="range" min={param.min} max={param.max} step={param.step} value={value}
            aria-describedby={`${id}-goi-y`} aria-valuetext={`${value} ${param.unit}`} onChange={(event) => onChange(Number(event.target.value))} />
          <output htmlFor={id} className="obj-value"><b key={value}>{value}</b> {param.unit}</output>
          {value !== param.default && <button type="button" className="text-link obj-reset" onClick={() => onChange(param.default)}>Về mặc định ({param.default})</button>}
        </div>
      )}
    </div>
  );
}

/** Vòng tiến độ tuần này và cột 8 tuần. Kéo thanh mục tiêu là vòng đổi ngay, chưa cần lưu. */
function PostGoal({ content, target }) {
  const now = content.weeks.at(-1)?.posts ?? 0;
  const share = target ? Math.min(1, now / target) : 1;
  const shown = useCountUp(now);
  const reached = content.weeks.filter((week) => target && week.posts >= target).length;
  const labels = content.weeks.map(({ week }) => ({ short: dayMonth(week), long: `Tuần từ ${dayMonth(week)}` }));
  return (
    <section className="panel obj-goal" aria-labelledby="muc-tieu-bai">
      <header><h2 id="muc-tieu-bai">Bài blog theo tuần</h2></header>
      <div className="obj-ring-row">
        <svg className={`obj-ring${share >= 1 ? " is-done" : ""}`} viewBox="0 0 120 120" role="img" aria-label={`Tuần này ${now} trên ${target} bài`}>
          <circle className="track" cx="60" cy="60" r="50" />
          <circle className="fill" cx="60" cy="60" r="50" pathLength="100" style={{ strokeDashoffset: 100 - share * 100 }} />
          <text x="60" y="58" textAnchor="middle" className="big">{shown}</text>
          <text x="60" y="80" textAnchor="middle">trên {target} bài</text>
        </svg>
        <p>
          {target === 0 ? "Chưa đặt mục tiêu." : now >= target ? <><strong>Đủ mục tiêu tuần này.</strong> </> : <><strong>Còn {target - now} bài</strong> nữa là đủ tuần này. </>}
          {target > 0 && `${reached} trong 8 tuần gần nhất đạt mục tiêu.`}
        </p>
      </div>
      <ColumnsChart
        series={content.weeks.map(({ week, posts }) => ({ key: week, total: posts }))}
        labels={labels}
        currentName="8 tuần"
        title="Số bài blog mỗi tuần"
        formatTick={String}
        formatValue={(value) => `${value} bài`}
        describe={(item) => `${item.total} bài${target ? (item.total >= target ? ", đạt mục tiêu" : `, thiếu ${target - item.total}`) : ""}`}
        emptyText="Chưa có bài nào đăng trong 8 tuần qua."
      />
    </section>
  );
}

// ---------- Tab Database ----------
function DatabaseTab() {
  const { data, error, loading, reload } = useLoad("/admin/object/database");
  const [measure, setMeasure] = useState("rows");
  const [query, setQuery] = useState("");

  if (error && !data) return <p className="form-message form-message-error" role="alert">{error}</p>;
  if (loading && !data) return <div className="dash-skeleton" aria-label="Đang đọc database"><i /><i /><i /><i /></div>;

  const { totals, tables } = data;
  const valueOf = (table) => (measure === "rows" ? table.rows : table.dataBytes + table.indexBytes);
  const ranked = [...tables].sort((a, b) => valueOf(b) - valueOf(a) || a.name.localeCompare(b.name));
  const top = Math.max(1, valueOf(ranked[0] ?? { rows: 0, dataBytes: 0, indexBytes: 0 }));
  const words = query.trim().toLowerCase();
  const shownTables = words
    ? tables.filter((table) => [table.name, table.note, ...table.columns.map(({ name }) => name)].some((text) => text.toLowerCase().includes(words)))
    : tables;
  const links = tables.flatMap((table) => table.links.map((link) => ({ ...link, from: table.name })));

  return (
    <div className={`dash-body obj-db${loading ? " is-refreshing" : ""}`}>
      <div className="kpis obj-kpis">
        <Stat label="Bảng" value={totals.tables} order={0} note={`${totals.links} quan hệ khoá ngoại`} />
        <Stat label="Dòng dữ liệu" value={totals.rows} order={1} note="Đếm thật ở bảng nhỏ" />
        <Stat label="Dữ liệu" value={totals.dataBytes} format={bytes} order={2} note="Số ước tính của MySQL" />
        <Stat label="Chỉ mục" value={totals.indexes} order={3} note={`Chiếm ${bytes(totals.indexBytes)}`} />
      </div>

      <div className="dash-main">
        <section className="panel" aria-labelledby="bang-lon-nhat">
          <header>
            <h2 id="bang-lon-nhat">{measure === "rows" ? "Số dòng theo bảng" : "Dung lượng theo bảng"}</h2>
            <div className="segmented obj-small" role="group" aria-label="Đo theo">
              <button type="button" aria-pressed={measure === "rows"} onClick={() => setMeasure("rows")}>Số dòng</button>
              <button type="button" aria-pressed={measure === "size"} onClick={() => setMeasure("size")}>Dung lượng</button>
            </div>
          </header>
          <ol className="obj-bars" key={measure}>
            {ranked.map((table, index) => (
              <li key={table.name} style={{ "--order": index, "--share": `${(valueOf(table) / top) * 100}%` }}>
                <a href={`#bang-${table.name}`}>{table.name}</a>
                <span className="obj-bar" aria-hidden="true"><i /></span>
                <b>{measure === "rows" ? `${table.exact ? "" : "≈ "}${number(table.rows)}` : bytes(valueOf(table))}</b>
              </li>
            ))}
          </ol>
        </section>

        <section className="panel" aria-labelledby="quan-he">
          <header><h2 id="quan-he">Quan hệ giữa các bảng</h2><button type="button" className="text-link" onClick={reload}>Đọc lại</button></header>
          <p className="panel-note">Khoá ngoại giữ dữ liệu khớp nhau: xoá đơn thì món trong đơn cũng đi theo.</p>
          <ul className="obj-links">
            {links.map((link) => (
              <li key={link.name}>
                <code>{link.from}.{link.column}</code>
                <Icon name="arrowRight" />
                <code>{link.table}.{link.refColumn}</code>
              </li>
            ))}
          </ul>
          <p className="panel-note">MySQL {data.version}</p>
        </section>
      </div>

      <section className="panel" aria-labelledby="cac-bang">
        <header>
          <h2 id="cac-bang">Các bảng <b>{shownTables.length}</b></h2>
          <label className="obj-search">
            <Icon name="search" />
            <span className="visually-hidden">Tìm bảng hoặc cột</span>
            <input type="search" placeholder="Tìm bảng hoặc cột" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
        </header>
        <div className="obj-tables">
          {shownTables.map((table) => <TableCard key={table.name} table={table} />)}
          {!shownTables.length && <p className="panel-empty"><Icon name="search" /><span><strong>Không thấy bảng nào</strong>Thử tên cột, ví dụ “created_at”.</span></p>}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, format = number, order, note }) {
  const shown = useCountUp(value);
  return (
    <article className="kpi" style={{ "--order": order }}>
      <h2>{label}</h2>
      <strong aria-label={format(value)}>{format(shown)}</strong>
      <p className="kpi-note">{note}</p>
    </article>
  );
}

function TableCard({ table }) {
  return (
    <details className="obj-table" id={`bang-${table.name}`}>
      <summary>
        <span className="obj-table-name"><code>{table.name}</code><small>{table.note}</small></span>
        <span className="obj-table-meta">{table.exact ? "" : "≈ "}{number(table.rows)} dòng · {bytes(table.dataBytes + table.indexBytes)}</span>
      </summary>
      <div className="obj-table-body">
        <table>
          <caption className="visually-hidden">Các cột của bảng {table.name}</caption>
          <thead><tr><th scope="col">Cột</th><th scope="col">Kiểu</th><th scope="col">Bỏ trống</th><th scope="col">Khoá</th></tr></thead>
          <tbody>
            {table.columns.map((column) => (
              <tr key={column.name}>
                <th scope="row"><code>{column.name}</code></th>
                <td><code>{column.type}</code>{column.extra && <small> {column.extra.toLowerCase()}</small>}</td>
                <td>{column.nullable ? "Được" : "Không"}</td>
                <td>{{ PRI: "Khoá chính", UNI: "Không trùng", MUL: "Chỉ mục" }[column.key] ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>Chỉ mục</h3>
        <ul className="obj-indexes">
          {table.indexes.map((index) => (
            <li key={index.name}>
              <code>{index.name}</code>
              <span>({index.columns.join(", ")}){index.unique ? " · không trùng" : ""}</span>
              {index.use && <small>{index.use}</small>}
            </li>
          ))}
        </ul>
        {table.links.length > 0 && (
          <>
            <h3>Trỏ tới bảng khác</h3>
            <ul className="obj-indexes">
              {table.links.map((link) => <li key={link.name}><code>{link.column}</code><span>→ {link.table}.{link.refColumn}</span></li>)}
            </ul>
          </>
        )}
      </div>
    </details>
  );
}
