// Kệ ly: mỗi ngày trong kỳ là một chiếc ly, bài đi tới đâu thì ly đầy tới đó. Bấm vào ly để đọc bài, kéo ly sang ngày khác để đổi lịch.
import { useState } from "react";
import { dayLabel, dayName, shortDay } from "./planDays.js";

export const STAGES = {
  published: { name: "Đã đăng", level: 1 },
  ready: { name: "Viết xong, chờ ngày đăng", short: "Viết xong", level: 0.72 },
  waiting: { name: "Chờ bạn duyệt", level: 0.72 },
  writing: { name: "Đang viết hoặc giữ lại", level: 0.4 },
  idea: { name: "Mới có chủ đề", level: 0.16 },
  empty: { name: "Chưa có bài", level: 0 },
};

// Ly thuỷ tinh loe miệng: miệng rộng 36, đáy rộng 27, cao 44.
const RIM = 9;
const BASE = 53;
const side = (y) => ((y - RIM) / (BASE - RIM)) * 4.5;

export function Cup({ stage }) {
  const { level } = STAGES[stage];
  const top = BASE - 3 - level * (BASE - RIM - 7);
  return (
    <svg className={`cup is-${stage}`} viewBox="0 0 48 58" aria-hidden="true">
      <path className="cup-glass" d={`M6 ${RIM} H42 L37.6 49 Q37.2 ${BASE} 33 ${BASE} H15 Q10.8 ${BASE} 10.4 49 Z`} />
      {level > 0 && <path className="cup-drink" d={`M${8 + side(top)} ${top} H${40 - side(top)} L35.9 48 Q35.6 51 32.6 51 H15.4 Q12.4 51 12.1 48 Z`} />}
      {stage === "published" && <path className="cup-foam" d="M5 12 Q4 6 10 6 Q12 1.5 17.5 3.4 Q21 -0.4 26 2.2 Q31.5 0 34.4 4.2 Q43 3.6 43 9.4 Q43 14 38 13.6 Q35 17 31 14.4 Q27 17.4 23 14.6 Q18 17.6 14.6 14.2 Q6.4 16.4 5 12 Z" />}
      {stage === "published" && <path className="cup-check" d="M17 33 L22.4 38.4 L32 27.6" />}
      {stage === "empty" && <path className="cup-plus" d="M24 24 V38 M17 31 H31" />}
    </svg>
  );
}

function Pips({ item }) {
  return (
    <span className="cup-pips" aria-hidden="true">
      {["google", "facebook"].map((name) => <i key={name} className={item.draft?.[name]?.sent ? "is-sent" : item.draft?.[name] ? "is-made" : ""} />)}
    </span>
  );
}

const sentText = (item) => {
  const sent = [["google", "Google"], ["facebook", "Facebook"]].filter(([name]) => item.draft?.[name]?.sent).map(([, label]) => label);
  return sent.length > 0 ? `, đã đăng cả ${sent.join(" và ")}` : "";
};

export default function PlanShelf({ progress, today, chosen, onOpen, onAdd, onMove }) {
  const [peek, setPeek] = useState("");
  const [dragging, setDragging] = useState("");
  const [over, setOver] = useState("");
  const all = progress.weeks.flatMap(({ days }) => days.flatMap(({ items }) => items));
  const told = all.find(({ code }) => code === peek) ?? all.find(({ code }) => code === chosen) ?? all.find(({ date }) => date >= today) ?? all.at(-1);

  return (
    <div className="cup-shelf">
      <ol className="shelf-rows" onPointerLeave={() => setPeek("")}>
        {progress.weeks.map((week, index) => (
          <li key={week.from}>
            <p className="shelf-week">
              <b>Tuần {index + 1}</b>
              <span>{shortDay(week.from)} đến {shortDay(week.to)}</span>
              <span className="shelf-made">{week.made}/{week.target} bài</span>
            </p>
            <ol className="shelf-days">
              {week.days.map(({ date, items }) => {
                const accepts = dragging && date >= today && !items.some(({ code }) => code === dragging);
                return (
                  <li
                    key={date}
                    className={`shelf-day${date === today ? " is-today" : ""}${accepts && over === date ? " is-over" : ""}`}
                    onDragOver={(event) => { if (accepts) { event.preventDefault(); setOver(date); } }}
                    onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOver(""); }}
                    onDrop={(event) => { event.preventDefault(); setOver(""); if (accepts) onMove(event.dataTransfer.getData("text/plain"), date); }}
                  >
                    <span className="shelf-date"><span>{date === today ? "Nay" : dayName(date)}</span> <b>{shortDay(date).split("/")[0]}</b></span>
                    {items.map((item) => (
                      <button
                        key={item.code}
                        type="button"
                        className="shelf-cup"
                        data-code={item.code}
                        aria-pressed={item.code === chosen}
                        aria-label={`${dayLabel(date)}: ${item.title}. ${STAGES[item.stage].name}${sentText(item)}`}
                        draggable={item.stage !== "published"}
                        onDragStart={(event) => { event.dataTransfer.setData("text/plain", item.code); event.dataTransfer.effectAllowed = "move"; setDragging(item.code); }}
                        onDragEnd={() => { setDragging(""); setOver(""); }}
                        onPointerEnter={() => setPeek(item.code)}
                        onFocus={() => setPeek(item.code)}
                        onClick={() => onOpen(item.code)}
                      >
                        <Cup stage={item.stage} />
                        <Pips item={item} />
                      </button>
                    ))}
                    {items.length === 0 && (date >= today
                      ? <button type="button" className="shelf-cup is-free" aria-label={`Thêm bài cho ${dayLabel(date)}`} onClick={() => onAdd(date)}><Cup stage="empty" /></button>
                      : <span className="shelf-cup is-missed" role="img" aria-label={`${dayLabel(date)}: không có bài`}><Cup stage="empty" /></span>)}
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
      </ol>

      {told && (
        <p className="shelf-told">
          <b>{dayLabel(told.date)}</b>
          <span>{told.title}</span>
          <small>{STAGES[told.stage].name}{sentText(told)}</small>
        </p>
      )}
    </div>
  );
}

export function ShelfKey({ hasApproval }) {
  return (
    <ul className="shelf-key" aria-label="Chú thích của kệ ly">
      {["published", "ready", ...(hasApproval ? ["waiting"] : []), "writing", "idea", "empty"].map((stage) => (
        <li key={stage}><Cup stage={stage} /> {STAGES[stage].short ?? STAGES[stage].name}</li>
      ))}
      <li><span className="cup-pips" aria-hidden="true"><i className="is-sent" /><i className="is-made" /></span> Hai chấm trên kệ: Google, Facebook. Chấm đặc là đã đăng</li>
    </ul>
  );
}
