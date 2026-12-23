import Icon from "../../components/Icon.jsx";

const MAX_PEOPLE = 2;

function Person({ shift, status, canApprove, canCancel, isApproving, isCancelling, onApprove, onCancel }) {
  return (
    <li>
      <strong>{shift.staffName}</strong>
      <em className={shift.isApproved ? "is-approved" : undefined}>{status}</em>
      {shift.note && <p>{shift.note}</p>}
      {(canApprove || canCancel) && (
        <span className="slot-person-actions">
          {canApprove && (
            <button className="slot-approve" type="button" disabled={isApproving} aria-label={`Xác nhận ca của ${shift.staffName}`} onClick={onApprove}>
              {isApproving ? "Đang duyệt…" : "Xác nhận"}
            </button>
          )}
          {canCancel && (
            <button className="slot-cancel" type="button" disabled={isCancelling} aria-label={`Huỷ ca của ${shift.staffName}`} onClick={onCancel}>
              {isCancelling ? "Đang huỷ…" : "Huỷ ca"}
            </button>
          )}
        </span>
      )}
    </li>
  );
}

/** Một ca trong ngày: giờ làm, ai đã đăng ký, nút đăng ký (nhân viên) hoặc xếp ca (quản trị viên). */
export default function ShiftSlot({ option, people, isAdmin, isMine, isPast, isLoading, form, onOpen }) {
  const isFull = people.length >= MAX_PEOPLE;
  const noteId = `ghi-chu-ca-${option.tone}`;
  const staffId = `nguoi-lam-ca-${option.tone}`;
  // Quản trị viên xếp được cả ca đã qua trong tuần, để ghi công cho người quên đăng ký.
  const blockedLabel = isMine && !isAdmin ? "Đã đăng ký" : isFull ? "Đủ người" : isPast && !isAdmin ? "Đã qua" : "";

  return (
    <section className={`slot is-${option.tone}`} aria-label={`Ca ${option.name.toLowerCase()} ${option.startTime} đến ${option.endTime}`}>
      <header>
        <Icon name={option.icon} />
        <h4>{option.name}</h4>
        <time dateTime={`${option.startTime}/${option.endTime}`}>{option.startTime}–{option.endTime}</time>
      </header>
      <div className="slot-action">
        {blockedLabel
          ? <span className={`slot-state${isMine && !isAdmin ? " is-mine" : ""}`}>{isMine && !isAdmin && <Icon name="check" />}{blockedLabel}</span>
          : !form && <button className="slot-register" type="button" disabled={isLoading} onClick={onOpen}>{isAdmin ? "Xếp ca" : "Đăng ký"}</button>}
        <small className="slot-count" aria-label={`${people.length} trên ${MAX_PEOPLE} người`}>
          {Array.from({ length: MAX_PEOPLE }, (_, index) => <i key={index} className={index < people.length ? "is-taken" : undefined} />)}
          {people.length}/{MAX_PEOPLE}
        </small>
      </div>
      {people.length > 0
        ? <ul className="slot-people">{people.map((person) => <Person key={person.shift.id} {...person} />)}</ul>
        : !form && <p className="slot-empty">{isPast ? "Không ai đăng ký" : "Còn trống cả hai chỗ"}</p>}
      {form && (
        <form
          className="slot-form"
          onSubmit={(event) => {
            event.preventDefault();
            form.onSubmit();
          }}
        >
          {isAdmin && (
            <>
              <label htmlFor={staffId}>Người làm</label>
              <select id={staffId} value={form.staffId} required onChange={(event) => form.onStaff(event.target.value)}>
                <option value="">Chọn người</option>
                {form.staff.map((person) => (
                  <option key={person.id} value={person.id} disabled={people.some(({ shift }) => String(shift.userId) === String(person.id))}>{person.name}</option>
                ))}
              </select>
            </>
          )}
          <label htmlFor={noteId}>Ghi chú (không bắt buộc)</label>
          <textarea id={noteId} value={form.note} onChange={(event) => form.onNote(event.target.value)} maxLength={300} rows={2} />
          <div>
            <button className="button button-small" type="submit" disabled={form.isSaving}>{form.isSaving ? "Đang lưu…" : isAdmin ? "Xếp ca" : "Gửi đăng ký"}</button>
            <button className="slot-cancel" type="button" disabled={form.isSaving} onClick={form.onClose}>Đóng</button>
          </div>
        </form>
      )}
    </section>
  );
}
