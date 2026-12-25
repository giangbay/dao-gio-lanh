// Sửa một dòng trong lịch, hoặc thêm bài mới. Lưu xong thì file Google Sheets đổi theo.
import { useState } from "react";
import { PLAN_TONES } from "./labels.js";
import { Field, Options } from "./parts.jsx";
import { dayLabel } from "./planDays.js";

const EMPTY = { title: "", group: "", keyword: "", summary: "", date: "" };

export default function PlanForm({ item, newDate, today, statuses, groups, busy, onSave, onCancel }) {
  const [edits, setEdits] = useState({});
  const isNew = !item;
  const values = { ...(isNew ? { ...EMPTY, date: newDate } : item), ...edits };
  const set = (field) => (event) => setEdits((current) => ({ ...current, [field]: event.target.value }));
  const changes = Object.fromEntries(Object.entries(edits).filter(([field, value]) => value !== (item?.[field] ?? "")));
  const isDirty = isNew || Object.keys(changes).length > 0;
  const isPublished = item?.status === "Đã đăng";
  const links = (item?.link ?? "").split(/\s+/).filter((link) => /^https?:\/\//.test(link));

  return (
    <form className="plan-form" onSubmit={async (event) => { event.preventDefault(); if (await onSave(isNew ? values : changes)) setEdits({}); }}>
      {isNew && <h3>Bài mới cho {dayLabel(newDate)}</h3>}
      <Field label="Tiêu đề"><textarea className="plan-title" rows={2} required maxLength={200} autoFocus={isNew} value={values.title} onChange={set("title")} /></Field>
      <div className="plan-pair">
        <Field label="Ngày đăng"><input type="date" min={isPublished ? undefined : today} disabled={isPublished} required={isNew} value={values.date} onChange={set("date")} /></Field>
        <Field label="Nhóm chủ đề"><input list="nhom-bai" maxLength={80} value={values.group} onChange={set("group")} /></Field>
        {!isNew && (
          <Field label="Trạng thái">
            <select className={PLAN_TONES[values.status]} value={values.status} onChange={set("status")}>
              <Options from={Object.fromEntries((statuses.includes(values.status) ? statuses : [values.status, ...statuses]).map((status) => [status, status]))} />
            </select>
          </Field>
        )}
        <Field label="Từ khoá chính"><input maxLength={200} value={values.keyword} onChange={set("keyword")} /></Field>
      </div>
      <datalist id="nhom-bai">{groups.map((group) => <option key={group} value={group} />)}</datalist>
      <Field label="Tóm tắt"><textarea rows={4} maxLength={4000} value={values.summary} onChange={set("summary")} /></Field>
      {isDirty && (
        <div className="plan-save">
          <button className="button" disabled={busy}>{isNew ? "Thêm vào lịch" : "Lưu thay đổi"}</button>
          <button className="button button-outline" type="button" onClick={isNew ? onCancel : () => setEdits({})}>Bỏ</button>
        </div>
      )}
      {(item?.image || links.length > 0) && (
        <dl className="plan-more">
          {item.image && <><dt>Gợi ý ảnh</dt><dd>{item.image}</dd></>}
          {links.length > 0 && <><dt>Đường dẫn</dt><dd>{links.map((link) => <a key={link} href={link} target="_blank" rel="noopener">{link.replace(/^https?:\/\//, "")}</a>)}</dd></>}
        </dl>
      )}
    </form>
  );
}
