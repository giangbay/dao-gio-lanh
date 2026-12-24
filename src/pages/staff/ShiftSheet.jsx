import Drawer from "../../components/layout/Drawer.jsx";
import Icon from "../../components/common/Icon.jsx";
import { stateOf, toneOf } from "./WeekBoard.jsx";

/** Ngăn bên phải của một ca: ai đang làm, duyệt hay huỷ, và chỗ còn trống để xếp người hoặc đăng ký. */
export default function ShiftSheet({ slot, isAdmin, staff, error, busy, canCancel, onApprove, onCancel, form, onJoin, onClose }) {
  const { option, day, people, isMine, canJoin, isEnded } = slot;
  const taken = new Set(people.map(({ userId }) => String(userId)));
  return (
    <Drawer title={`Ca ${option.name.toLowerCase()}, ${day.isToday ? "hôm nay" : day.weekday.toLowerCase()} ${day.dayMonth}`} onClose={onClose} className="shift-sheet">
      <p className={`sheet-time is-${option.tone}`}><Icon name={option.icon} />{option.startTime} đến {option.endTime}<b>{people.length}/2 người</b></p>
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      <ul className="sheet-people">
        {people.map((shift) => {
          const state = stateOf(shift, slot);
          const canApprove = isAdmin && !shift.isApproved && !shift.checkInAt && !shift.checkOutAt;
          return (
            <li key={shift.id}>
              <i aria-hidden="true" style={{ "--tone": toneOf(shift.staffName) }}>{shift.staffName.trim().slice(0, 1).toUpperCase()}</i>
              <div>
                <strong>{shift.staffName}</strong>
                <span className="shift-state" data-tone={state.tone}>{state.text}</span>
                {shift.note && <p>{shift.note}</p>}
              </div>
              {(canApprove || canCancel(shift)) && (
                <span className="sheet-actions">
                  {canApprove && <button className="button button-small" type="button" disabled={busy.approving === String(shift.id)} aria-label={`Duyệt ca của ${shift.staffName}`} onClick={() => onApprove(shift)}><Icon name="check" />{busy.approving === String(shift.id) ? "Đang duyệt…" : "Duyệt ca"}</button>}
                  {canCancel(shift) && <button className="order-cancel" type="button" disabled={busy.cancelling === String(shift.id)} aria-label={`Huỷ ca của ${shift.staffName}`} onClick={() => onCancel(shift)}>{busy.cancelling === String(shift.id) ? "Đang huỷ…" : "Huỷ ca"}</button>}
                </span>
              )}
            </li>
          );
        })}
        {people.length === 0 && <li className="is-none">{isEnded ? "Ca này không có ai làm." : "Chưa có ai trong ca này."}</li>}
      </ul>
      {canJoin ? (
        <form className="sheet-form" onSubmit={(event) => { event.preventDefault(); onJoin(); }}>
          <h3>{isAdmin ? "Xếp thêm người" : "Đăng ký ca này"}</h3>
          {isAdmin && (
            <div className="sheet-staff" role="radiogroup" aria-label="Người làm">
              {staff.filter((person) => !taken.has(String(person.id))).map((person) => (
                <label key={person.id}>
                  <input type="radio" name="nguoi-lam" value={person.id} checked={form.staffId === String(person.id)} onChange={() => form.onStaff(String(person.id))} required />
                  <i aria-hidden="true" style={{ "--tone": toneOf(person.name) }}>{person.name.trim().slice(0, 1).toUpperCase()}</i>{person.name}
                </label>
              ))}
            </div>
          )}
          <label>Ghi chú (không bắt buộc)<textarea value={form.note} onChange={(event) => form.onNote(event.target.value)} maxLength={300} rows={2} /></label>
          <button className="button" type="submit" disabled={busy.isJoining || (isAdmin && !form.staffId)}>{busy.isJoining ? "Đang lưu…" : isAdmin ? "Xếp vào ca" : "Gửi đăng ký"}</button>
        </form>
      ) : <p className="sheet-full">{isMine && !isAdmin ? "Bạn đã có tên trong ca này." : people.length >= 2 ? "Ca đã đủ hai người." : "Ca đã qua nên không đăng ký được nữa."}</p>}
    </Drawer>
  );
}
