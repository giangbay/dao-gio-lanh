// Biểu đồ của trang quản trị, vẽ bằng SVG và HTML thường. Mỗi biểu đồ chỉ có một trục, một ý.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatPrice } from "../../../utils/format.js";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useCountUp(value) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (reducedMotion()) {
      setShown(value);
      return undefined;
    }
    const start = performance.now();
    const first = from.current;
    let frame = requestAnimationFrame(function tick(now) {
      const progress = Math.min(1, (now - start) / 700);
      const next = Math.round(first + (value - first) * (1 - (1 - progress) ** 3));
      from.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}

export function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** Vạch chia tròn số: 0, 50k, 100k… */
export function niceScale(max) {
  if (max <= 0) return [0];
  const rough = Math.max(1, max / 3);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((unit) => unit * power).find((unit) => unit >= rough);
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, index) => index * step);
}

export const shortMoney = (value) =>
  value >= 1_000_000
    ? `${(value / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tr`
    : value >= 1000 ? `${Math.round(value / 1000).toLocaleString("vi-VN")}k` : String(value);

export function Sparkline({ values }) {
  const max = Math.max(...values, 1);
  const step = 100 / Math.max(1, values.length - 1);
  const points = values.map((value, index) => `${(index * step).toFixed(1)},${(30 - (value / max) * 26).toFixed(1)}`);
  return (
    <svg className="sparkline" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={`0,32 ${points.join(" ")} 100,32`} />
      <polyline points={points.join(" ")} />
    </svg>
  );
}

/** Cột kỳ này, nếu có kỳ trước thì thêm cột mờ phía sau. Rê chuột, chạm hoặc dùng phím mũi tên để xem từng cột. */
export function ColumnsChart({
  series, labels, currentName, previousName, title = "Doanh thu", formatTick = shortMoney, formatValue = formatPrice,
  describe = (item) => `${formatPrice(item.total)}, ${item.orders} đơn`,
  emptyText = "Chưa có đơn nào được giao. Bấm “Đã giao và thu tiền” ở một đơn, cột đầu tiên sẽ hiện ở đây.",
}) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState(null);
  const height = 280;
  const left = 46;
  const bottom = 30;
  const ticks = niceScale(Math.max(...series.map((item) => Math.max(item.total, item.previous ?? 0))));
  const top = ticks.at(-1) || 1;
  const plotHeight = height - bottom - 12;
  const slot = Math.max(0, width - left) / series.length;
  const barWidth = Math.min(24, slot * 0.52);
  const y = (value) => 12 + plotHeight - (value / top) * plotHeight;
  const everyLabel = Math.ceil(56 / Math.max(1, slot));
  const item = active === null ? null : series[active];
  const column = (value, columnWidth, center) => {
    const barHeight = (value / top) * plotHeight;
    const radius = Math.min(4, columnWidth / 2, barHeight);
    const x = center - columnWidth / 2;
    const base = 12 + plotHeight;
    return `M${x},${base} V${base - barHeight + radius} Q${x},${base - barHeight} ${x + radius},${base - barHeight} H${x + columnWidth - radius} Q${x + columnWidth},${base - barHeight} ${x + columnWidth},${base - barHeight + radius} V${base} Z`;
  };

  function handleKey(event) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((current) => Math.min(series.length - 1, Math.max(0, (current ?? (step > 0 ? -1 : series.length)) + step)));
  }

  return (
    <div className="columns-chart" ref={ref}>
      {previousName && (
        <ul className="chart-legend" aria-hidden="true">
          <li className="is-current">{currentName}</li>
          <li className="is-previous">{previousName}</li>
        </ul>
      )}
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          tabIndex={0}
          aria-label={`${title} ${currentName}${previousName ? `, so với ${previousName}` : ""}. Dùng phím mũi tên để xem từng cột.`}
          onKeyDown={handleKey}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
          onPointerMove={(event) => {
            const x = event.clientX - event.currentTarget.getBoundingClientRect().left - left;
            setActive(x < 0 ? null : Math.min(series.length - 1, Math.floor(x / slot)));
          }}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={left} x2={width} y1={y(tick)} y2={y(tick)} className={tick === 0 ? "axis" : "grid"} />
              <text x={left - 10} y={y(tick) + 4} textAnchor="end">{formatTick(tick)}</text>
            </g>
          ))}
          {active !== null && <rect className="hover-slot" x={left + active * slot} y="4" width={slot} height={plotHeight + 8} rx="8" />}
          {series.map((entry, index) => {
            const center = left + slot * (index + 0.5);
            return (
              <g key={entry.key} className="column" style={{ "--order": index }}>
                {entry.previous > 0 && <path className="previous" d={column(entry.previous, barWidth + Math.min(8, slot * 0.18), center)} />}
                {entry.total > 0 && <path className="current" d={column(entry.total, barWidth, center)} />}
                {(index % everyLabel === 0) && <text x={center} y={height - 8} textAnchor="middle">{labels[index].short}</text>}
              </g>
            );
          })}
        </svg>
      )}
      {ticks.length === 1 && <p className="chart-empty">{emptyText}</p>}
      {item && (
        <div className="chart-tip" role="status" style={{ left: Math.min(width - 104, Math.max(104, left + slot * (active + 0.5))) }}>
          <strong>{labels[active].long}</strong>
          <span className="is-current">{describe(item)}</span>
          {previousName && <span className="is-previous">{formatValue(item.previous)} {previousName}</span>}
        </div>
      )}
    </div>
  );
}

/** Cột chồng: phần dưới là khách quay lại, phần trên là khách mới. Cách nhau 2px để không phải nhìn màu mới phân biệt được. */
export function VisitorsChart({ daily, labels }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState(null);
  const height = 250;
  const left = 40;
  const base = height - 30;
  const ticks = niceScale(Math.max(...daily.map(({ fresh, returning }) => fresh + returning)));
  const top = ticks.at(-1) || 1;
  const slot = Math.max(0, width - left) / daily.length;
  const barWidth = Math.min(24, slot * 0.6);
  const size = (value) => (value / top) * (base - 12);
  const everyLabel = Math.ceil(56 / Math.max(1, slot));
  const item = active === null ? null : daily[active];
  const cap = (x, bottom, tall) => {
    const radius = Math.min(4, barWidth / 2, tall);
    return `M${x},${bottom} V${bottom - tall + radius} Q${x},${bottom - tall} ${x + radius},${bottom - tall} H${x + barWidth - radius} Q${x + barWidth},${bottom - tall} ${x + barWidth},${bottom - tall + radius} V${bottom} Z`;
  };
  return (
    <div className="columns-chart visitors-chart" ref={ref}>
      <ul className="chart-legend" aria-hidden="true"><li className="is-back">Khách quay lại</li><li className="is-fresh">Khách mới</li></ul>
      {width > 0 && (
        <svg width={width} height={height} role="img" tabIndex={0} aria-label="Khách mới và khách quay lại theo ngày. Dùng phím mũi tên để xem từng cột."
          onKeyDown={(event) => {
            const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
            if (!step) return;
            event.preventDefault();
            setActive((current) => Math.min(daily.length - 1, Math.max(0, (current ?? (step > 0 ? -1 : daily.length)) + step)));
          }}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
          onPointerMove={(event) => {
            const x = event.clientX - event.currentTarget.getBoundingClientRect().left - left;
            setActive(x < 0 ? null : Math.min(daily.length - 1, Math.floor(x / slot)));
          }}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={left} x2={width} y1={base - size(tick)} y2={base - size(tick)} className={tick === 0 ? "axis" : "grid"} />
              <text x={left - 10} y={base - size(tick) + 4} textAnchor="end">{tick}</text>
            </g>
          ))}
          {active !== null && <rect className="hover-slot" x={left + active * slot} y="4" width={slot} height={base} rx="8" />}
          {daily.map(({ date, fresh, returning }, index) => {
            const x = left + slot * (index + 0.5) - barWidth / 2;
            const gap = fresh > 0 && returning > 0 ? 2 : 0;
            return (
              <g key={date} style={{ "--order": index }}>
                {returning > 0 && (fresh > 0
                  ? <path className="back" d={`M${x},${base} V${base - size(returning)} H${x + barWidth} V${base} Z`} />
                  : <path className="back" d={cap(x, base, size(returning))} />)}
                {fresh > 0 && <path className="fresh" d={cap(x, base - size(returning) - gap, Math.max(1, size(fresh) - gap))} />}
                {index % everyLabel === 0 && <text x={x + barWidth / 2} y={height - 8} textAnchor="middle">{labels[index].short}</text>}
              </g>
            );
          })}
        </svg>
      )}
      {ticks.length === 1 && <p className="chart-empty">Chưa có khách nào trong khoảng này.</p>}
      {item && (
        <div className="chart-tip" role="status" style={{ left: Math.min(width - 104, Math.max(104, left + slot * (active + 0.5))) }}>
          <strong>{labels[active].long}</strong>
          <span className="is-current">{item.fresh + item.returning} khách</span>
          <span className="is-previous">{item.fresh} mới, {item.returning} quay lại</span>
        </div>
      )}
    </div>
  );
}

const WEEKDAYS = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"];
const SHORT_WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

/** Ô càng đậm là giờ đó càng nhiều đơn. */
export function OrderRhythm({ cells, days, opens = 7, closes = 22 }) {
  const counts = new Map(cells.map(([weekday, hour, orders]) => [`${weekday}-${hour}`, orders]));
  const hours = Array.from({ length: closes - opens }, (_, index) => opens + index);
  const max = Math.max(1, ...cells.map(([, , orders]) => orders));
  const busiest = cells.reduce((best, cell) => (cell[2] > (best?.[2] ?? 0) ? cell : best), null);
  return (
    <div className="rhythm">
      <p>
        {busiest
          ? <>Đông nhất: <strong>{WEEKDAYS[busiest[0] - 1]}, {busiest[1]}h đến {busiest[1] + 1}h</strong></>
          : `Chưa có đơn nào trong ${days} ngày qua. Ô sẽ đậm dần khi có đơn.`}
      </p>
      <table>
        <caption className="visually-hidden">Số đơn theo thứ và giờ trong {days} ngày qua</caption>
        <thead><tr><td />{hours.map((hour) => <th key={hour} scope="col">{hour % 3 === 1 ? `${hour}h` : <span className="visually-hidden">{hour}h</span>}</th>)}</tr></thead>
        <tbody>
          {SHORT_WEEKDAYS.map((name, index) => (
            <tr key={name}>
              <th scope="row" aria-label={WEEKDAYS[index]}>{name}</th>
              {hours.map((hour) => {
                const orders = counts.get(`${index + 1}-${hour}`) ?? 0;
                return (
                  <td key={hour} title={`${WEEKDAYS[index]}, ${hour}h: ${orders} đơn`} style={orders ? { "--heat": `${18 + Math.round((orders / max) * 82)}%` } : undefined}>
                    <span className="visually-hidden">{orders}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
