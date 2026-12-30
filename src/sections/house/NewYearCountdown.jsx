import { useEffect, useState } from "react";
import { newYearClock, newYearStage } from "../../tour/season.js";
import StringLights from "./StringLights.jsx";

const PARTS = [["hours", "giờ"], ["minutes", "phút"], ["seconds", "giây"]];

/**
 * Dải đếm ngược tới 0 giờ ngày 1/1/2027 giờ Việt Nam, sang năm mới thì thành lời chúc rồi tự cất đi (mốc ở tour/season.js).
 * Số chỉ có sau khi trang chạy trên trình duyệt, để HTML dựng sẵn từ máy chủ không lệch với số trên máy khách.
 */
export default function NewYearCountdown() {
  const [now, setNow] = useState(null);
  const stage = newYearStage(now ?? Date.now());

  useEffect(() => {
    if (stage === "over") return undefined;
    let timer = 0;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      // Giờ Việt Nam lệch chẵn giờ so với UTC, nên giây mới luôn bắt đầu ở mốc 1000 ms.
      timer = window.setTimeout(tick, 1000 - (time % 1000) + 5);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [stage]);

  if (stage === "over") return null;
  const clock = now === null ? null : newYearClock(now);
  return (
    <aside className="new-year" aria-label="Năm mới 2027">
      <StringLights />
      <div className="new-year-row">
        <p>{stage === "counting" ? "Đếm ngược tới" : "Chúc mừng năm mới"} <strong>2027</strong></p>
        {stage === "counting" && (
          <div className="new-year-clock" role="timer" aria-label="Thời gian còn lại, giờ Việt Nam">
            {PARTS.map(([part, label]) => (
              <span className="plate" key={part}><b>{clock ? String(clock[part]).padStart(2, "0") : "--"}</b> <small>{label}</small></span>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
