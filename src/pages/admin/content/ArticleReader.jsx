// Khung đọc bài ở trang quản trị: bài blog hiện đúng như khách sẽ thấy, kèm bài Google, Facebook, thông tin kế hoạch và trao đổi với đội.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { fetchApi } from "../../../api.js";
import ArticleBody from "../../../components/blog/ArticleBody.jsx";
import ArticleHero from "../../../components/blog/ArticleHero.jsx";
import ResourceStatus from "../../../components/common/ResourceStatus.jsx";
import { splitArticle } from "../../../utils/article.js";
import { formatDate, formatDateTime } from "../../../utils/format.js";
import { PLATFORMS, PLAN_TONES, POST_STATUSES, REVIEW_STATES } from "./labels.js";
import { Field } from "./parts.jsx";
import PlanForm from "./PlanForm.jsx";
import { dayLabel } from "./planDays.js";

const KINDS = { comment: "Góp ý", changes: "Yêu cầu sửa", approve: "Duyệt" };
const SENT = { comment: "Đã gửi góp ý cho đội.", changes: "Đã gửi yêu cầu sửa. Bài được giữ lại cho tới khi đội sửa xong.", approve: "Đã duyệt bài." };

function BlogView({ post }) {
  const article = useMemo(() => splitArticle(post.html), [post.html]);
  const body = useMemo(() => article.sections.filter((section) => !section.isSources), [article]);
  // Bấm liên kết trong bài thì mở thẻ mới, để không rời trang đang làm việc.
  const openOutside = (event) => {
    const link = event.target.closest("a[href]");
    if (!link || link.getAttribute("href").startsWith("#")) return;
    event.preventDefault();
    window.open(link.href, "_blank", "noopener");
  };
  return (
    <article className="reader-box" aria-label={post.title} onClickCapture={openOutside}>
      {post.cover
        ? <ArticleHero post={post} />
        : <header className="reader-plain"><h1>{post.title}</h1>{post.description && <p>{post.description}</p>}</header>}
      {post.html ? <ArticleBody post={post} article={article} body={body} hasToc={false} /> : <p className="reader-none">Bài này chưa có nội dung.</p>}
    </article>
  );
}

function SocialView({ name, post, item }) {
  const text = post.social?.[name];
  const { sent, time } = item?.draft?.[name] ?? {};
  return (
    <div className="social-view">
      <p className="social-when">
        {sent ? `Đã đăng ${dayLabel(item.date)}${time ? ` lúc ${time}` : ""}` : `Đội đăng sáng ${dayLabel(post.date)}, sau khi bài blog lên web`}
      </p>
      <article className={`social-card is-${name}`}>
        <header><span aria-hidden="true">448</span><p><b>Cafe 448</b><small>{name === "google" ? "Bài đăng trên Google" : "Trang Facebook của quán"}</small></p></header>
        {name === "facebook" && <p>{text}</p>}
        {post.social?.photo && <img src={post.social.photo} alt="Ảnh đăng kèm" />}
        {name === "google" && <p>{text}</p>}
        {name === "google" && <span className="social-more">Tìm hiểu thêm</span>}
      </article>
    </div>
  );
}

function TalkView({ post, item, approval, onDecide }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const needsNote = !note.trim();
  const canApprove = item ? approval && item.status === "Chờ duyệt" : ["pending", "changes", "writing"].includes(post.state);
  const send = async (action) => {
    setBusy(true);
    if (await onDecide(action, note.trim())) setNote("");
    setBusy(false);
  };
  return (
    <div className="talk-view">
      <Field label={post.live ? "Góp ý cho bài đã đăng" : "Cần sửa gì ở bài này?"}>
        <textarea rows={4} maxLength={4000} placeholder="Đoạn nào cần sửa, thêm hay bỏ?" value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      <div className="talk-actions">
        {canApprove && <button className="button" type="button" disabled={busy} onClick={() => send("approve")}>Duyệt bài này</button>}
        <button className={`button${canApprove ? " button-outline" : ""}`} type="button" disabled={busy || needsNote} onClick={() => send("changes")}>Yêu cầu sửa</button>
        <button className="button button-outline" type="button" disabled={busy || needsNote} onClick={() => send("comment")}>Chỉ góp ý</button>
      </div>
      <p className="plan-hint">Yêu cầu sửa thì bài được giữ lại tới khi đội sửa xong. Chỉ góp ý thì bài vẫn lên đúng ngày.</p>
      {post.comments.length > 0 && (
        <ol className="review-thread">
          {[...post.comments].reverse().map((comment) => (
            <li key={comment.at}>
              <strong>{KINDS[comment.kind] ?? comment.kind}</strong>
              <span>bản {comment.rev}, {formatDateTime(comment.at)}</span>
              {comment.text && <p>{comment.text}</p>}
            </li>
          ))}
        </ol>
      )}
      <dl className="plan-more">
        <dt>Mô tả hiện trên Google</dt><dd>{post.description}</dd>
        {post.keywords && <><dt>Từ khoá</dt><dd>{post.keywords}</dd></>}
        <dt>Độ dài</dt><dd>{post.minutes} phút đọc, bản {post.rev}</dd>
        {post.approvedOn && <><dt>Đã duyệt</dt><dd>{formatDate(post.approvedOn)}</dd></>}
        {post.deadline && <><dt>Hạn duyệt</dt><dd>{formatDate(post.deadline)}</dd></>}
      </dl>
    </div>
  );
}

const TABS = { blog: "Bài blog", google: "Google", facebook: "Facebook", plan: "Kế hoạch", talk: "Trao đổi" };

function Entry({ entry, board, busy, actions, tab, onTab, onClose, isWide }) {
  const { item, kind } = entry;
  const hasText = Boolean(entry.slug || entry.id);
  const path = `/admin/cms/library/read?${entry.id ? `id=${entry.id}` : `slug=${encodeURIComponent(entry.slug ?? "")}`}`;
  const { data: post, loading, error, setData } = useArticle(hasText ? path : "", item?.draft?.rev);
  const box = useRef(null);
  const tabs = [
    ...(hasText ? ["blog"] : []),
    ...(item?.draft?.google ? ["google"] : []),
    ...(item?.draft?.facebook ? ["facebook"] : []),
    ...(item ? ["plan"] : []),
    ...(hasText && kind !== "own" ? ["talk"] : []),
  ];
  const open = tabs.includes(tab) ? tab : tabs[0];
  useEffect(() => { if (box.current) box.current.scrollTop = 0; }, [open]);

  const isHeld = ["Ý tưởng", "Đang viết nháp"].includes(item?.status);
  const isWaiting = Boolean(item?.draft && !item.live);
  const [label, tone] = item ? [item.status, `plan-status ${PLAN_TONES[item.status] ?? "plan-idea"}`]
    : kind === "own" ? [POST_STATUSES[entry.status], "plan-status plan-idea"]
      : [REVIEW_STATES[post?.state]?.[0] ?? (entry.live ? "Đã đăng" : "Đang chờ"), `plan-status ${entry.live ? "plan-published" : "plan-waiting"}`];
  const when = item
    ? item.live ? `Lên web ${dayLabel(item.date)}`
      : !item.draft ? "Đội chưa gửi bản nháp"
        : isHeld ? "Đang giữ lại, chưa lên web dù tới ngày"
          : board.approval && item.status === "Chờ duyệt" ? "Duyệt xong mới lên web"
            : `Tự lên web ${item.time} ${dayLabel(item.date)}`
    : `${entry.live ? "Lên web" : "Ngày"} ${dayLabel(entry.date)}${kind === "own" ? `, ${PLATFORMS[entry.platform]}` : ""}`;

  async function decide(action, text) {
    const updated = await actions.decide(entry.slug, action, text, SENT[action]);
    if (updated) setData((current) => ({ ...current, ...updated, cover: current.cover, coverAlt: current.coverAlt }));
    return Boolean(updated);
  }

  return (
    <>
      <header className="post-reader-head">
        <div className="post-reader-state">
          <p><span className={tone}>{label}</span> <span>{when}</span></p>
          {!isWide && <button type="button" className="plan-close" aria-label="Đóng bài" onClick={onClose}>×</button>}
        </div>
        <div className="post-reader-do">
          {board.approval && item?.status === "Chờ duyệt" && item.draft && <button className="button" type="button" disabled={busy} onClick={() => actions.approve(item.code)}>Duyệt bài này</button>}
          {isWaiting && open !== "talk" && <button className="button button-outline" type="button" onClick={() => onTab("talk")}>Yêu cầu sửa</button>}
          {!board.approval && isWaiting && (
            <button className={`button${isHeld ? "" : " button-outline"}`} type="button" disabled={busy} onClick={() => actions.hold(item.code, !isHeld)}>
              {isHeld ? "Cho đăng theo lịch" : "Giữ lại bài này"}
            </button>
          )}
          {kind === "own" && <Link className="button" to={`/admin/posts/${entry.id}`}>Sửa bài</Link>}
          {(item?.live || entry.live) && entry.slug && <a className="button button-outline" href={`/blog/${entry.slug}`} target="_blank" rel="noopener">Xem trên web</a>}
        </div>
        {tabs.length > 1 && (
          <div className="post-reader-tabs" role="tablist" aria-label="Xem phần nào của bài">
            {tabs.map((name) => (
              <button
                key={name} type="button" role="tab" id={`the-${name}`} aria-controls="khung-doc-bai" aria-selected={open === name} tabIndex={open === name ? 0 : -1}
                onClick={() => onTab(name)}
                onKeyDown={(event) => {
                  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
                  if (!step) return;
                  const next = tabs[(tabs.indexOf(name) + step + tabs.length) % tabs.length];
                  onTab(next);
                  event.currentTarget.parentElement.querySelector(`#the-${next}`)?.focus();
                }}
              >
                {TABS[name]}{name === "talk" && post?.comments?.length > 0 && <b>{post.comments.length}</b>}
              </button>
            ))}
          </div>
        )}
      </header>
      <div className="post-reader-body" id="khung-doc-bai" ref={box} tabIndex={0} {...(tabs.length > 1 ? { role: "tabpanel", "aria-labelledby": `the-${open}` } : { role: "region", "aria-label": "Nội dung bài" })}>
        {open === "plan" && (
          <PlanForm item={item} today={board.today} statuses={board.statuses} groups={actions.groups} busy={busy} onSave={(changes) => actions.save(item.code, changes)} />
        )}
        {open !== "plan" && !post && <ResourceStatus loading={loading} error={error} />}
        {open === "blog" && post && <BlogView post={post} />}
        {(open === "google" || open === "facebook") && post && <SocialView name={open} post={post} item={item} />}
        {open === "talk" && post && <TalkView post={post} item={item} approval={board.approval} onDecide={decide} />}
      </div>
    </>
  );
}

/** Tải nội dung một bài. Bài chưa có bản nháp thì không gọi máy chủ; đội gửi bản mới thì tải lại. */
function useArticle(path, rev) {
  const [state, setState] = useState({ data: null, error: "" });
  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    fetchApi(path, { signal: controller.signal })
      .then((data) => setState({ data, error: "" }))
      .catch((error) => error.name !== "AbortError" && setState((current) => (current.data ? current : { data: null, error: error.message })));
    return () => controller.abort();
  }, [path, rev]);
  const setData = (change) => setState((current) => ({ ...current, data: change(current.data) }));
  return { ...state, loading: Boolean(path) && !state.data && !state.error, setData };
}

export default function ArticleReader({ entry, newDate, board, busy, actions, isOpen, isWide, onClose }) {
  // Lướt nhiều bài Google hay Facebook liên tiếp thì giữ nguyên thẻ; đang ở Kế hoạch hay Trao đổi mà mở bài khác thì về phần đọc.
  const [picked, setPicked] = useState({ key: "", tab: "blog" });
  const tab = picked.key === entry?.key || ["google", "facebook"].includes(picked.tab) ? picked.tab : "blog";
  const panel = useRef(null);
  useEffect(() => {
    if (!isOpen || isWide) return undefined;
    panel.current?.focus({ preventScroll: true });
    const onKey = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // Chỉ chạy khi mở: onClose đổi theo từng lần vẽ lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isWide]);

  if (!isWide && !isOpen) return null;
  const content = (
    <aside
      ref={panel}
      tabIndex={-1}
      className={`post-reader reader${isWide ? "" : " is-sheet"}`}
      {...(!isWide && { role: "dialog", "aria-modal": true })}
      aria-label={newDate ? "Thêm bài mới" : entry ? `Đọc bài ${entry.title}` : "Đọc bài"}
    >
      {newDate ? (
        <>
          {!isWide && <header className="post-reader-head"><div className="post-reader-state"><p>Thêm bài mới</p><button type="button" className="plan-close" aria-label="Đóng" onClick={onClose}>×</button></div></header>}
          <div className="post-reader-body">
            <PlanForm key={newDate} newDate={newDate} today={board.today} statuses={board.statuses} groups={actions.groups} busy={busy} onSave={actions.add} onCancel={onClose} />
          </div>
        </>
      ) : entry
        ? <Entry key={entry.key} entry={entry} board={board} busy={busy} actions={actions} tab={tab} onTab={(next) => setPicked({ key: entry.key, tab: next })} onClose={onClose} isWide={isWide} />
        : <p className="reader-none">Bấm vào một chiếc ly hoặc một bài trong danh sách để đọc.</p>}
    </aside>
  );
  // Màn hình hẹp: khung đọc phủ kín màn hình, nằm trên thanh đầu trang và thanh dưới.
  return isWide ? content : createPortal(content, document.querySelector(".work") ?? document.body);
}
