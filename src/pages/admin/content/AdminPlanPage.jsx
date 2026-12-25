// Lịch nội dung: xem và sửa kế hoạch bài viết theo ngày. Mỗi thay đổi được ghi luôn vào file Google Sheets và ngược lại.
import "../../../styles/plan.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fetchApi } from "../../../api.js";
import ResourceStatus from "../../../components/common/ResourceStatus.jsx";
import PlanConnection from "./PlanConnection.jsx";
import PlanPanel from "./PlanPanel.jsx";
import { PLAN_TONES } from "./labels.js";
import { dayName, shiftDay, shortDay } from "./planDays.js";

const DAYS = 14;
const REFRESH_MS = 20_000;

const post = (path, body) => fetchApi(`/admin/cms/plan${path}`, { method: "POST", body: JSON.stringify(body) });
const isReady = (item) => item.status === "Chờ duyệt" && item.draft;
const rangeOf = (items) => {
  const days = items.map(({ date }) => date).filter(Boolean).sort();
  return days.length > 1 ? `, từ ${shortDay(days[0])} đến ${shortDay(days.at(-1))}` : days.length === 1 ? ` ngày ${shortDay(days[0])}` : "";
};

function PlanCard({ item, isOpen, onOpen, onDrag }) {
  const isPublished = item.status === "Đã đăng";
  return (
    <button
      type="button"
      className={`plan-card ${PLAN_TONES[item.status] ?? "plan-idea"}`}
      aria-pressed={isOpen}
      data-code={item.code}
      draggable={!isPublished}
      onDragStart={(event) => { event.dataTransfer.setData("text/plain", item.code); event.dataTransfer.effectAllowed = "move"; onDrag(item.code); }}
      onDragEnd={() => onDrag("")}
      onClick={() => onOpen(item.code)}
    >
      <strong>{item.title}</strong>
      <span className="plan-card-group">{item.group}</span>
      <span className="plan-status">{item.status}</span>
      <span className="plan-card-where">{item.draft ? (item.draft.hasSocial ? "Blog, Google, FB" : "Blog") : "Chưa có bản nháp"}</span>
    </button>
  );
}

function PlanDay({ date, today, items, dragging, onDrop, onAdd, children }) {
  const [isOver, setIsOver] = useState(false);
  const accepts = Boolean(dragging) && date >= today && !items.some(({ code }) => code === dragging);
  return (
    <li
      className={`plan-day${date === today ? " is-today" : ""}${isOver && accepts ? " is-over" : ""}`}
      onDragOver={(event) => { if (accepts) { event.preventDefault(); setIsOver(true); } }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setIsOver(false); }}
      onDrop={(event) => { event.preventDefault(); setIsOver(false); if (accepts) onDrop(event.dataTransfer.getData("text/plain"), date); }}
    >
      <p><span>{date === today ? <><i className="plan-long">Hôm nay</i><i className="plan-short" aria-hidden="true">Nay</i></> : dayName(date)}</span> <b>{shortDay(date)}</b></p>
      {children}
      {items.length === 0 && (date >= today
        ? <button type="button" className="plan-add" onClick={() => onAdd(date)} aria-label={`Thêm bài cho ngày ${shortDay(date)}`}>+ Thêm bài</button>
        : <span className="plan-none">Không có bài</span>)}
    </li>
  );
}

export default function AdminPlanPage() {
  const [parameters, setParameters] = useSearchParams();
  const [board, setBoard] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [start, setStart] = useState("");
  const [adding, setAdding] = useState(null); // ngày đang thêm bài mới
  const [dragging, setDragging] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ text: "" });
  const lastCard = useRef("");
  const writing = useRef(0);

  const show = useCallback((next) => {
    setBoard({ ...next, receivedAt: Date.now() });
    setLoadError("");
  }, []);

  const refresh = useCallback(async () => {
    const turn = writing.current;
    try {
      const next = await fetchApi("/admin/cms/plan");
      if (turn === writing.current) show(next); // vừa sửa xong thì bỏ câu trả lời cũ
    } catch (error) {
      setLoadError(error.message);
    }
  }, [show]);

  useEffect(() => {
    refresh();
    const whenSeen = () => document.visibilityState === "visible" && refresh();
    const timer = setInterval(whenSeen, REFRESH_MS);
    document.addEventListener("visibilitychange", whenSeen);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", whenSeen); };
  }, [refresh]);

  /** Mọi thao tác ghi đều trả lại cả lịch mới. Trả về lịch đó, hoặc null khi lỗi. */
  const write = useCallback(async (request, done) => {
    writing.current += 1;
    setBusy(true);
    try {
      const next = await request();
      show(next);
      const text = typeof done === "function" ? done(next) : done;
      if (text) setNotice(typeof text === "string" ? { text } : text);
      window.dispatchEvent(new Event("work-changed"));
      return next;
    } catch (error) {
      setNotice({ text: error.message, error: true });
      return null;
    } finally {
      writing.current += 1;
      setBusy(false);
    }
  }, [show]);

  const chosen = parameters.get("bai") ?? "";
  const open = useCallback((code) => {
    if (code) lastCard.current = code;
    setAdding(null);
    setParameters(code ? { bai: code } : {}, { replace: true, preventScrollReset: true });
    if (!code) document.querySelector(`[data-code="${lastCard.current}"]`)?.focus();
  }, [setParameters]);

  if (!board) return <section className="plan-page"><ResourceStatus loading={!loadError} error={loadError} /></section>;

  const { items, today, connection, approval } = board;
  const first = start || today;
  const days = Array.from({ length: DAYS }, (_, index) => shiftDay(first, index));
  const held = items.filter((item) => item.status !== "Đã đăng" && (!item.date || item.date < today));
  const inView = items.filter((item) => days.includes(item.date));
  const ready = items.filter((item) => isReady(item) && item.date >= today);
  const picked = items.find((item) => item.code === chosen);
  // Màn hình rộng luôn có sẵn thẻ chi tiết: chưa bấm bài nào thì hiện bài chờ duyệt gần nhất.
  const shown = picked ?? inView.find(isReady) ?? inView.find((item) => item.date >= today) ?? inView[0];
  const counts = board.statuses.map((status) => [status, inView.filter((item) => item.status === status).length]).filter(([, count]) => count > 0);

  const move = (code, date) => write(() => post("/move", { code, date }), (next) => {
    const swapped = items.find((item) => item.date === date && item.code !== code && item.status !== "Đã đăng");
    const moved = next.items.find((item) => item.code === code);
    return `Đã chuyển "${moved?.title}" sang ${shortDay(date)}${swapped ? `, đổi chỗ với "${swapped.title}"` : ""}.`;
  });
  const approve = (codes) => write(() => post("/approve", { codes }), ({ approved, items: after }) => {
    if (approved.length === 0) return { text: "Chưa duyệt được: bài chưa có bản nháp.", error: true };
    const list = after.filter(({ code }) => approved.includes(code));
    const text = approved.length === 1 ? `Đã duyệt "${list[0].title}".` : `Đã duyệt ${approved.length} bài${rangeOf(list)}.`;
    return { text, undo: approved };
  });
  const switchApproval = (on) => write(() => post("/approval", { on }), on
    ? "Đã bật bước duyệt. Từ giờ bản nháp mới sẽ chờ bạn duyệt."
    : "Đã bỏ bước duyệt. Bài có bản nháp sẽ tự lên đúng ngày.");
  const undo = (codes) => write(() => post("/approve", { codes, undo: true }), "Đã bỏ duyệt, bài về lại Chờ duyệt.");

  return (
    <section className="plan-page" id="lich-noi-dung" data-section-label="Lịch nội dung">
      <header className="plan-head">
        <div>
          <h2>Lịch nội dung</h2>
          <PlanConnection connection={connection} board={board} onWrite={write} post={post} />
        </div>
        <div className="plan-head-actions">
          {connection.url && <a className="button button-outline" href={connection.url} target="_blank" rel="noopener">Mở file Google Sheets</a>}
          {approval && <button className="button" type="button" disabled={busy || ready.length === 0} onClick={() => approve(ready.map(({ code }) => code))}>
            {ready.length === 0 ? "Không có bài chờ duyệt" : ready.length === 1 ? "Duyệt 1 bài đang chờ" : `Duyệt cả ${ready.length} bài đang chờ`}
          </button>}
        </div>
      </header>

      <label className="plan-switch">
        <input type="checkbox" role="switch" checked={!approval} disabled={busy} onChange={(event) => switchApproval(!event.target.checked)} />
        <span>
          <b>Tự đăng, không cần duyệt</b>
          <small>{approval ? "Đang tắt: bài chỉ lên web sau khi bạn duyệt." : "Đang bật: bài có bản nháp tự lên web lúc 7:00 của ngày đăng."}</small>
        </span>
      </label>

      <div className="plan-bar">
        <ul className="plan-counts" aria-label="Số bài trong hai tuần đang xem">
          {counts.map(([status, count]) => <li key={status} className={PLAN_TONES[status]}><b>{count}</b> {status}</li>)}
          {counts.length === 0 && <li className="plan-idea">Hai tuần này chưa có bài</li>}
        </ul>
        <div className="plan-weeks">
          <button type="button" aria-label="Hai tuần trước" onClick={() => setStart(shiftDay(first, -DAYS))}>‹</button>
          <button type="button" className="plan-weeks-now" disabled={first === today} onClick={() => setStart("")}>
            {shortDay(days[0])} đến {shortDay(days.at(-1))}
          </button>
          <button type="button" aria-label="Hai tuần sau" onClick={() => setStart(shiftDay(first, DAYS))}>›</button>
        </div>
      </div>

      <p className={`plan-notice${notice.error ? " is-error" : ""}`} role="status" hidden={!notice.text}>
        <span>{notice.text}</span>
        {notice.undo && <button type="button" disabled={busy} onClick={() => undo(notice.undo)}>Hoàn tác</button>}
        <button type="button" aria-label="Đóng thông báo" onClick={() => setNotice({ text: "" })}>×</button>
      </p>
      {loadError && <p className="plan-notice is-error" role="alert"><span>{loadError}</span></p>}

      <div className={`plan-body${picked ? " has-pick" : ""}`}>
        <div className="plan-main">
          {held.length > 0 && (
            <section className="plan-held" aria-labelledby="bai-giu-lai">
              <h3 id="bai-giu-lai">Đang giữ lại <small>{approval ? "quá ngày mà chưa duyệt, hoặc chưa có ngày" : "quá ngày mà chưa có bản nháp, hoặc bạn đang giữ"}</small></h3>
              <ul>
                {held.map((item) => (
                  <li key={item.code}>
                    <p>{item.date ? <><span>{dayName(item.date)}</span> <b>{shortDay(item.date)}</b></> : <span>Chưa có ngày</span>}</p>
                    <PlanCard item={item} isOpen={shown?.code === item.code && !adding} onOpen={open} onDrag={setDragging} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <ol className="plan-grid">
            {days.map((date) => {
              const own = items.filter((item) => item.date === date);
              return (
                <PlanDay key={date} date={date} today={today} items={own} dragging={dragging} onDrop={move} onAdd={(day) => { setAdding(day); }}>
                  {own.map((item) => (
                    <PlanCard key={item.code} item={item} isOpen={shown?.code === item.code && !adding} onOpen={open} onDrag={setDragging} />
                  ))}
                </PlanDay>
              );
            })}
          </ol>
          <p className="plan-foot">
            {approval
              ? "Bài đã duyệt tự lên web lúc 7:00 của ngày đăng. Bài chưa duyệt thì được giữ lại."
              : "Bài tự lên web lúc 7:00 của ngày đăng. Muốn dừng một bài, bấm vào bài rồi chọn Giữ lại."}{" "}
            Kéo thẻ sang ngày khác để đổi lịch.{" "}
            <Link to="/admin/reviews">Xem danh sách mọi bản nháp</Link>
          </p>
        </div>

        <PlanPanel
          key={adding ? `moi-${adding}` : shown?.code ?? "trong"}
          item={adding ? null : shown}
          newDate={adding}
          today={today}
          approval={approval}
          statuses={board.statuses}
          groups={[...new Set(items.map(({ group }) => group).filter(Boolean))]}
          isOpen={Boolean(adding || picked)}
          busy={busy}
          onClose={() => open("")}
          onApprove={(code) => approve([code])}
          onHold={(code, hold) => write(
            () => fetchApi(`/admin/cms/plan/${code}`, { method: "PATCH", body: JSON.stringify({ status: hold ? "Đang viết nháp" : "Đã duyệt" }) }),
            hold ? "Đã giữ lại. Bài chưa lên web cho tới khi bạn cho đăng." : "Bài sẽ lên web theo lịch.",
          )}
          onSave={(code, changes) => write(async () => {
            // Đổi ngày thì đi qua đường đổi chỗ, các ô khác lưu thẳng.
            const { date, ...rest } = changes;
            let next = null;
            if (Object.keys(rest).length > 0) next = await fetchApi(`/admin/cms/plan/${code}`, { method: "PATCH", body: JSON.stringify(rest) });
            if (date) next = await post("/move", { code, date });
            return next;
          }, connection.connected ? "Đã lưu vào web và file Google Sheets." : "Đã lưu trên web. File sẽ được ghi khi nối lại.")}
          onAdd={async (values) => {
            const next = await write(() => post("", values), "Đã thêm bài vào lịch.");
            if (next) open(next.added);
            return Boolean(next);
          }}
          onAskFix={(slug, text) => write(async () => {
            await fetchApi("/admin/cms/reviews/decide", { method: "POST", body: JSON.stringify({ slug, action: "changes", text }) });
            return fetchApi("/admin/cms/plan");
          }, "Đã gửi yêu cầu sửa. Bài về lại Đang viết nháp.")}
        />
      </div>
    </section>
  );
}
