// Biểu đồ số bài cộng dồn: đường mục tiêu, đường đã đăng và đường viết sẵn. Bên dưới là bốn thước đo và bảng theo tuần.
import { useState } from "react";
import { niceScale, useWidth } from "../dashboard/charts.jsx";
import { dayLabel, shortDay } from "./planDays.js";

const HEIGHT = 232;
const LEFT = 30;
const RIGHT = 34;
const TOP = 22;
const FLOOR = HEIGHT - 28;
const whole = (value) => Math.round(value * 10) / 10;

function Lines({ progress, today }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState(null);
  const { days, total, points, weeks } = progress;
  const ticks = niceScale(total);
  const top = ticks.at(-1) || 1;
  const x = (day) => LEFT + (day / days) * Math.max(0, width - LEFT - RIGHT);
  const y = (value) => FLOOR - (value / top) * (FLOOR - TOP);
  const pathOf = (field) => {
    const own = points.filter((point) => point[field] !== null);
    return own.map((point, index) => `${index ? "L" : "M"}${x(point.day).toFixed(1)},${y(point[field]).toFixed(1)}`).join(" ");
  };
  const lastOf = (field) => points.findLast((point) => point[field] !== null);
  const published = lastOf("published");
  const written = lastOf("written");
  const now = points.find(({ date }) => date === today);
  const item = active === null ? null : points[active];
  const label = `Số bài cộng dồn. Mục tiêu ${total} bài, đã đăng ${progress.published} bài${written ? `, viết sẵn tới ${shortDay(written.date)} là ${written.written} bài` : ""}. Dùng phím mũi tên để xem từng ngày.`;

  return (
    <div className="progress-lines" ref={ref}>
      <ul className="progress-key" aria-hidden="true">
        <li className="is-published">Đã đăng</li>
        <li className="is-written">Viết sẵn, chờ ngày</li>
        <li className="is-target">Mục tiêu</li>
      </ul>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          tabIndex={0}
          aria-label={label}
          onKeyDown={(event) => {
            const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
            if (!step) return;
            event.preventDefault();
            setActive((current) => Math.min(days, Math.max(1, (current ?? (now?.day ?? 1) - step) + step)));
          }}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
          onPointerMove={(event) => {
            const at = event.clientX - event.currentTarget.getBoundingClientRect().left;
            setActive(Math.min(days, Math.max(1, Math.round(((at - LEFT) / (width - LEFT - RIGHT)) * days))));
          }}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line className={tick === 0 ? "axis" : "grid"} x1={LEFT} x2={width - RIGHT} y1={y(tick)} y2={y(tick)} />
              <text x={LEFT - 8} y={y(tick) + 4} textAnchor="end">{tick}</text>
            </g>
          ))}
          {weeks.map((week, index) => (
            <text key={week.from} x={x(index * 7 + 3.5)} y={HEIGHT - 8} textAnchor="middle">{width < 380 ? shortDay(week.from) : `Tuần ${index + 1}`}</text>
          ))}
          {now && <><line className="today" x1={x(now.day)} x2={x(now.day)} y1={TOP - 4} y2={FLOOR} /><text className="today-name" x={Math.min(width - RIGHT - 24, Math.max(LEFT + 24, x(now.day)))} y={TOP - 9} textAnchor="middle">Hôm nay</text></>}
          <path className="target" d={pathOf("target")} />
          {published && <path className="published-area" d={`${pathOf("published")} L${x(published.day)},${y(0)} L${x(0)},${y(0)} Z`} />}
          {written && <path className="written" d={pathOf("written")} />}
          {published && <path className="published" d={pathOf("published")} />}
          {active !== null && <line className="cross" x1={x(active)} x2={x(active)} y1={TOP} y2={FLOOR} />}
          <text className="end-name" x={x(days) + 7} y={y(total) + 4}>{total}</text>
          {written && <><circle className="dot is-written" cx={x(written.day)} cy={y(written.written)} r="5" /><text className="end-name" x={x(written.day) + 10} y={y(written.written) + 14}>{written.written}</text></>}
          {published?.day > 0 && <circle className="dot is-published" cx={x(published.day)} cy={y(published.published)} r="5" />}
        </svg>
      )}
      {item && (
        <div className="chart-tip" role="status" style={{ left: Math.min(width - 104, Math.max(104, x(active))) }}>
          <strong>Hết {dayLabel(item.date)}</strong>
          {item.published !== null && <span className="is-current">Đã đăng {item.published} bài</span>}
          {item.written !== null && item.date > today && <span className="is-current">Có đủ {item.written} bài nếu đăng đúng lịch</span>}
          <span>Mục tiêu {whole(item.target).toLocaleString("vi-VN")} bài</span>
        </div>
      )}
    </div>
  );
}

function Meter({ name, value, target, due, isStock }) {
  const share = (amount) => `${Math.min(100, (amount / Math.max(1, target)) * 100)}%`;
  return (
    <li>
      <span>{name}</span>
      <div className={`meter${isStock ? " is-stock" : ""}`} role="img" aria-label={`${name}: ${value} trên ${target} bài${due ? `, tới hôm nay cần ${due}` : ""}`}>
        <i style={{ width: share(value) }} />
        {due > 0 && <em style={{ left: share(due) }} />}
      </div>
      <b>{value}<small>/{target}</small></b>
    </li>
  );
}

export default function PlanChart({ progress, today }) {
  const { channels, total, due, written, stockTarget, weeks } = progress;
  return (
    <div className="progress">
      <Lines progress={progress} today={today} />
      <ul className="meters">
        <Meter name="Blog" value={channels.blog} target={total} due={due} />
        <Meter name="Google" value={channels.google} target={total} due={due} />
        <Meter name="Facebook" value={channels.facebook} target={total} due={due} />
        <Meter name="Viết sẵn" value={written} target={stockTarget} isStock />
      </ul>
      {due > 0 && <p className="meters-note"><em aria-hidden="true" /> Vạch đứng: chỗ cần tới hôm nay ({due} bài)</p>}
      <details className="progress-table">
        <summary>Xem bảng theo tuần</summary>
        <div>
          <table>
            <thead><tr><th scope="col">Tuần</th><th scope="col">Mục tiêu</th><th scope="col">Có bài</th><th scope="col">Blog</th><th scope="col">Google</th><th scope="col">Facebook</th></tr></thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={week.from}><th scope="row">{shortDay(week.from)} đến {shortDay(week.to)}</th><td>{week.target}</td><td>{week.made}</td><td>{week.published}</td><td>{week.google}</td><td>{week.facebook}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
