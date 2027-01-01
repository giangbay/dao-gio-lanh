import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchApi } from "../../api.js";
import Icon from "../../components/common/Icon.jsx";
import { attendanceDays, attendanceOf, countdown, progressOf, vietnamDay } from "../../utils/attendance.js";
import { formatDate } from "../../utils/format.js";
import { formatDuration, minutesIn, toClock } from "../../utils/payroll.js";
import { toneOf } from "./WeekBoard.jsx";

const SHIFT_NAMES = { "07:00": "Ca sáng", "12:00": "Ca chiều", "17:00": "Ca tối" };
const dayName = ({ date, index }) => (index === 0 ? "Hôm nay" : index === 1 ? "Ngày mai" : formatDate(date, { weekday: "long", day: "numeric", month: "numeric" }));

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Một dòng nói rõ giờ giấc của ca này, cho người đang đọc. */
function detailOf(shift, state, now, isAdmin) {
  if (shift.checkInAt && shift.checkOutAt) return `${toClock(shift.checkInAt)} đến ${toClock(shift.checkOutAt)}, ${formatDuration(minutesIn(shift.checkInAt, shift.checkOutAt))}`;
  if (state.action === "check-out") return `Vào lúc ${toClock(shift.checkInAt)}, đã làm ${formatDuration(Math.floor((now - new Date(shift.checkInAt)) / 60_000))}`;
  if (state.action === "check-in") return isAdmin ? "Chưa check-in" : "Bấm Check-in để bắt đầu tính giờ";
  if (state.text === "Chưa chấm công") return isAdmin ? "Nhập giờ giúp ở bảng công" : "Nhập giờ làm ở bảng công bên dưới";
  if (state.text === "Chờ duyệt lịch") return isAdmin ? "Duyệt ở lịch ca bên dưới" : "Duyệt xong mới check-in được";
  if (state.wait) return isAdmin ? `Còn ${formatDuration(Math.ceil(state.wait / 60_000))}` : "";
  return shift.checkInAt || shift.isCompleted || shift.claimedInAt ? "" : `Check-in mở lúc ${shift.startTime}`;
}

function ClockCard({ shift, now, isAdmin, isMine, isSaving, error, onClock }) {
  const state = attendanceOf(shift, now);
  const detail = detailOf(shift, state, now, isAdmin);
  return (
    <li className="clock-card" data-tone={state.tone || undefined}>
      {isAdmin && <i className="clock-face" aria-hidden="true" style={{ "--tone": toneOf(shift.staffName) }}>{shift.staffName.trim().slice(0, 1).toUpperCase()}</i>}
      <div className="clock-who">
        <span>{isAdmin ? `${shift.startTime}–${shift.endTime}` : SHIFT_NAMES[shift.startTime] ?? "Ca làm"}</span>
        <strong>{isAdmin ? shift.staffName : `${shift.startTime}–${shift.endTime}`}</strong>
      </div>
      <em className="clock-state">{state.text}</em>
      {detail && <p>{detail}</p>}
      {state.action === "check-out" && <span className="clock-bar" aria-hidden="true"><i style={{ width: `${progressOf(shift, now)}%` }} /></span>}
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      {isMine && (state.action || state.wait) && (
        <button className="button" type="button" disabled={isSaving || !state.action} onClick={() => onClock(shift, state.action)}>
          {isSaving ? "Đang lưu…" : state.action === "check-out" ? "Check-out" : state.action === "check-in" ? "Check-in" : `Check-in sau ${countdown(state.wait)}`}
        </button>
      )}
    </li>
  );
}

function summary(today, now) {
  const states = today.map((shift) => attendanceOf(shift, now));
  const working = states.filter(({ action }) => action === "check-out").length;
  const missing = states.filter(({ action }) => action === "check-in").length;
  if (today.length === 0) return "Hôm nay chưa xếp ai vào ca.";
  return [working ? `${working} người đang làm` : "Chưa có ai đang làm", missing > 0 && `${missing} người tới giờ mà chưa check-in`].filter(Boolean).join(", ") + ".";
}

/** Chấm công theo ca, hôm nay và hai ngày tới. Nhân viên bấm Check-in, Check-out ca của mình; quản trị viên nhìn là biết ai đang ở quán. */
export default function Attendance({ shifts, user, loading, onChange }) {
  const now = useNow();
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState({ id: null, message: "" });
  const isAdmin = user.role === "admin";
  const days = attendanceDays(shifts, { now, userId: isAdmin ? null : user.id });
  const shown = days.filter((day) => day.shifts.length > 0);
  const next = isAdmin ? null : shifts.filter(({ userId, shiftDate }) => String(userId) === String(user.id) && shiftDate > vietnamDay(now)).sort((a, b) => a.shiftDate.localeCompare(b.shiftDate))[0];

  async function clock(shift, action) {
    setError({ id: null, message: "" });
    setSavingId(shift.id);
    try {
      onChange(await fetchApi(`/staff-shifts/${shift.id}/${action}`, { method: "POST" }));
    } catch (requestError) {
      setError({ id: shift.id, message: requestError.message });
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section className="attendance" id="cham-cong" data-section-label="Chấm công" aria-labelledby="attendance-title">
      <header>
        <h2 id="attendance-title">Chấm công</h2>
        <p>{isAdmin ? !loading && summary(days[0].shifts, now) : "Check-in khi bắt đầu, Check-out khi về. Quên thì nhập giờ ở bảng công."}</p>
      </header>
      {loading && <div className="skeleton-rows" aria-hidden="true"><i /><i /></div>}
      {!loading && shown.length === 0 && (
        <div className="panel-empty"><Icon name="clock" /><p><strong>{isAdmin ? "Hôm nay và hai ngày tới chưa có ca" : "Hôm nay và hai ngày tới bạn chưa có ca"}</strong>{next ? `Ca tới: ${formatDate(next.shiftDate, { weekday: "long", day: "numeric", month: "numeric" })}, ${next.startTime}.` : isAdmin ? "Xếp người ở lịch ca bên dưới." : "Đăng ký ca ở lịch bên dưới."}</p></div>
      )}
      <div className="attendance-days">
        {shown.map((day) => (
          <div key={day.date} className="attendance-day" data-today={day.index === 0 || undefined}>
            <h3>{dayName(day)}</h3>
            <ul>
              {day.shifts.map((shift) => (
                <ClockCard key={shift.id} shift={shift} now={now} isAdmin={isAdmin} isMine={String(shift.userId) === String(user.id)} isSaving={savingId === shift.id} error={error.id === shift.id ? error.message : ""} onClock={clock} />
              ))}
            </ul>
          </div>
        ))}
      </div>
      {isAdmin && days[0].shifts.some((shift) => shift.checkOutAt && !shift.isCompleted) && <Link className="button button-small button-outline" to="/shifts#bang-cong"><Icon name="check" />Xác nhận công ở bảng công</Link>}
    </section>
  );
}
