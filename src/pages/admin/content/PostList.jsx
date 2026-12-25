// Danh sách bài ở trang Bài viết: xem theo kế hoạch, hoặc mọi bài đã có trên blog kèm lượt xem 30 ngày.
import { useState } from "react";
import { formatDate } from "../../../utils/format.js";
import { formatCount, PLAN_TONES, PLATFORMS, POST_STATUSES } from "./labels.js";
import { Empty } from "./parts.jsx";
import { dayName, shortDay } from "./planDays.js";

const PAGE = 20;

function Row({ entry, isOpen, onOpen, views, isLibrary }) {
  const { item } = entry;
  const [status, tone] = item ? [item.status, PLAN_TONES[item.status]] : entry.kind === "own"
    ? [entry.status === "published" ? "Đã đăng" : POST_STATUSES[entry.status], entry.live ? "plan-published" : "plan-idea"]
    : [entry.live ? "Đã đăng" : "Chưa đăng", entry.live ? "plan-published" : "plan-waiting"];
  return (
    <li>
      <button type="button" className="post-row" aria-pressed={isOpen} data-key={entry.key} onClick={() => onOpen(entry.key)}>
        {entry.cover ? <img src={entry.cover} alt="" loading="lazy" width="72" height="72" /> : <span className="post-row-blank" aria-hidden="true">448</span>}
        <span className="post-row-copy">
          <strong>{entry.title}</strong>
          <span className="post-row-facts">
            {isLibrary
              ? <span>{entry.date ? formatDate(entry.date) : "Chưa có ngày"}</span>
              : <span>{entry.date ? `${dayName(entry.date)} ${shortDay(entry.date)}` : "Chưa có ngày"}</span>}
            {isLibrary && entry.live && <span>{views > 0 ? `${formatCount(views)} lượt xem` : "Chưa có lượt xem"}</span>}
            {!(isLibrary && entry.live) && <b className={`plan-status ${tone ?? "plan-idea"}`}>{status}</b>}
            {entry.kind === "own" && <span>{entry.platform === "web" ? "Bạn viết" : PLATFORMS[entry.platform]}</span>}
          </span>
        </span>
      </button>
    </li>
  );
}

const Group = ({ title, note, entries, ...rest }) => entries.length > 0 && (
  <section className="post-group" aria-label={title}>
    <h3>{title} <span>{entries.length}</span></h3>
    {note && <p>{note}</p>}
    <ul>{entries.map((entry) => <Row key={entry.key} entry={entry} isOpen={entry.key === rest.chosen} onOpen={rest.onOpen} />)}</ul>
  </section>
);

export default function PostList({ planned, library, views, today, approval, chosen, onOpen, mode, onMode }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [order, setOrder] = useState("new");
  const [count, setCount] = useState(PAGE);
  const word = search.trim().toLowerCase();
  const matches = ({ title }) => title.toLowerCase().includes(word);

  const plan = planned.filter(matches);
  const isDone = ({ item }) => item.live || item.status === "Đã đăng";
  const held = plan.filter((entry) => !isDone(entry) && (!entry.date || entry.date < today || (entry.item.draft && ["Ý tưởng", "Đang viết nháp"].includes(entry.item.status))));
  const coming = plan.filter((entry) => !isDone(entry) && !held.includes(entry));
  const done = plan.filter(isDone).reverse();

  const all = [...planned.filter(({ slug }) => slug), ...library]
    .filter(matches)
    .filter((entry) => !filter || (filter === "live" ? entry.live : filter === "own" ? entry.kind === "own" : !entry.live))
    .sort((a, b) => (order === "views" ? (views[b.slug] ?? 0) - (views[a.slug] ?? 0) : 0) || (b.date || "").localeCompare(a.date || ""));
  const total = planned.filter(({ slug }) => slug).length + library.length;

  return (
    <section className="post-list" aria-label="Danh sách bài">
      <div className="post-modes" role="group" aria-label="Chọn danh sách">
        <button type="button" aria-pressed={mode === "plan"} onClick={() => onMode("plan")}>Kế hoạch <b>{planned.length}</b></button>
        <button type="button" aria-pressed={mode === "all"} onClick={() => onMode("all")}>Mọi bài <b>{total || ""}</b></button>
      </div>
      <input type="search" aria-label="Tìm theo tiêu đề" placeholder="Tìm theo tiêu đề" value={search} onChange={(event) => { setSearch(event.target.value); setCount(PAGE); }} />
      {mode === "plan" ? (
        <>
          <Group title="Đang giữ lại" note={approval ? "Quá ngày mà chưa duyệt, hoặc bạn đang giữ." : "Quá ngày mà chưa có bản nháp, hoặc bạn đang giữ."} entries={held} chosen={chosen} onOpen={onOpen} />
          <Group title="Sắp đăng" entries={coming} chosen={chosen} onOpen={onOpen} />
          <Group title="Đã đăng" entries={done} chosen={chosen} onOpen={onOpen} />
          {plan.length === 0 && <Empty>{word ? "Không có bài nào khớp." : "Lịch chưa có bài. Bấm vào một chiếc ly trống để thêm."}</Empty>}
        </>
      ) : (
        <>
          <div className="post-sort">
            <select aria-label="Lọc bài" value={filter} onChange={(event) => { setFilter(event.target.value); setCount(PAGE); }}>
              <option value="">Tất cả</option>
              <option value="live">Đang hiện trên web</option>
              <option value="waiting">Chưa lên web</option>
              <option value="own">Bạn viết</option>
            </select>
            <select aria-label="Sắp xếp" value={order} onChange={(event) => setOrder(event.target.value)}>
              <option value="new">Mới nhất trước</option>
              <option value="views">Xem nhiều nhất</option>
            </select>
          </div>
          <p className="post-note">Lượt xem tính trong 30 ngày gần đây.</p>
          <ul>{all.slice(0, count).map((entry) => <Row key={entry.key} entry={entry} isLibrary isOpen={entry.key === chosen} onOpen={onOpen} views={views[entry.slug] ?? 0} />)}</ul>
          {all.length === 0 && <Empty>Không có bài nào khớp.</Empty>}
          {all.length > count && <button type="button" className="button button-outline post-more" onClick={() => setCount(count + PAGE)}>Xem thêm {Math.min(PAGE, all.length - count)} bài</button>}
        </>
      )}
    </section>
  );
}
