// Thẻ chi tiết của một bài trong lịch. Màn hình rộng: cột bên phải. Màn hình hẹp: tấm trượt lên khi bấm vào bài.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Field, Options } from "./parts.jsx";
import { PLAN_TONES } from "./labels.js";
import { dayName, shortDay } from "./planDays.js";

const WIDE = "(min-width: 1241px)";
const watchWidth = (notify) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

const EMPTY = { title: "", group: "", keyword: "", summary: "" };

export default function PlanPanel({ item, newDate, today, approval, statuses, groups, isOpen, busy, onClose, onApprove, onHold, onSave, onAdd, onAskFix }) {
  const [edits, setEdits] = useState({});
  const [fix, setFix] = useState(null);
  const panel = useRef(null);
  const isWide = useSyncExternalStore(watchWidth, () => window.matchMedia(WIDE).matches, () => true);
  const isNew = Boolean(newDate);
  const values = { ...(isNew ? { ...EMPTY, date: newDate } : item), ...edits };
  const set = (field) => (event) => setEdits((current) => ({ ...current, [field]: event.target.value }));
  const changes = Object.fromEntries(Object.entries(edits).filter(([field, value]) => isNew || value !== (item?.[field] ?? "")));
  const isDirty = isNew || Object.keys(changes).length > 0;

  useEffect(() => {
    if (!isOpen) return undefined;
    panel.current?.focus({ preventScroll: true });
    const onKey = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // Chỉ chạy khi mở: onClose đổi theo từng lần vẽ lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!item && !isNew) return null;
  const isPublished = item?.status === "Đã đăng";
  const links = (item?.link ?? "").split(/\s+/).filter((link) => /^https?:\/\//.test(link));
  const canApprove = approval && item?.status === "Chờ duyệt" && item.draft && !isDirty;
  const isHeld = ["Ý tưởng", "Đang viết nháp"].includes(item?.status);

  const content = (
    <>
      <button type="button" className={`plan-shade${isOpen ? " is-open" : ""}`} tabIndex={-1} aria-hidden="true" onClick={onClose} />
      <aside
        ref={panel}
        tabIndex={-1}
        className={`plan-panel${isOpen ? " is-open" : ""}`}
        {...(!isWide && { role: "dialog", "aria-modal": true })}
        aria-label={isNew ? "Thêm bài mới" : `Bài ${item.code}`}
      >
        <form onSubmit={async (event) => {
          event.preventDefault();
          if (isNew ? await onAdd(values) : await onSave(item.code, changes)) setEdits({});
        }}>
          <p className="plan-panel-top">
            <span>{isNew ? `Bài mới cho ${dayName(newDate)} ${shortDay(newDate)}` : `${item.code}${item.group ? ` · ${item.group}` : ""}`}</span>
            <button type="button" className="plan-close" aria-label="Đóng" onClick={onClose}>×</button>
          </p>
          {item?.draft?.cover && <img src={item.draft.cover} alt="" width="480" height="320" />}
          <Field label="Tiêu đề">
            <textarea className="plan-title" rows={2} required maxLength={200} value={values.title} onChange={set("title")} />
          </Field>
          <div className="plan-pair">
            <Field label="Ngày đăng">
              <input type="date" min={isPublished ? undefined : today} disabled={isPublished} required={isNew} value={values.date} onChange={set("date")} />
            </Field>
            {isNew
              ? <Field label="Nhóm"><input list="nhom-bai" maxLength={80} value={values.group} onChange={set("group")} /></Field>
              : (
                <Field label="Trạng thái">
                  <select className={PLAN_TONES[values.status]} value={values.status} onChange={set("status")}>
                    <Options from={Object.fromEntries((statuses.includes(values.status) ? statuses : [values.status, ...statuses]).map((status) => [status, status]))} />
                  </select>
                </Field>
              )}
          </div>
          <datalist id="nhom-bai">{groups.map((group) => <option key={group} value={group} />)}</datalist>
          <Field label="Từ khoá chính"><input maxLength={200} value={values.keyword} onChange={set("keyword")} /></Field>
          <Field label="Tóm tắt"><textarea rows={3} maxLength={4000} value={values.summary} onChange={set("summary")} /></Field>

          {isDirty && (
            <div className="plan-save">
              <button className="button" disabled={busy}>{isNew ? "Thêm vào lịch" : "Lưu thay đổi"}</button>
              <button className="button button-outline" type="button" onClick={isNew ? onClose : () => setEdits({})}>Bỏ</button>
            </div>
          )}
        </form>

        {!isNew && !isDirty && (
          <div className="plan-do">
            {canApprove && <button className="button" type="button" disabled={busy} onClick={() => onApprove(item.code)}>Duyệt bài này</button>}
            {item.draft && !item.live && <Link className="button button-outline" to={`/admin/reviews/${item.draft.slug}`}>Đọc bản nháp và ảnh</Link>}
            {item.live && item.draft && <a className="button button-outline" href={`/blog/${item.draft.slug}`} target="_blank" rel="noopener">Xem trên web</a>}
            {item.draft && !item.live && fix === null && <button className="button button-outline" type="button" onClick={() => setFix("")}>Yêu cầu sửa</button>}
            {!approval && item.draft && !item.live && (
              <button className={`button${isHeld ? "" : " button-outline"}`} type="button" disabled={busy} onClick={() => onHold(item.code, !isHeld)}>
                {isHeld ? "Cho đăng theo lịch" : "Giữ lại bài này"}
              </button>
            )}
            {!item.draft && <p className="plan-hint">Đội nội dung chưa gửi bản nháp cho bài này{approval && " nên chưa duyệt được"}.</p>}
            {!approval && item.draft && !item.live && isHeld && <p className="plan-hint">Bài đang được giữ lại, chưa lên web dù tới ngày.</p>}
            {item.status === "Đã duyệt" && item.draft && !item.live && <p className="plan-hint">Bài sẽ tự lên web lúc 7:00 ngày {shortDay(item.date)}.</p>}
          </div>
        )}
        {fix !== null && !isDirty && (
          <form className="plan-fix" onSubmit={async (event) => { event.preventDefault(); if (await onAskFix(item.draft.slug, fix)) setFix(null); }}>
            <Field label="Cần sửa gì?">
              <textarea rows={3} required maxLength={4000} autoFocus value={fix} placeholder="Đoạn nào cần sửa, thêm hay bỏ?" onChange={(event) => setFix(event.target.value)} />
            </Field>
            <div className="plan-save">
              <button className="button" disabled={busy}>Gửi cho đội</button>
              <button className="button button-outline" type="button" onClick={() => setFix(null)}>Bỏ</button>
            </div>
          </form>
        )}
        {(item?.image || links.length > 0) && (
          <dl className="plan-more">
            {item.image && <><dt>Gợi ý ảnh</dt><dd>{item.image}</dd></>}
            {links.length > 0 && <><dt>Đường dẫn</dt><dd>{links.map((link) => <a key={link} href={link} target="_blank" rel="noopener">{link.replace(/^https?:\/\//, "")}</a>)}</dd></>}
          </dl>
        )}
      </aside>
    </>
  );
  // Màn hình hẹp: tấm trượt phải nằm trên thanh đầu trang và thanh dưới, nên đưa ra ngoài vùng cuộn.
  return isWide ? content : createPortal(content, document.querySelector(".work") ?? document.body);
}
