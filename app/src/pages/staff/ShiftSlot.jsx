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

/** Một ca trong ngày: giờ làm, ai đã đăng ký, nút đăng ký và ô ghi chú. */
export default function ShiftSlot({ option, people, isMine, isPast, isLoading, form, onOpen }) {
  const isFull = people.length >= MAX_PEOPLE;
  const noteId = `ghi-chu-ca-${option.tone}`;
  const blockedLabel = isMine ? "Đã đăng ký" : isFull ? "Đủ người" : isPast ? "Đã qua" : "";

  return (
    <section className={`slot is-${option.tone}`} aria-label={`Ca ${option.name.toLowerCase()} ${option.startTime} đến ${option.endTime}`}>
      <header>
        <Icon name={option.icon} />
        <h4>{option.name}</h4>
        <time dateTime={`${option.startTime}/${option.endTime}`}>{option.startTime}–{option.endTime}</time>
      </header>
      <div className="slot-action">
        {blockedLabel
          ? <span className={`slot-state${isMine ? " is-mine" : ""}`}>{isMine && <Icon name="check" />}{blockedLabel}</span>
          : !form && <button className="slot-register" type="button" disabled={isLoading} onClick={onOpen}>Đăng ký</button>}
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
          <label htmlFor={noteId}>Ghi chú (không bắt buộc)</label>
          <textarea id={noteId} value={form.note} onChange={(event) => form.onNote(event.target.value)} maxLength={300} rows={2} />
          <div>
            <button className="button button-small" type="submit" disabled={form.isSaving}>{form.isSaving ? "Đang lưu…" : "Gửi đăng ký"}</button>
            <button className="slot-cancel" type="button" disabled={form.isSaving} onClick={form.onClose}>Đóng</button>
          </div>
        </form>
      )}
    </section>
  );
}
