// Đặt mục tiêu cho kỳ kế hoạch: bắt đầu ngày nào, mấy tuần, mỗi tuần mấy bài, viết trước bao nhiêu ngày.
import { useState } from "react";
import { Field } from "./parts.jsx";
import { shiftDay } from "./planDays.js";

export default function PlanGoal({ goal, end, today, busy, onSave, onClose }) {
  // Kỳ cũ đã hết thì gợi ý kỳ nối tiếp, giữ nguyên nhịp đăng.
  const [values, setValues] = useState(() => ({ ...goal, start: today > end ? shiftDay(end, 1) : goal.start }));
  const number = (field, least, most) => (
    <input
      type="number" inputMode="numeric" min={least} max={most} required value={values[field]}
      onChange={(event) => setValues({ ...values, [field]: event.target.value === "" ? "" : Number(event.target.value) })}
    />
  );
  return (
    <form className="goal-form" onSubmit={async (event) => { event.preventDefault(); if (await onSave(values)) onClose(); }}>
      <Field label="Bắt đầu từ ngày"><input type="date" required value={values.start} onChange={(event) => setValues({ ...values, start: event.target.value })} /></Field>
      <Field label="Số tuần">{number("weeks", 1, 8)}</Field>
      <Field label="Số bài mỗi tuần">{number("perWeek", 1, 21)}</Field>
      <Field label="Viết trước (ngày)">{number("stock", 3, 30)}</Field>
      <div className="plan-save">
        <button className="button" disabled={busy}>Lưu mục tiêu{values.weeks && values.perWeek ? ` ${values.weeks * values.perWeek} bài` : ""}</button>
        <button className="button button-outline" type="button" onClick={onClose}>Bỏ</button>
      </div>
    </form>
  );
}
