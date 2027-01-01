import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { io } from "socket.io-client";
import { fetchApi, useApiResource } from "../../api.js";
import "../../styles/shifts.css";
import Icon from "../../components/common/Icon.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { SCHEDULE_WEEKS, THIS_WEEK } from "../../data/shifts.js";
import { vietnamNow } from "../../utils/payroll.js";
import { useShiftNotifications } from "../../context/ShiftNotificationContext.jsx";
import Attendance from "./Attendance.jsx";
import ShiftChanges from "./ShiftChanges.jsx";
import ShiftSheet from "./ShiftSheet.jsx";
import StaffPayrollSection from "./StaffPayrollSection.jsx";
import WeekBoard, { TodayLine } from "./WeekBoard.jsx";

const SHIFT_OPTIONS = [
  { name: "Sáng", tone: "morning", icon: "sunrise", startTime: "07:00", endTime: "12:00" },
  { name: "Chiều", tone: "afternoon", icon: "sun", startTime: "12:00", endTime: "17:00" },
  { name: "Tối", tone: "evening", icon: "moon", startTime: "17:00", endTime: "22:00" },
];

const MAX_PEOPLE = 2;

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

/** Bảy ngày từ thứ Hai của tuần đứng thứ index trong SCHEDULE_WEEKS. */
function getScheduleDates(today, index) {
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7) + (index - THIS_WEEK) * 7);
  monday.setHours(12, 0, 0, 0);

  return Array.from({ length: 7 }, (_, day) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + day);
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
  const [openSlot, setOpenSlot] = useState(""); // "2026-12-24:07:00", ca đang xem trong ngăn bên phải
  const [registrationNote, setRegistrationNote] = useState("");
  const isAdmin = user.role === "admin";
  const [staff, setStaff] = useState([]);
  const [assigneeId, setAssigneeId] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [realtimeError, setRealtimeError] = useState("");
  const [submittingSlot, setSubmittingSlot] = useState("");
  const [cancellingShiftId, setCancellingShiftId] = useState("");
  const [approvingShiftId, setApprovingShiftId] = useState("");
  const [week, setWeek] = useState(THIS_WEEK);

  useEffect(() => {
    const socket = io();
    let wasConnected = false;
    socket.on("connect", () => {
      setRealtimeError("");
      // Điện thoại tắt màn hình là mất kết nối: mở lại thì tải lịch mới, kẻo ca vừa được duyệt vẫn hiện "Chờ duyệt".
      if (wasConnected) fetchApi("/staff-shifts").then(setShifts).catch(() => {});
      wasConnected = true;
    });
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
      setAssigneeId("");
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
  const today = vietnamNow();
  const todayKey = formatDateKey(today);
  const weeks = SCHEDULE_WEEKS.map((label, index) => {
    const dates = getScheduleDates(today, index);
    const [from, to] = [formatDateKey(dates[0]), formatDateKey(dates[6])];
    const weekShifts = visibleShifts.filter(({ shiftDate }) => shiftDate >= from && shiftDate <= to);
    return { label, range: `${showDate(from)}–${showDate(to)}`, dates, shifts: weekShifts, pending: weekShifts.filter(({ isApproved }) => !isApproved).length };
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

  const isOver = (day, time) => day.isPast || (day.isToday && todayTime >= time);
  /** Mọi thứ về một ca trong một ngày: ai làm, còn chỗ không, người đang xem được làm gì. */
  const slotOf = (day, option) => {
    const people = day.shifts.filter((shift) => shift.startTime === option.startTime && shift.endTime === option.endTime);
    const isMine = people.some((shift) => String(shift.userId) === String(user.id));
    const isEnded = isOver(day, option.endTime);
    return {
      key: `${day.key}:${option.startTime}`,
      day,
      option,
      people,
      isMine,
      isEnded,
      isLive: day.isToday && todayTime >= option.startTime && !isEnded,
      // Quản trị viên xếp được cả ca đã qua từ tuần trước, để ghi công cho người quên đăng ký. Nhân viên thì chỉ xem lại.
      canJoin: people.length < MAX_PEOPLE && (isAdmin || (!isMine && !isEnded)),
    };
  };
  const slots = scheduleDays.flatMap((day) => SHIFT_OPTIONS.map((option) => slotOf(day, option)));
  const opened = slots.find(({ key }) => key === openSlot);
  const openSeats = slots.filter(({ isEnded }) => !isEnded).reduce((sum, { people }) => sum + MAX_PEOPLE - people.length, 0);
  const canCancel = (shift, slot) =>
    !shift.isCompleted && !shift.checkInAt && !shift.checkOutAt &&
    (isAdmin || (!isOver(slot.day, slot.option.startTime) && String(shift.userId) === String(user.id)));

  function open(slot) {
    setSubmitError("");
    setRegistrationNote("");
    setAssigneeId("");
    setOpenSlot(slot.key);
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
        <header className="page-head">
          <div>
            <h1>{isAdmin ? "Lịch ca và bảng công" : "Ca làm của tôi"}</h1>
            <p>{isAdmin ? "Bấm vào một ô để xếp người, duyệt hay huỷ ca." : "Bấm vào ô còn trống để đăng ký. Mỗi ca tối đa 2 người."}</p>
          </div>
          <div className="page-head-actions">
            <div className="segmented week-tabs" role="group" aria-label="Chọn tuần">
              {weeks.map(({ label, range, pending }, index) => (
                <button key={label} type="button" aria-pressed={week === index} onClick={() => setWeek(index)}>
                  {label}<small>{range}</small>
                  {isAdmin && index !== week && pending > 0 && <b aria-label={`${pending} ca chờ duyệt`}>{pending}</b>}
                </button>
              ))}
            </div>
            <Link className="button button-outline" to="/shifts#bang-cong"><Icon name="payroll" />Bảng công</Link>
          </div>
        </header>

        {!error && <Attendance shifts={shifts} user={user} loading={loading} onChange={(updated) => setShifts((existing) => existing.map((shift) => (String(shift.id) === String(updated.id) ? { ...shift, ...updated } : shift)))} />}

        <div className="shift-workspace">
          <section className="shift-board" id="lich-ca-trong-tuan" data-section-label="Lịch ca" aria-labelledby="shift-board-title">
            <header className="week-head">
              <h2 id="shift-board-title">{showDate(scheduleDays[0].key)} đến {showDate(scheduleDays[6].key)}</h2>
              <ul>
                <li><b>{registrationWindowShifts.length}</b> lượt làm</li>
                <li><b>{openSeats}</b> chỗ còn trống</li>
                {isAdmin && pendingApprovals > 0 && <li className="is-pending"><b>{pendingApprovals}</b> chờ duyệt</li>}
              </ul>
            </header>
            {week === THIS_WEEK && !loading && <TodayLine slots={slots.filter(({ day }) => day.isToday)} onOpen={open} />}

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

            {!error && <WeekBoard key={week} days={scheduleDays} options={SHIFT_OPTIONS} slotOf={slotOf} isAdmin={isAdmin} isLoading={loading} onOpen={open} />}
            <ShiftChanges />
          </section>

          <div className="shift-workspace-side">
            <StaffPayrollSection isAdmin={user.role === "admin"} />
          </div>
        </div>
      </div>
      {opened && (
        <ShiftSheet
          slot={opened}
          isAdmin={isAdmin}
          staff={staff}
          error={submitError}
          busy={{ cancelling: cancellingShiftId, approving: approvingShiftId, isJoining: submittingSlot === opened.key }}
          canCancel={(shift) => canCancel(shift, opened)}
          onApprove={approveShift}
          onCancel={cancelShift}
          form={{ note: registrationNote, onNote: setRegistrationNote, staffId: assigneeId, onStaff: setAssigneeId }}
          onJoin={() => registerShift(opened.day.key, opened.option, registrationNote)}
          onClose={() => setOpenSlot("")}
        />
      )}
    </section>
  );
}
