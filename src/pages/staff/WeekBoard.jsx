import { useEffect, useState } from "react";
import Icon from "../../components/common/Icon.jsx";
import { toClock, vietnamNow } from "../../utils/payroll.js";

const SEATS = 2;
const TONES = ["#dbe8ff", "#ffe3d3", "#dcf3dd", "#f7dcef", "#fdeec4", "#d9f1f4"];
/** Mỗi người một màu cố định, nhìn màu là nhận ra ai dù chưa đọc tên. */
export const toneOf = (name) => TONES[[...name].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) % 9973, 7) % TONES.length];

/** Người này trong ca này đang ở bước nào: nhãn ngắn và mức để tô chấm. */
export function stateOf(shift, slot) {
  if (!shift.isApproved) return { tone: "wait", text: "Chờ duyệt" };
  if (shift.isCompleted) return { tone: "done", text: "Đã tính công" };
  if (shift.claimedInAt) return { tone: "wait", text: "Đã khai giờ, chờ xác nhận" };
  if (shift.checkOutAt) return { tone: "wait", text: `Làm ${toClock(shift.checkInAt)} đến ${toClock(shift.checkOutAt)}, chờ xác nhận` };
  if (shift.checkInAt) return slot.day.isPast ? { tone: "miss", text: "Quên bấm ra" } : { tone: "live", text: `Đang làm từ ${toClock(shift.checkInAt)}` };
  if (slot.isEnded) return { tone: "miss", text: "Chưa có giờ làm" };
  return slot.isLive ? { tone: "miss", text: "Chưa bấm vào làm" } : { tone: "ready", text: "Đã duyệt" };
}

function Person({ shift, slot }) {
  const state = stateOf(shift, slot);
  return (
    <span className="seat" data-tone={state.tone} style={{ "--tone": toneOf(shift.staffName) }}>
      <i aria-hidden="true">{shift.staffName.trim().slice(0, 1).toUpperCase()}</i>
      <span>{shift.staffName}<small>{state.text}</small></span>
    </span>
  );
}

function Cell({ slot, isAdmin, isLoading, onOpen }) {
  const { people, option, day, isMine, isLive, isEnded, canJoin } = slot;
  const free = SEATS - people.length;
  const label = `${day.isToday ? "Hôm nay" : day.weekday} ${day.dayMonth}, ca ${option.name.toLowerCase()} ${option.startTime} đến ${option.endTime}, ${people.length ? people.map(({ staffName }) => staffName).join(" và ") : "chưa có ai"}`;
  return (
    <button
      type="button"
      className="cell"
      data-live={isLive || undefined}
      data-ended={isEnded || undefined}
      data-mine={(isMine && !isAdmin) || undefined}
      aria-label={label}
      disabled={isLoading || (!isAdmin && !isMine && !canJoin && people.length === 0)}
      onClick={() => onOpen(slot)}
    >
      {people.map((shift) => <Person key={shift.id} shift={shift} slot={slot} />)}
      {free > 0 && (canJoin
        ? <span className="seat is-free"><i aria-hidden="true"><Icon name="plus" /></i><span>{isAdmin ? "Xếp người" : "Đăng ký"}{free === 2 && people.length === 0 && <small>còn 2 chỗ</small>}</span></span>
        : people.length === 0 && <span className="cell-none">Không có ai</span>)}
    </button>
  );
}

/** Cả tuần trong một bảng: hàng là ca, cột là ngày. Điện thoại thì chọn ngày ở trên, ba ca của ngày đó ở dưới. */
export default function WeekBoard({ days, options, slotOf, isAdmin, isLoading, onOpen }) {
  const [active, setActive] = useState(Math.max(0, days.findIndex((day) => day.isToday)));
  return (
    <div className="week" role="group" aria-label="Lịch làm việc từ thứ Hai đến Chủ nhật">
      <div className="week-days">
        <span aria-hidden="true" />
        {days.map((day, index) => (
          <button key={day.key} type="button" aria-pressed={index === active} data-today={day.isToday || undefined} data-past={day.isPast || undefined} aria-label={day.label} onClick={() => setActive(index)}>
            <small>{day.short}</small><b>{day.number}</b>{day.mark && <i className={`is-${day.mark}`} aria-hidden="true" />}
          </button>
        ))}
      </div>
      {options.map((option) => (
        <div className={`week-row is-${option.tone}`} key={option.startTime}>
          <h3><Icon name={option.icon} /><span>{option.name}<small>{option.startTime}–{option.endTime}</small></span></h3>
          {days.map((day, index) => (
            <div key={day.key} data-active={index === active || undefined} data-today={day.isToday || undefined}>
              <Cell slot={slotOf(day, option)} isAdmin={isAdmin} isLoading={isLoading} onOpen={onOpen} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

const OPENS = 7;
const HOURS = 15;
const placeOf = (hours) => Math.max(0, Math.min(100, ((hours - OPENS) / HOURS) * 100));

/** Dải giờ của hôm nay, từ 7:00 đến 22:00, với vạch chỉ lúc này: liếc qua biết ai đang ở quán. */
export function TodayLine({ slots, onOpen }) {
  const [now, setNow] = useState(vietnamNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(vietnamNow()), 30_000);
    return () => clearInterval(timer);
  }, []);
  if (slots.length === 0) return null;
  const at = now.getHours() + now.getMinutes() / 60;
  const isOpen = at >= OPENS && at <= OPENS + HOURS;
  return (
    <div className="today-line" role="group" aria-label="Hôm nay ở quán">
      <strong>Hôm nay</strong>
      <div>
        {slots.map((slot) => (
          <button key={slot.key} type="button" className={`is-${slot.option.tone}`} data-live={slot.isLive || undefined} data-empty={slot.people.length === 0 || undefined} onClick={() => onOpen(slot)}>
            {slot.people.length > 0 ? slot.people.map((shift) => <span key={shift.id} style={{ "--tone": toneOf(shift.staffName) }}>{shift.staffName}</span>) : "Trống"}
            <small>{slot.option.startTime}</small>
          </button>
        ))}
        {isOpen && <i className="now" style={{ left: `${placeOf(at)}%` }}><span>{`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`}</span></i>}
      </div>
    </div>
  );
}
