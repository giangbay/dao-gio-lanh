import { useState } from "react";
import Icon from "../../components/common/Icon.jsx";
import { formatDate, formatPrice } from "../../utils/format.js";
import { formatDuration, getDeviations, getMinutes, getPay, minutesIn, toClock, toMoment } from "../../utils/payroll.js";

const SHIFT_NAMES = { "07:00": "ca sáng", "12:00": "ca chiều", "17:00": "ca tối" };

function getStatus(shift, today) {
  if (shift.isCompleted) return { label: "Đã xác nhận", tone: "good" };
  if (shift.claimedInAt) return { label: "Đã khai giờ, chờ xác nhận", tone: "wait" };
  if (shift.checkInAt && shift.checkOutAt) return { label: "Chờ xác nhận", tone: "wait" };
  if (shift.checkInAt) return shift.shiftDate === today ? { label: "Đang làm", tone: "good" } : { label: "Quên bấm ra", tone: "bad" };
  return { label: shift.isApproved ? "Không chấm công" : "Lịch chưa duyệt", tone: "" };
}

/** Nhập giờ vào, giờ ra. Quản trị viên lưu là xác nhận luôn; nhân viên gửi thì nằm chờ xác nhận. */
export function HoursForm({ shift, isAdmin, isSaving, onSave, onClose }) {
  const [clockIn, setClockIn] = useState(toClock(shift.claimedInAt ?? shift.checkInAt) || shift.startTime);
  const [clockOut, setClockOut] = useState(toClock(shift.claimedOutAt ?? shift.checkOutAt) || shift.endTime);
  const [note, setNote] = useState(shift.claimNote ?? "");
  const minutes = minutesIn(toMoment(shift.shiftDate, clockIn), toMoment(shift.shiftDate, clockOut));
  const isValid = clockIn < clockOut;

  return (
    <form
      className="hours-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (isValid) onSave({ checkInAt: toMoment(shift.shiftDate, clockIn), checkOutAt: toMoment(shift.shiftDate, clockOut), ...(isAdmin ? {} : { note }) });
      }}
    >
      <label>Giờ vào<input type="time" value={clockIn} required onChange={(event) => setClockIn(event.target.value)} /></label>
      <label>Giờ ra<input type="time" value={clockOut} required onChange={(event) => setClockOut(event.target.value)} /></label>
      {!isAdmin && <label className="hours-note">Lời nhắn (không bắt buộc)<input value={note} maxLength={200} placeholder="Ví dụ: quên bấm giờ ra" onChange={(event) => setNote(event.target.value)} /></label>}
      <p role="status">{isValid ? <><strong>{formatDuration(minutes)}</strong>, {formatPrice(getPay(minutes))}{!isAdmin && " khi được xác nhận"}</> : "Giờ ra phải sau giờ vào"}</p>
      <div>
        <button className="button button-small" type="submit" disabled={isSaving || !isValid}>
          {isSaving ? "Đang lưu…" : !isAdmin ? "Gửi quản trị viên xác nhận" : shift.isCompleted ? "Lưu giờ" : "Lưu và xác nhận công"}
        </button>
        <button className="order-edit" type="button" disabled={isSaving} onClick={onClose}>Đóng</button>
      </div>
    </form>
  );
}

/** Một ca đã qua trong bảng công: giờ thật, số giờ, tiền tạm tính và việc quản trị viên cần làm. */
export default function WorkedShift({ shift, today, isAdmin, isSaving, error, onConfirm, onSaveHours, onClaim, onReopen }) {
  const [isEditing, setIsEditing] = useState(false);
  const status = getStatus(shift, today);
  const minutes = getMinutes(shift);
  const isComplete = Boolean(shift.checkInAt && shift.checkOutAt);
  const claimed = !shift.isCompleted && shift.claimedInAt ? minutesIn(shift.claimedInAt, shift.claimedOutAt) : 0;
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
      {claimed > 0 && (
        <p className="worked-claim">
          <span>{isAdmin ? `${shift.staffName} khai` : "Bạn đã khai"}</span>
          <b>{toClock(shift.claimedInAt)} đến {toClock(shift.claimedOutAt)}</b>, {formatDuration(claimed)}, {formatPrice(getPay(claimed))}
          {shift.claimNote && <q>{shift.claimNote}</q>}
        </p>
      )}
      <p className="worked-tags">
        {showsStatus && <em className={status.tone && `is-${status.tone}`}>{status.label}</em>}
        {deviations.map((text) => <em key={text} className="is-note">{text}</em>)}
      </p>
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      {!isAdmin && !isEditing && !shift.isCompleted && (
        <div className="worked-actions">
          <button className="button button-small button-outline" type="button" disabled={isSaving} onClick={() => setIsEditing(true)}><Icon name="clock" />{claimed ? "Sửa giờ đã khai" : "Nhập giờ làm"}</button>
        </div>
      )}
      {isAdmin && !isEditing && (
        <div className="worked-actions">
          {claimed > 0 && <button className="button button-small" type="button" disabled={isSaving} onClick={() => onConfirm(shift, "claim")}><Icon name="check" />{isSaving ? "Đang lưu…" : "Xác nhận giờ khai"}</button>}
          {isComplete && !shift.isCompleted && !claimed && (
            <button className="button button-small" type="button" disabled={isSaving} onClick={() => onConfirm(shift)}><Icon name="check" />{isSaving ? "Đang lưu…" : "Xác nhận công"}</button>
          )}
          <button className={isComplete || claimed ? "order-edit" : "button button-small button-outline"} type="button" disabled={isSaving} onClick={() => setIsEditing(true)}>
            {isComplete || claimed ? "Sửa giờ" : "Nhập giờ"}
          </button>
          {Boolean(shift.isCompleted) && <button className="order-edit" type="button" disabled={isSaving} onClick={() => onReopen(shift)}>Bỏ xác nhận</button>}
        </div>
      )}
      {isEditing && (
        <HoursForm
          shift={shift}
          isAdmin={isAdmin}
          isSaving={isSaving}
          onClose={() => setIsEditing(false)}
          onSave={async (hours) => {
            if (await (isAdmin ? onSaveHours : onClaim)(shift, hours)) setIsEditing(false);
          }}
        />
      )}
    </li>
  );
}
