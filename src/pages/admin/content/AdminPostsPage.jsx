// Bài viết: mục tiêu và tiến độ của kỳ kế hoạch ở trên, danh sách bài và khung đọc bài ở dưới.
// Lịch nối hai chiều với file Google Sheets: sửa ở đây thì file đổi theo, và ngược lại.
import "../../../styles/plan.css";
import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useSearchParams } from "react-router-dom";
import { fetchApi, useApiResource } from "../../../api.js";
import ResourceStatus from "../../../components/common/ResourceStatus.jsx";
import { useMediaQuery } from "../../../hooks/useMediaQuery.js";
import ArticleReader from "./ArticleReader.jsx";
import PlanChart from "./PlanChart.jsx";
import PlanConnection from "./PlanConnection.jsx";
import PlanGoal from "./PlanGoal.jsx";
import PlanShelf, { ShelfKey } from "./PlanShelf.jsx";
import PostList from "./PostList.jsx";
import { shortDay } from "./planDays.js";
import { planProgress, verdictOf } from "./planProgress.js";
import { sendPlan, usePlanBoard } from "./usePlanBoard.js";

const isReady = (item) => item.status === "Chờ duyệt" && item.draft;
const patch = (code, body) => fetchApi(`/admin/cms/plan/${code}`, { method: "PATCH", body: JSON.stringify(body) });

const plannedEntry = (item) => ({
  key: item.code, kind: "plan", item, title: item.title, date: item.date, live: item.live,
  slug: item.draft?.slug, cover: item.draft?.cover ?? "",
});

/** Câu tóm tắt dưới tiêu đề: viết sẵn tới đâu, còn thiếu bao nhiêu. */
function summaryOf({ start, end, total, weeks, lastWritten, outside }) {
  const missing = Math.max(0, total - weeks.reduce((sum, { made }) => sum + made, 0));
  return [
    `Kỳ này từ ${shortDay(start)} đến ${shortDay(end)}.`,
    lastWritten && `Đã viết sẵn tới ${shortDay(lastWritten)}.`,
    missing > 0 ? `Còn ${missing} bài chưa viết.` : "Đã viết đủ bài cho cả kỳ.",
    outside > 0 && `${outside} bài nằm ngoài kỳ, xem ở danh sách bên dưới.`,
  ].filter(Boolean).join(" ");
}

export default function AdminPostsPage() {
  const [parameters, setParameters] = useSearchParams();
  const { board, loadError, busy, notice, setNotice, write } = usePlanBoard();
  const { data: shelf } = useApiResource("/admin/cms/library");
  const [adding, setAdding] = useState(""); // ngày đang thêm bài mới
  const [isSettingGoal, setIsSettingGoal] = useState(false);
  const [mode, setMode] = useState("");
  const isWide = useMediaQuery("(min-width: 1241px)");
  const workspace = useRef(null);
  const lastKey = useRef("");

  const chosen = parameters.get("bai") ?? "";
  const choose = useCallback((key) => {
    setAdding("");
    // Màn hình hẹp: khung đọc phủ kín, nên nút Quay lại của điện thoại phải đóng được nó.
    setParameters(key ? { bai: key } : {}, { replace: isWide || !key, preventScrollReset: true });
  }, [isWide, setParameters]);

  if (!board) return <section className="plan-page"><ResourceStatus loading={!loadError} error={loadError} /></section>;

  const { items, today, connection, approval, goal } = board;
  const progress = planProgress({ items, goal, today, now: board.now });
  const verdict = verdictOf(progress, today);
  const planned = items.map(plannedEntry);
  const library = shelf.articles ?? [];
  const views = shelf.views ?? {};
  const picked = planned.find(({ key, slug }) => key === chosen || (slug && slug === chosen)) ?? library.find(({ key, id }) => key === chosen || id === chosen);
  // Màn hình rộng luôn có sẵn một bài để đọc: chưa bấm bài nào thì mở bài sắp lên web.
  const shown = picked ?? (isWide ? planned.find(({ item }) => item.draft && !item.live && item.date >= today) ?? planned.find(({ item }) => item.draft) ?? library[0] : undefined);
  const ready = items.filter((item) => isReady(item) && item.date >= today);
  const listMode = mode || (picked && picked.kind !== "plan" ? "all" : "plan");

  const showReader = () => {
    if (!isWide) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    workspace.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  };
  const open = (key) => { lastKey.current = key; choose(key); };
  const close = () => {
    choose("");
    document.querySelector(`.post-row[data-key="${lastKey.current}"]`)?.focus({ preventScroll: true });
  };

  const saved = connection.connected ? "Đã lưu vào web và file Google Sheets." : "Đã lưu trên web. File sẽ được ghi khi nối lại.";
  const move = (code, date) => write(() => sendPlan("/move", { code, date }), (next) => {
    const swapped = items.find((item) => item.date === date && item.code !== code && next.items.some((entry) => entry.code === item.code && entry.date !== date));
    const moved = next.items.find((item) => item.code === code);
    return `Đã chuyển "${moved?.title}" sang ${shortDay(date)}${swapped ? `, đổi chỗ với "${swapped.title}"` : ""}.`;
  });
  const approve = (codes) => write(() => sendPlan("/approve", { codes }), ({ approved, items: after }) => {
    if (approved.length === 0) return { text: "Chưa duyệt được: bài chưa có bản nháp.", error: true };
    const first = after.find(({ code }) => code === approved[0]);
    return { text: approved.length === 1 ? `Đã duyệt "${first.title}".` : `Đã duyệt ${approved.length} bài.`, undo: approved };
  });
  const actions = {
    groups: [...new Set(items.map(({ group }) => group).filter(Boolean))],
    approve: (code) => approve([code]),
    hold: (code, hold) => write(() => patch(code, { status: hold ? "Đang viết nháp" : "Đã duyệt" }),
      hold ? "Đã giữ lại. Bài chưa lên web cho tới khi bạn cho đăng." : "Bài sẽ lên web theo lịch."),
    save: (code, { date, ...rest }) => write(async () => {
      // Đổi ngày thì đi qua đường đổi chỗ, các ô khác lưu thẳng.
      let next = null;
      if (Object.keys(rest).length > 0) next = await patch(code, rest);
      if (date) next = await sendPlan("/move", { code, date });
      return next;
    }, saved),
    add: async (values) => {
      const next = await write(() => sendPlan("", values), "Đã thêm bài vào lịch.");
      if (next) open(next.added);
      return Boolean(next);
    },
    /** Góp ý, yêu cầu sửa hoặc duyệt: trả về bài sau khi đổi, và lịch được tải lại. */
    decide: async (slug, action, text, done) => {
      let updated = null;
      await write(async () => {
        updated = await fetchApi("/admin/cms/reviews/decide", { method: "POST", body: JSON.stringify({ slug, action, text }) });
        return fetchApi("/admin/cms/plan");
      }, done);
      return updated;
    },
  };

  return (
    <section className="plan-page" id="bai-viet-quan-tri" data-section-label="Bài viết">
      <header className="plan-head">
        <div>
          <h2>Bài viết</h2>
          <PlanConnection connection={connection} board={board} onWrite={write} post={sendPlan} />
        </div>
        <div className="plan-head-actions">
          {connection.url && <a className="button button-outline" href={connection.url} target="_blank" rel="noopener">Mở file Google Sheets</a>}
          <Link className="button" to="/admin/posts/new">Viết bài mới</Link>
        </div>
      </header>

      <section className="plan-board" aria-labelledby="muc-tieu-ky-nay">
        <header>
          <div>
            <h3 id="muc-tieu-ky-nay">Đã đăng {progress.published} trên {progress.total} bài <span className={`plan-verdict ${verdict.tone}`}>{verdict.text}</span></h3>
            <p>{summaryOf(progress)}</p>
          </div>
          <button type="button" className="button button-outline" aria-expanded={isSettingGoal} onClick={() => setIsSettingGoal(!isSettingGoal)}>
            {today > progress.end ? "Đặt mục tiêu kỳ mới" : "Đổi mục tiêu"}
          </button>
        </header>
        {isSettingGoal && (
          <PlanGoal
            goal={goal} end={progress.end} today={today} busy={busy}
            onSave={(values) => write(() => sendPlan("/goal", values), "Đã đổi mục tiêu.")}
            onClose={() => setIsSettingGoal(false)}
          />
        )}
        <div className="plan-board-body">
          <PlanShelf
            progress={progress} today={today} chosen={adding ? "" : shown?.key}
            onOpen={(key) => { open(key); setMode("plan"); showReader(); }}
            onAdd={(date) => { setAdding(date); showReader(); }}
            onMove={move}
          />
          <div className="plan-board-side">
            <PlanChart progress={progress} today={today} />
            <ShelfKey hasApproval={approval} />
          </div>
        </div>
        <footer>
          <label className="plan-switch">
            <input
              type="checkbox" role="switch" checked={!approval} disabled={busy}
              onChange={(event) => { const on = !event.target.checked; write(() => sendPlan("/approval", { on }), on ? "Đã bật bước duyệt. Từ giờ bản nháp mới sẽ chờ bạn duyệt." : "Đã bỏ bước duyệt. Bài có bản nháp sẽ tự lên đúng ngày."); }}
            />
            <span>
              <b>Tự đăng, không cần duyệt</b>
              <small>{approval ? "Đang tắt: bài chỉ lên web sau khi bạn duyệt." : "Đang bật: bài có bản nháp tự lên web lúc 7:00 của ngày đăng."}</small>
            </span>
          </label>
          <p>Kéo ly sang ngày khác để đổi lịch. Bấm ly trống để thêm bài.</p>
          {approval && ready.length > 0 && <button className="button" type="button" disabled={busy} onClick={() => approve(ready.map(({ code }) => code))}>Duyệt cả {ready.length} bài đang chờ</button>}
        </footer>
      </section>

      {loadError && <p className="plan-alert" role="alert">{loadError}</p>}

      <div className="plan-work" ref={workspace}>
        <PostList
          planned={planned} library={library} views={views} today={today} approval={approval}
          chosen={adding ? "" : shown?.key} onOpen={open} mode={listMode} onMode={setMode}
        />
        <ArticleReader
          entry={shown} newDate={adding} board={board} busy={busy} actions={actions}
          isOpen={Boolean(adding || picked)} isWide={isWide} onClose={close}
        />
      </div>

      {createPortal(
        <p className={`plan-notice${notice.error ? " is-error" : ""}`} role="status" hidden={!notice.text}>
          <span>{notice.text}</span>
          {notice.undo && <button type="button" disabled={busy} onClick={() => write(() => sendPlan("/approve", { codes: notice.undo, undo: true }), "Đã bỏ duyệt, bài về lại Chờ duyệt.")}>Hoàn tác</button>}
          <button type="button" aria-label="Đóng thông báo" onClick={() => setNotice({ text: "" })}>×</button>
        </p>,
        document.querySelector(".work") ?? document.body,
      )}
    </section>
  );
}
