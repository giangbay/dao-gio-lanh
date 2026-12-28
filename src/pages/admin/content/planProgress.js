// Tính tiến độ của kỳ kế hoạch từ lịch thật: mỗi ngày có bài gì, tới hôm nay cần bao nhiêu bài, còn thiếu ngày nào.
import { daysBetween, shiftDay } from "./planDays.js";

/** Bài lên web lúc 7:00, 11:00, 17:00, đội đăng Google và Facebook ngay sau đó: qua một giờ mới tính là phải có. */
const COUNT_FROM = [8, 12, 18];
const hourInVietnam = (now) => new Date(now + 7 * 3_600_000).getUTCHours();

/** Năm nấc của chiếc ly. Bài có bản nháp mà đang bị giữ lại vẫn tính là đang viết. */
export function stageOf(item) {
  if (item.live || item.status === "Đã đăng") return "published";
  if (item.draft && item.status === "Đã duyệt") return "ready";
  if (item.draft && item.status === "Chờ duyệt") return "waiting";
  return item.draft || item.status === "Đang viết nháp" ? "writing" : "idea";
}
const isWritten = ({ stage }) => stage === "ready" || stage === "waiting";

export function planProgress({ items, goal, today, now }) {
  const { start, weeks, perWeek, stock } = goal;
  const days = weeks * 7;
  const end = shiftDay(start, days - 1);
  const total = weeks * perWeek;
  const staged = items.map((item) => ({ ...item, stage: stageOf(item) }));
  const inside = staged.filter(({ date }) => date && date >= start && date <= end);
  const published = inside.filter(({ stage }) => stage === "published");
  const written = staged.filter((item) => isWritten(item) && item.date >= today);
  const countSent = (name) => inside.filter((item) => item.draft?.[name]?.sent).length;

  const parts = Math.min(COUNT_FROM.length, Math.ceil(perWeek / 7));
  const partsToday = COUNT_FROM.slice(0, parts).filter((hour) => hourInVietnam(now) >= hour).length;
  const elapsed = Math.min(days, Math.max(0, daysBetween(start, today) + partsToday / parts));
  const passed = Math.floor(elapsed);
  const due = Math.floor((elapsed * perWeek) / 7 + 1e-9);

  // Điểm 0 là trước ngày đầu tiên, điểm n là hết ngày thứ n.
  const upTo = (list, day) => list.filter(({ date }) => date <= day).length;
  const writtenInside = written.filter(({ date }) => date >= start && date <= end);
  const lastWritten = writtenInside.map(({ date }) => date).sort().at(-1) ?? "";
  const points = [{ day: 0, date: "", target: 0, published: 0, written: null }];
  for (let day = 1; day <= days; day += 1) {
    const date = shiftDay(start, day - 1);
    points.push({
      day,
      date,
      target: (day * perWeek) / 7,
      published: date <= today ? upTo(published, date) : null,
      written: date >= today && date <= lastWritten ? upTo(published, today) + upTo(writtenInside, date) : null,
    });
  }

  return {
    start, end, days, total, due, passed, points, lastWritten,
    published: published.length,
    gap: published.length - due,
    channels: { blog: published.length, google: countSent("google"), facebook: countSent("facebook") },
    written: written.length,
    stockTarget: Math.round((stock * perWeek) / 7),
    outside: staged.length - inside.length,
    weeks: Array.from({ length: weeks }, (_, week) => {
      const from = shiftDay(start, week * 7);
      const own = inside.filter(({ date }) => date >= from && date <= shiftDay(from, 6));
      return {
        from,
        to: shiftDay(from, 6),
        target: perWeek,
        made: own.filter((item) => item.stage === "published" || isWritten(item)).length,
        published: own.filter(({ stage }) => stage === "published").length,
        google: own.filter((item) => item.draft?.google?.sent).length,
        facebook: own.filter((item) => item.draft?.facebook?.sent).length,
        days: Array.from({ length: 7 }, (_, index) => {
          const date = shiftDay(from, index);
          return { date, items: own.filter((item) => item.date === date) };
        }),
      };
    }),
  };
}

/** Một câu nói rõ đang nhanh hay chậm so với mục tiêu. */
export function verdictOf({ start, end, total, published, gap, passed, days }, today) {
  if (today < start) return { tone: "is-info", text: "Kỳ này chưa bắt đầu" };
  if (published >= total) return { tone: "", text: "Đã đạt mục tiêu" };
  if (today > end || passed === days) return { tone: "is-warning", text: `Hết kỳ, thiếu ${total - published} bài` };
  if (gap < 0) return { tone: "is-warning", text: `Chậm ${-gap} bài` };
  return { tone: "", text: gap > 0 ? `Sớm ${gap} bài` : "Đúng kế hoạch" };
}
