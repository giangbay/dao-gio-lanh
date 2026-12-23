import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { io } from "socket.io-client";
import { fetchApi, useApiResource } from "../../api.js";
import "../../styles/shifts.css";
import DayCarousel from "../../components/DayCarousel.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useShiftNotifications } from "../../context/ShiftNotificationContext.jsx";
import ShiftChanges from "./ShiftChanges.jsx";
import ShiftSlot from "./ShiftSlot.jsx";
import StaffPayrollSection from "./StaffPayrollSection.jsx";

const SHIFT_OPTIONS = [
  { name: "Sáng", tone: "morning", icon: "sunrise", startTime: "07:00", endTime: "12:00" },
  { name: "Chiều", tone: "afternoon", icon: "sun", startTime: "12:00", endTime: "17:00" },
  { name: "Tối", tone: "evening", icon: "moon", startTime: "17:00", endTime: "22:00" },
];

const VIETNAM_OFFSET = "+07:00";

function formatCountdown(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function getApprovalStatus(shift, now) {
  if (!shift.isApproved) return "Chờ duyệt";
  if (shift.checkInAt) return "Đã check-in";

  const startTime = new Date(
    `${shift.shiftDate}T${shift.startTime}:00${VIETNAM_OFFSET}`,
  ).getTime();
  const endTime = new Date(
    `${shift.shiftDate}T${shift.endTime}:00${VIETNAM_OFFSET}`,
  ).getTime();
  const nowTime = now.getTime();

  if (nowTime >= endTime) return "Đã xác nhận · Ca đã kết thúc";
  if (nowTime < startTime) {
    return `Đang chờ · Check-in sau ${formatCountdown(startTime - nowTime)}`;
  }
  return "Đã xác nhận · Sẵn sàng check-in";
}

function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatWeekday(date) {
  return new Intl.DateTimeFormat("vi-VN", { weekday: "long" }).format(date);
}

function formatDayMonth(date) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "numeric",
    month: "numeric",
  }).format(date);
}

const showDate = (dateKey) => formatDayMonth(new Date(`${dateKey}T12:00:00`));

/** Bảy ngày từ thứ Hai của tuần này (week = 0) hoặc tuần sau (week = 1). */
function getScheduleDates(today, week) {
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7) + week * 7);
  monday.setHours(12, 0, 0, 0);

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    date.setHours(12, 0, 0, 0);
    return date;
  });
}

export default function StaffSchedulePage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <section className="staff-shifts" id="dang-ky-ca">
        <p className="resource-message">Đang xác minh tài khoản…</p>
      </section>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: "/shifts" }} />;
  }
  if (!["staff", "admin"].includes(user.role)) {
    return <Navigate to="/chat" replace />;
  }

  return <StaffScheduleContent user={user} />;
}

function StaffScheduleContent({ user }) {
  const notify = useShiftNotifications();
  const {
    data: shifts,
    setData: setShifts,
    loading,
    error,
  } = useApiResource("/staff-shifts");
  const [activeRegistrationSlot, setActiveRegistrationSlot] = useState("");
  const [registrationNote, setRegistrationNote] = useState("");
  const isAdmin = user.role === "admin";
  const [staff, setStaff] = useState([]);
  const [assigneeId, setAssigneeId] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [realtimeError, setRealtimeError] = useState("");
  const [submittingSlot, setSubmittingSlot] = useState("");
  const [cancellingShiftId, setCancellingShiftId] = useState("");
  const [approvingShiftId, setApprovingShiftId] = useState("");
  const [week, setWeek] = useState(0);
  const [liveNow, setLiveNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setLiveNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const socket = io();
    socket.on("connect", () => setRealtimeError(""));
    socket.on("connect_error", () => {
      setRealtimeError("Không thể kết nối cập nhật lịch trực tiếp.");
    });
    socket.on("staff-shift:created", (shift) => {
      setShifts((existing) => [
        shift,
        ...existing.filter((item) => item.id !== shift.id),
      ]);
    });
    socket.on("staff-shift:deleted", ({ id }) => {
      setShifts((existing) =>
        existing.filter((shift) => String(shift.id) !== String(id)),
      );
    });
    socket.on("staff-shift:approval-updated", ({ id, isApproved }) => {
      setShifts((existing) =>
        existing.map((shift) =>
          String(shift.id) === String(id) ? { ...shift, isApproved } : shift,
        ),
      );
    });
    socket.on("staff-shift:attendance-updated", (updatedShift) => {
      setShifts((existing) =>
        existing.map((shift) =>
          String(shift.id) === String(updatedShift.id)
            ? { ...shift, ...updatedShift }
            : shift,
        ),
      );
    });
    return () => socket.disconnect();
  }, [setShifts, user.role]);

  useEffect(() => {
    if (!isAdmin) return;
    fetchApi("/admin/users")
      .then((users) => setStaff(users.filter(({ role }) => ["staff", "admin"].includes(role)).sort((a, b) => a.name.localeCompare(b.name, "vi"))))
      .catch((requestError) => setSubmitError(requestError.message));
  }, [isAdmin]);

  async function registerShift(shiftDate, shiftOption, note = "") {
    setSubmitError("");
    const slotKey = `${shiftDate}:${shiftOption.startTime}`;
    setSubmittingSlot(slotKey);

    try {
      const shift = await fetchApi("/staff-shifts", {
        method: "POST",
        body: JSON.stringify({
          shiftDate,
          startTime: shiftOption.startTime,
          endTime: shiftOption.endTime,
          note: note.trim(),
          ...(isAdmin ? { userId: Number(assigneeId) } : {}),
        }),
      });
      setShifts((existing) => [
        shift,
        ...existing.filter((item) => item.id !== shift.id),
      ]);
      setActiveRegistrationSlot("");
      setRegistrationNote("");
      notify(
        isAdmin
          ? `Đã xếp ca ${shift.startTime}–${shift.endTime} ngày ${showDate(shift.shiftDate)} cho ${shift.staffName}.`
          : `Đã gửi đăng ký ca ${shift.startTime}–${shift.endTime} ngày ${showDate(shift.shiftDate)}.`,
      );
    } catch (requestError) {
      setSubmitError(requestError.message);
    } finally {
      setSubmittingSlot("");
    }
  }

  async function cancelShift(shift) {
    if (
      !window.confirm(
        `Bạn có chắc muốn huỷ ca ${shift.startTime}–${shift.endTime} ngày ${showDate(shift.shiftDate)}?`,
      )
    ) {
      return;
    }

    setSubmitError("");
    setCancellingShiftId(String(shift.id));
    try {
      await fetchApi(`/staff-shifts/${shift.id}`, { method: "DELETE" });
      setShifts((existing) =>
        existing.filter((item) => String(item.id) !== String(shift.id)),
      );
    } catch (requestError) {
      setSubmitError(requestError.message);
    } finally {
      setCancellingShiftId("");
    }
  }

  async function approveShift(shift) {
    if (shift.checkInAt || shift.checkOutAt) {
      setSubmitError("Không thể xác nhận ca sau khi đã có dữ liệu chấm công.");
      return;
    }

    setSubmitError("");
    setApprovingShiftId(String(shift.id));
    setShifts((existing) =>
      existing.map((item) =>
        String(item.id) === String(shift.id)
          ? { ...item, isApproved: true }
          : item,
      ),
    );
    try {
      const approval = await fetchApi(`/staff-shifts/${shift.id}/approval`, {
        method: "PATCH",
        body: JSON.stringify({ approved: true }),
      });
      setShifts((existing) =>
        existing.map((item) =>
          String(item.id) === String(approval.id)
            ? { ...item, isApproved: approval.isApproved }
            : item,
        ),
      );
      notify(
        `Đã xác nhận ca ${shift.startTime}–${shift.endTime} ngày ${showDate(shift.shiftDate)} của ${shift.staffName}.`,
      );
    } catch (requestError) {
      setShifts((existing) =>
        existing.map((item) =>
          String(item.id) === String(shift.id)
            ? { ...item, isApproved: false }
            : item,
        ),
      );
      setSubmitError(requestError.message);
    } finally {
      setApprovingShiftId("");
    }
  }

  const visibleShifts = [...shifts].sort(
    (first, second) =>
      first.shiftDate.localeCompare(second.shiftDate) ||
      first.startTime.localeCompare(second.startTime),
  );
  const today = new Date();
  const todayKey = formatDateKey(today);
  const weeks = [0, 1].map((index) => {
    const dates = getScheduleDates(today, index);
    const [from, to] = [formatDateKey(dates[0]), formatDateKey(dates[6])];
    const weekShifts = visibleShifts.filter(({ shiftDate }) => shiftDate >= from && shiftDate <= to);
    return { dates, shifts: weekShifts, pending: weekShifts.filter(({ isApproved }) => !isApproved).length };
  });
  const { dates: scheduleDates, shifts: registrationWindowShifts, pending: pendingApprovals } = weeks[week];
  const todayTime = `${String(today.getHours()).padStart(2, "0")}:${String(
    today.getMinutes(),
  ).padStart(2, "0")}`;

  const scheduleDays = scheduleDates.map((date) => {
    const key = formatDateKey(date);
    const dayShifts = visibleShifts.filter((shift) => shift.shiftDate === key);
    const weekday = formatWeekday(date);
    const dayMonth = formatDayMonth(date);
    const waiting = dayShifts.filter((shift) => !shift.isApproved).length;
    return {
      key,
      weekday,
      dayMonth,
      shifts: dayShifts,
      short: date.getDay() === 0 ? "CN" : `T${date.getDay() + 1}`,
      number: date.getDate(),
      isToday: key === todayKey,
      isPast: key < todayKey,
      mark: waiting > 0 ? "pending" : dayShifts.length > 0 ? "busy" : "",
      label: `${weekday} ${dayMonth}, ${dayShifts.length} lượt đăng ký${waiting ? `, ${waiting} ca chờ duyệt` : ""}`,
    };
  });

  function renderSlot(day, option) {
    const slotKey = `${day.key}:${option.startTime}`;
    const isStarted = day.isPast || (day.isToday && todayTime >= option.startTime);
    const slotShifts = day.shifts.filter(
      (shift) => shift.startTime === option.startTime && shift.endTime === option.endTime,
    );
    return (
      <ShiftSlot
        key={option.startTime}
        option={option}
        isAdmin={isAdmin}
        isMine={slotShifts.some((shift) => String(shift.userId) === String(user.id))}
        isPast={day.isPast || (day.isToday && todayTime >= option.endTime)}
        isLoading={loading}
        people={slotShifts.map((shift) => {
          const isUntouched = !shift.isCompleted && !shift.checkInAt && !shift.checkOutAt;
          return {
            shift,
            status: getApprovalStatus(shift, liveNow),
            canApprove: user.role === "admin" && !shift.isApproved && !shift.checkInAt && !shift.checkOutAt,
            canCancel:
              isUntouched &&
              (user.role === "admin" || (!isStarted && String(shift.userId) === String(user.id))),
            isApproving: approvingShiftId === String(shift.id),
            isCancelling: cancellingShiftId === String(shift.id),
            onApprove: () => approveShift(shift),
            onCancel: () => cancelShift(shift),
          };
        })}
        onOpen={() => {
          setSubmitError("");
          setRegistrationNote("");
          setAssigneeId("");
          setActiveRegistrationSlot(slotKey);
        }}
        form={
          activeRegistrationSlot === slotKey
            ? {
                note: registrationNote,
                staff,
                staffId: assigneeId,
                onStaff: setAssigneeId,
                onNote: setRegistrationNote,
                isSaving: submittingSlot === slotKey,
                onSubmit: () => registerShift(day.key, option, registrationNote),
                onClose: () => setActiveRegistrationSlot(""),
              }
            : null
        }
      />
    );
  }

  return (
    <section
      className="staff-shifts"
      id="dang-ky-ca"
      data-section-label={
        user.role === "admin" ? "Quản lý lịch ca" : "Đăng ký ca"
      }
    >
      <div className="shift-container">
        <header className="shift-heading">
          <div className="shift-heading-copy">
            <span className="eyebrow">Lịch làm việc tại quán</span>
            <h1>
              {user.role === "admin" ? "Quản lý lịch ca" : "Đăng ký ca làm"}
            </h1>
            <p>
              {user.role === "admin"
                ? "Xếp ca, duyệt đăng ký và theo dõi lịch làm việc hai tuần."
                : "Chọn ca trống tuần này hoặc tuần sau, mỗi ca tối đa 2 người."}
            </p>
          </div>
          <Link
            className="button button-outline button-small"
            to="/shifts#bang-cong"
          >
            {user.role === "admin" ? "Theo dõi bảng công" : "Xem bảng công"}
          </Link>
        </header>

        <div className="shift-workspace">
          <section
            className="shift-board"
            id="lich-ca-trong-tuan"
            data-section-label={
              user.role === "admin" ? "Duyệt lịch ca" : "Chọn ca đăng ký"
            }
            aria-labelledby="shift-board-title"
          >
            <div className="shift-board-heading">
              <h2 id="shift-board-title">Lịch ca</h2>
              <div className="segmented" role="group" aria-label="Chọn tuần">
                {["Tuần này", "Tuần sau"].map((label, index) => (
                  <button key={label} type="button" aria-pressed={week === index} onClick={() => setWeek(index)}>
                    {label}
                    {user.role === "admin" && index !== week && weeks[index].pending > 0 && (
                      <b aria-label={`${weeks[index].pending} ca chờ duyệt`}>{weeks[index].pending}</b>
                    )}
                  </button>
                ))}
              </div>
            </div>
            <div className="shift-week-summary" aria-label="Tóm tắt lịch tuần">
              <span>
                Từ {formatDayMonth(scheduleDates[0])} đến {formatDayMonth(scheduleDates[6])}
              </span>
              <span>
                <strong>{registrationWindowShifts.length}</strong> lượt đăng ký
              </span>
              {user.role === "admin" && pendingApprovals > 0 && (
                <span className="shift-pending-summary">
                  <strong>{pendingApprovals}</strong> ca chờ duyệt
                </span>
              )}
            </div>

            {submitError && (
              <p className="form-message form-message-error" role="alert">
                {submitError}
              </p>
            )}
            {loading && <p className="resource-message">Đang tải lịch…</p>}
            {error && (
              <p className="form-message form-message-error" role="alert">
                {error}
              </p>
            )}
            {realtimeError && (
              <p className="form-message form-message-error" role="alert">
                {realtimeError}
              </p>
            )}

            {!error && (
              <DayCarousel
                key={week}
                days={scheduleDays}
                start={Math.max(0, scheduleDays.findIndex((day) => day.isToday))}
                label="Lịch làm việc từ thứ Hai đến Chủ nhật, vuốt ngang để xem từng ngày"
              >
                {scheduleDays.map((day) => (
                  <article
                    className={`shift-day${day.isToday ? " is-today" : ""}${day.isPast ? " is-past" : ""}`}
                    key={day.key}
                  >
                    <div className="shift-day-card">
                      <h3>
                        {day.isToday ? "Hôm nay" : day.weekday}
                        <span>{day.dayMonth}</span>
                      </h3>
                      {SHIFT_OPTIONS.map((option) => renderSlot(day, option))}
                    </div>
                  </article>
                ))}
              </DayCarousel>
            )}
            <ShiftChanges />
          </section>

          <div className="shift-workspace-side">
            <StaffPayrollSection isAdmin={user.role === "admin"} />
          </div>
        </div>
      </div>
    </section>
  );
}
