import { useEffect, useState } from "react";
import { CLOSES, OPENS } from "../../data/cafe.js";

const hoursOf = (clock) => { const [hour, minute] = clock.split(":").map(Number); return hour + minute / 60; };
const spot = (hour, radius) => { const turn = (hour / 24) * 2 * Math.PI; return [100 + radius * Math.sin(turn), 100 - radius * Math.cos(turn)].map((value) => value.toFixed(2)).join(" "); };
const [FROM, TO] = [hoursOf(OPENS), hoursOf(CLOSES)];
const hanoiHour = () => { const now = new Date(Date.now() + 7 * 3_600_000); return now.getUTCHours() + now.getUTCMinutes() / 60; };

/** Đồng hồ 24 giờ: vành vàng là lúc quán mở, kim chỉ giờ thật ở Hà Nội. Kim chỉ hiện sau khi trang chạy, vì máy chủ và máy khách lệch nhau vài giây. */
export default function HoursDial() {
  const [hour, setHour] = useState(null);
  useEffect(() => {
    setHour(hanoiHour());
    const timer = window.setInterval(() => setHour(hanoiHour()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <svg className="hours-dial" viewBox="0 0 200 200" width="150" height="150" aria-hidden="true" focusable="false">
      <circle className="dial-face" cx="100" cy="100" r="94" />
      <circle className="dial-ring" cx="100" cy="100" r="76" />
      <path className="dial-open" d={`M${spot(FROM, 76)}A76 76 0 ${TO - FROM > 12 ? 1 : 0} 1 ${spot(TO, 76)}`} />
      {[0, 6, 12, 18].map((mark) => <text key={mark} x={spot(mark, 50).split(" ")[0]} y={Number(spot(mark, 50).split(" ")[1]) + 6}>{mark}</text>)}
      {hour !== null && <g className="dial-hand" style={{ transform: `rotate(${(hour / 24) * 360}deg)` }}><path d="M100 104V38" /><circle cx="100" cy="24" r="8" /></g>}
      <circle className="dial-pin" cx="100" cy="100" r="6" />
    </svg>
  );
}
