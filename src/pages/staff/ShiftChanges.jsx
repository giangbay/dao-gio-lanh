import { useEffect, useState } from "react";
import { fetchApi } from "../../api.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { formatDate, formatDateTime } from "../../utils/format.js";
import { connectLive } from "../../utils/liveSocket.js";

const SEEN = "cafe448:thay-doi-ca-da-xem";
const VERBS = { registered: "đăng ký", cancelled: "huỷ", assigned: "xếp cho bạn", approved: "duyệt" };

function describe({ action, actorName, staffName, shiftDate, startTime, endTime }, isAdmin) {
  const shift = `ca ${startTime}–${endTime}, ${formatDate(shiftDate, { weekday: "long", day: "numeric", month: "numeric" })}`;
  if (action === "assigned") return isAdmin ? `${actorName} xếp ${shift} cho ${staffName}` : `${actorName} xếp cho bạn ${shift}`;
  return `${actorName} ${VERBS[action]} ${shift}${!isAdmin ? " của bạn" : actorName !== staffName ? ` của ${staffName}` : ""}`;
}

/** Việc người khác vừa đổi trong lịch ca, để ai không mở trang lúc đó vẫn biết. */
export default function ShiftChanges() {
  const { user } = useAuth();
  const [changes, setChanges] = useState([]);
  const [seenId] = useState(() => Number(window.localStorage.getItem(SEEN)) || 0);
  const isNew = (change) => Number(change.id) > seenId;
  const newCount = changes.filter(isNew).length;

  useEffect(() => {
    const load = () => fetchApi("/staff-shifts/changes").then((list) => {
      setChanges(list);
      if (list[0]) window.localStorage.setItem(SEEN, String(list[0].id));
    }).catch(() => {});
    load();
    return connectLive((socket) => socket.on("staff-shift:history-updated", load));
  }, []);

  if (changes.length === 0) return null;
  return (
    <details className="shift-changes" open={newCount > 0}>
      <summary>Thay đổi gần đây {newCount > 0 && <b>{newCount} mới</b>}</summary>
      <ul>
        {changes.map((change) => (
          <li key={change.id} className={`is-${change.action}${isNew(change) ? " is-new" : ""}`}>
            <span>{describe(change, user.role === "admin")}</span>
            <time dateTime={change.createdAt}>{formatDateTime(change.createdAt)}</time>
          </li>
        ))}
      </ul>
    </details>
  );
}
