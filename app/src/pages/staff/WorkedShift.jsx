import { useState } from "react";
import Icon from "../../components/Icon.jsx";
import { formatDate, formatPrice } from "../../format.js";
import { formatDuration, getDeviations, getMinutes, getPay, toClock, toMoment } from "../../payroll.js";

const SHIFT_NAMES = { "07:00": "ca sáng", "12:00": "ca chiều", "17:00": "ca tối" };

function getStatus(shift, today) {
  if (shift.isCompleted) return { label: "Đã xác nhận", tone: "good" };
  if (shift.checkInAt && shift.checkOutAt) return { label: "Chờ xác nhận", tone: "wait" };
  if (shift.checkInAt) return shift.shiftDate === today ? { label: "Đang làm", tone: "good" } : { label: "Quên bấm ra", tone: "bad" };
  return { label: shift.isApproved ? "Không chấm công" : "Lịch chưa duyệt", tone: "" };
}

function HoursForm({ shift, isSaving, onSave, onClose }) {
  const [clockIn, setClockIn] = useState(toClock(shift.checkInAt) || shift.startTime);
  const [clockOut, setClockOut] = useState(toClock(shift.checkOutAt) || shift.endTime);
  const minutes = (new Date(toMoment(shift.shiftDate, clockOut)) - new Date(toMoment(shift.shiftDate, clockIn))) / 60_000;
  const isValid = minutes > 0;

  return (
    <form
      className="hours-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (isValid) onSave({ checkInAt: toMoment(shift.shiftDate, clockIn), checkOutAt: toMoment(shift.shiftDate, clockOut) });
      }}
    >
      <label>Giờ vào<input type="time" value={clockIn} required onChange={(event) => setClockIn(event.target.value)} /></label>
      <label>Giờ ra<input type="time" value={clockOut} required onChange={(event) => setClockOut(event.target.value)} /></label>
      <p role="status">{isValid ? <><strong>{formatDuration(minutes)}</strong>, {formatPrice(getPay(minutes))}</> : "Giờ ra phải sau giờ vào"}</p>
      <div>
        <button className="button button-small" type="submit" disabled={isSaving || !isValid}>
          {isSaving ? "Đang lưu…" : shift.isCompleted ? "Lưu giờ" : "Lưu và xác nhận công"}
        </button>
        <button className="slot-cancel" type="button" disabled={isSaving} onClick={onClose}>Đóng</button>
      </div>
    </form>
  );
}

/** Một ca đã qua trong bảng công: giờ thật, số giờ, tiền tạm tính và việc quản trị viên cần làm. */
export default function WorkedShift({ shift, today, isAdmin, isSaving, error, onConfirm, onSaveHours, onReopen }) {
  const [isEditing, setIsEditing] = useState(false);
  const status = getStatus(shift, today);
  const minutes = getMinutes(shift);
  const isComplete = Boolean(shift.checkInAt && shift.checkOutAt);
  const deviations = getDeviations(shift);
  // Quản trị viên xem ca này trong khung "Chờ bạn xác nhận" nên không nhắc lại.
  const showsStatus = !(isAdmin && status.tone === "wait");

  return (
    <li className={`worked${isEditing ? " is-editing" : ""}`}>
      <div className="worked-who">
        <strong>{isAdmin ? shift.staffName : formatDate(shift.shiftDate, { weekday: "long", day: "numeric", month: "numeric" })}</strong>
        <span>{isAdmin && `${formatDate(shift.shiftDate, { weekday: "long", day: "numeric", month: "numeric" })}, `}{SHIFT_NAMES[shift.startTime] ?? "ca"} {shift.startTime}–{shift.endTime}</span>
      </div>
      <dl className="worked-clock">
        <div><dt>Vào</dt><dd>{toClock(shift.checkInAt) || "--:--"}</dd></div>
        <div><dt>Ra</dt><dd>{toClock(shift.checkOutAt) || "--:--"}</dd></div>
        {isComplete && <div className="worked-sum"><dt>{formatDuration(minutes)}</dt>{isAdmin && <dd>{formatPrice(getPay(minutes))}</dd>}</div>}
      </dl>
      <p className="worked-tags">
        {showsStatus && <em className={status.tone && `is-${status.tone}`}>{status.label}</em>}
        {deviations.map((text) => <em key={text} className="is-note">{text}</em>)}
        {!isAdmin && status.tone === "bad" && <span>Bạn báo quản trị viên nhập giờ ra giúp.</span>}
      </p>
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      {isAdmin && !isEditing && (
        <div className="worked-actions">
          {isComplete && !shift.isCompleted && (
            <button className="button button-small" type="button" disabled={isSaving} onClick={() => onConfirm(shift)}><Icon name="check" />{isSaving ? "Đang lưu…" : "Xác nhận công"}</button>
          )}
          <button className={isComplete ? "slot-cancel is-quiet" : "button button-small button-outline"} type="button" disabled={isSaving} onClick={() => setIsEditing(true)}>
            {isComplete ? "Sửa giờ" : "Nhập giờ"}
          </button>
          {Boolean(shift.isCompleted) && <button className="slot-cancel is-quiet" type="button" disabled={isSaving} onClick={() => onReopen(shift)}>Bỏ xác nhận</button>}
        </div>
      )}
      {isEditing && (
        <HoursForm
          shift={shift}
          isSaving={isSaving}
          onClose={() => setIsEditing(false)}
          onSave={async (hours) => {
            if (await onSaveHours(shift, hours)) setIsEditing(false);
          }}
        />
      )}
    </li>
  );
}
