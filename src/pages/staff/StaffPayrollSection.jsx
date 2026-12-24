import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchApi } from "../../api.js";
import Icon from "../../components/common/Icon.jsx";
import { formatDate, formatPrice } from "../../utils/format.js";
import { connectLive } from "../../utils/liveSocket.js";
import { formatDuration, getMinutes, getPay, toClock, toMoment } from "../../utils/payroll.js";
import WorkedShift from "./WorkedShift.jsx";

const PAGE_SIZE = 12;
const VIETNAM_DATE = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
const getToday = (now = new Date()) => VIETNAM_DATE.format(now);
const newestFirst = (a, b) => b.shiftDate.localeCompare(a.shiftDate) || b.startTime.localeCompare(a.startTime);

/** Ca trong tháng và, với quản trị viên, mọi ca còn chờ xác nhận dù ở tháng nào. */
function useWorkedShifts(month, isAdmin) {
  const [state, setState] = useState({ month: "", shifts: [], unconfirmed: [], error: "" });
  const latest = useRef(0);
  const load = useCallback(() => {
    // Đổi tháng liên tiếp thì chỉ nhận kết quả của lần hỏi cuối.
    const turn = ++latest.current;
    const settle = (next) => turn === latest.current && setState(next);
    return Promise.all([
      fetchApi(`/staff-shifts?month=${month}`),
      isAdmin ? fetchApi("/staff-shifts?unconfirmed=1") : [],
    ])
      .then(([shifts, unconfirmed]) => settle({ month, shifts, unconfirmed, error: "" }))
      .catch((error) => settle((current) => ({ ...current, month, error: error.message })));
  }, [month, isAdmin]);
  useEffect(() => {
    load();
    return connectLive((socket) => {
      for (const event of ["created", "deleted", "approval-updated", "attendance-updated"]) socket.on(`staff-shift:${event}`, load);
    });
  }, [load]);
  return { ...state, loading: state.month !== month, reload: load };
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function countdown(milliseconds) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60].map((part) => String(part).padStart(2, "0")).join(":");
}

/** Ca hôm nay của nhân viên, với nút bấm vào và bấm ra. */
function TodayShift({ shift, isSaving, onClock }) {
  const now = useNow();
  const start = new Date(toMoment(shift.shiftDate, shift.startTime));
  const end = new Date(toMoment(shift.shiftDate, shift.endTime));
  const message =
    !shift.isApproved ? "Đang chờ quản trị viên duyệt lịch." :
    shift.checkOutAt ? `Bạn đã làm ${formatDuration(getMinutes(shift))}, từ ${toClock(shift.checkInAt)} đến ${toClock(shift.checkOutAt)}.` :
    shift.checkInAt ? `Bạn vào làm lúc ${toClock(shift.checkInAt)}. Nhớ bấm ra trước 0:00.` :
    now >= end ? "Ca đã kết thúc mà chưa chấm công. Bạn bấm “Nhập giờ làm” ở danh sách bên dưới." :
    now < start ? `Bấm vào làm được sau ${countdown(start - now)}.` : "Đã tới giờ làm.";
  const action = !shift.isApproved || shift.checkOutAt ? null : shift.checkInAt ? "check-out" : now < end ? "check-in" : null;

  return (
    <article className="today-shift">
      <div>
        <strong>{shift.startTime}–{shift.endTime}</strong>
        <p role="status">{message}</p>
      </div>
      {action && (
        <button className="button" type="button" disabled={isSaving || (action === "check-in" && now < start)} onClick={() => onClock(shift, action)}>
          {isSaving ? "Đang lưu…" : action === "check-in" ? "Vào làm" : "Ra về"}
        </button>
      )}
    </article>
  );
}

function StaffTotals({ staff }) {
  if (staff.length === 0) return null;
  return (
    <section className="payroll-people">
      <h3>Theo từng người</h3>
      <ul>
        {staff.map((person) => (
          <li key={person.id}>
            <span className="avatar" aria-hidden="true">{person.name.trim().slice(0, 1).toUpperCase()}</span>
            <span><strong>{person.name}</strong><small>{person.count} ngày công, {formatDuration(person.minutes)}</small></span>
            <b>{formatPrice(person.pay)}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function StaffPayrollSection({ isAdmin = false }) {
  const today = getToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const { shifts, unconfirmed, error: loadError, loading, reload } = useWorkedShifts(month, isAdmin);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState({ id: null, message: "" });
  const [limit, setLimit] = useState(PAGE_SIZE);

  const confirmed = shifts.filter((shift) => shift.isCompleted);
  const minutes = confirmed.reduce((sum, shift) => sum + getMinutes(shift), 0);
  const waitingIds = new Set(unconfirmed.map(({ id }) => String(id)));
  // Ca hôm nay hết giờ là nằm ngay trong danh sách, để người quên chấm công nhập giờ luôn trong ngày.
  const isOver = (shift) => shift.shiftDate < today || ((shift.isCompleted || new Date(toMoment(shift.shiftDate, shift.endTime)) <= new Date()));
  const past = shifts.filter((shift) => !waitingIds.has(String(shift.id)) && isOver(shift)).sort(newestFirst);
  const todayShifts = isAdmin ? [] : shifts.filter(({ shiftDate }) => shiftDate === today);
  const nextShift = isAdmin ? null : shifts.find(({ shiftDate }) => shiftDate > today);
  const staff = useMemo(() => {
    const people = new Map();
    for (const shift of shifts.filter(({ isCompleted }) => isCompleted)) {
      const person = people.get(shift.userId) ?? { id: shift.userId, name: shift.staffName, count: 0, minutes: 0, pay: 0 };
      person.count += 1;
      person.minutes += getMinutes(shift);
      person.pay += getPay(getMinutes(shift));
      people.set(shift.userId, person);
    }
    return [...people.values()].sort((a, b) => a.name.localeCompare(b.name, "vi"));
  }, [shifts]);

  async function run(shift, work) {
    setError({ id: null, message: "" });
    setSavingId(shift.id);
    try {
      await work();
      return true;
    } catch (requestError) {
      setError({ id: shift.id, message: requestError.message });
      return false;
    } finally {
      await reload();
      setSavingId(null);
    }
  }
  const setCompleted = (shift, completed, source) =>
    fetchApi(`/staff-shifts/${shift.id}/completion`, { method: "PATCH", body: JSON.stringify({ completed, source }) });
  const actions = {
    onConfirm: (shift, source) => run(shift, () => setCompleted(shift, true, source)),
    onClaim: (shift, hours) => run(shift, () => fetchApi(`/staff-shifts/${shift.id}/claim`, { method: "PUT", body: JSON.stringify(hours) })),
    onReopen: (shift) => run(shift, () => setCompleted(shift, false)),
    onSaveHours: (shift, hours) => run(shift, async () => {
      await fetchApi(`/staff-shifts/${shift.id}/attendance`, { method: "PATCH", body: JSON.stringify(hours) });
      if (!shift.isCompleted) await setCompleted(shift, true);
    }),
  };
  const row = (shift) => (
    <WorkedShift key={shift.id} shift={shift} today={today} isAdmin={isAdmin} isSaving={savingId === shift.id} error={error.id === shift.id ? error.message : ""} {...actions} />
  );

  return (
    <section
      className="payroll"
      id="bang-cong"
      data-section-label={isAdmin ? "Bảng công và lương" : "Chấm công của tôi"}
      aria-labelledby="staff-payroll-title"
    >
      <header className="payroll-head">
        <div>
          <h2 id="staff-payroll-title">{isAdmin ? "Bảng công và lương" : "Chấm công của tôi"}</h2>
          <p>{isAdmin ? "Xem giờ thật rồi xác nhận. Ca đã xác nhận mới được tính lương." : "Bấm vào khi bắt đầu, bấm ra khi về. Quên bấm thì tự nhập giờ làm. Quản trị viên xác nhận xong ca mới được tính lương."}</p>
        </div>
      </header>
      {loadError && <p className="form-message form-message-error" role="alert">{loadError}</p>}

      {isAdmin && unconfirmed.length > 0 && (
        <section className="payroll-waiting" aria-labelledby="ca-cho-xac-nhan">
          <h3 id="ca-cho-xac-nhan">Chờ bạn xác nhận <b>{unconfirmed.length}</b></h3>
          <ul>{unconfirmed.map(row)}</ul>
        </section>
      )}
      {!isAdmin && (
        <section className="payroll-today" aria-label="Ca hôm nay">
          {todayShifts.some(({ id }) => id === error.id) && <p className="form-message form-message-error" role="alert">{error.message}</p>}
          {todayShifts.map((shift) => (
            <TodayShift key={shift.id} shift={shift} isSaving={savingId === shift.id} onClock={(target, action) => run(target, () => fetchApi(`/staff-shifts/${target.id}/${action}`, { method: "POST" }))} />
          ))}
          {!loading && todayShifts.length === 0 && (
            <p className="payroll-none">Hôm nay bạn không có ca.{nextShift && ` Ca tới: ${formatDate(nextShift.shiftDate, { weekday: "long", day: "numeric", month: "numeric" })}, ${nextShift.startTime}.`}</p>
          )}
        </section>
      )}

      <div className="payroll-month">
        <label>Tháng<input type="month" value={month} max={today.slice(0, 7)} onChange={(event) => { if (event.target.value) setMonth(event.target.value); setLimit(PAGE_SIZE); }} /></label>
        <dl>
          <div><dt>Ngày công</dt><dd>{confirmed.length}</dd></div>
          <div><dt>Số giờ</dt><dd>{formatDuration(minutes)}</dd></div>
          {isAdmin && <div><dt>Lương tạm tính</dt><dd>{formatPrice(confirmed.reduce((sum, shift) => sum + getPay(getMinutes(shift)), 0))}</dd></div>}
        </dl>
      </div>
      {isAdmin && <StaffTotals staff={staff} />}

      <section className="payroll-past" aria-labelledby="ca-da-qua">
        <h3 id="ca-da-qua">Các ca đã qua</h3>
        {loading && <div className="skeleton-rows" aria-hidden="true"><i /><i /></div>}
        {!loading && past.length === 0 && (
          <div className="panel-empty"><Icon name="calendar" /><p><strong>Chưa có ca nào</strong>Ca đã làm trong tháng sẽ hiện ở đây kèm giờ vào, giờ ra.</p></div>
        )}
        <ul>{past.slice(0, limit).map(row)}</ul>
        {past.length > limit && <button className="button button-outline button-small" type="button" onClick={() => setLimit(limit + PAGE_SIZE)}>Xem thêm {Math.min(PAGE_SIZE, past.length - limit)} ca</button>}
      </section>
    </section>
  );
}
