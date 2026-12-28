// Biểu đồ mục tiêu và tiến độ ở trang Bài viết: các con số phải khớp với lịch.
import assert from "node:assert/strict";
import { test } from "node:test";
import { planProgress, stageOf, verdictOf } from "../src/pages/admin/content/planProgress.js";

const goal = { start: "2026-12-25", weeks: 4, perWeek: 7, stock: 14 };
const at = (time) => Date.parse(`${time}+07:00`);
const draft = (sent = false) => ({ slug: "bai", google: { sent, time: "" }, facebook: { sent: false, time: "" } });
const items = [
  { code: "A", date: "2026-12-25", status: "Đã đăng", live: true, draft: draft(true) },
  { code: "B", date: "2026-12-26", status: "Đã duyệt", live: false, draft: draft() },
  { code: "C", date: "2026-12-27", status: "Chờ duyệt", live: false, draft: draft() },
  { code: "D", date: "2026-12-28", status: "Đang viết nháp", live: false, draft: draft() },
  { code: "E", date: "2026-12-29", status: "Đã duyệt", live: false, draft: null },
  { code: "F", date: "2027-02-10", status: "Ý tưởng", live: false, draft: null },
  { code: "G", date: "", status: "Ý tưởng", live: false, draft: null },
];

test("mỗi bài vào đúng một nấc: có bản nháp mới tính là viết xong", () => {
  assert.deepEqual(items.map(stageOf), ["published", "ready", "waiting", "writing", "idea", "idea", "idea"]);
});

test("trưa 25/12: cần 1 bài, đã đăng 1, viết sẵn 2, chia đủ 4 tuần x 7 ngày", () => {
  const progress = planProgress({ items, goal, today: "2026-12-25", now: at("2026-12-25T12:00:00") });
  assert.equal(progress.end, "2027-01-21");
  assert.deepEqual([progress.total, progress.due, progress.published, progress.gap, progress.written, progress.stockTarget, progress.outside], [28, 1, 1, 0, 2, 14, 2]);
  assert.deepEqual(progress.channels, { blog: 1, google: 1, facebook: 0 });
  assert.deepEqual(progress.weeks.map(({ days }) => days.length), [7, 7, 7, 7]);
  assert.deepEqual([progress.weeks[0].made, progress.weeks[0].published, progress.weeks[1].made], [3, 1, 0]);
  assert.equal(progress.points.length, 29);
  assert.deepEqual(progress.points[1], { day: 1, date: "2026-12-25", target: 1, published: 1, written: 1 });
  assert.deepEqual(progress.points[3], { day: 3, date: "2026-12-27", target: 3, published: null, written: 3 });
  assert.equal(progress.points[4].written, null, "đường viết sẵn dừng ở bài cuối đã viết");
  assert.equal(progress.points[28].target, 28);
  assert.equal(verdictOf(progress, "2026-12-25").text, "Đúng kế hoạch");
});

test("sáng sớm chưa tính bài của hôm nay là chậm; qua 8 giờ mới tính", () => {
  const early = planProgress({ items, goal, today: "2026-12-26", now: at("2026-12-26T06:30:00") });
  assert.equal(verdictOf(early, "2026-12-26").text, "Đúng kế hoạch");
  const late = planProgress({ items, goal, today: "2026-12-26", now: at("2026-12-26T09:00:00") });
  assert.equal(verdictOf(late, "2026-12-26").text, "Chậm 1 bài");
});

test("trước kỳ, hết kỳ, và mục tiêu ít hơn một bài mỗi ngày", () => {
  const before = planProgress({ items, goal: { ...goal, start: "2027-01-01" }, today: "2026-12-25", now: at("2026-12-25T12:00:00") });
  assert.deepEqual([before.due, verdictOf(before, "2026-12-25").text], [0, "Kỳ này chưa bắt đầu"]);
  const over = planProgress({ items, goal: { ...goal, weeks: 1, perWeek: 3 }, today: "2027-01-05", now: at("2027-01-05T12:00:00") });
  assert.deepEqual([over.total, over.due, verdictOf(over, "2027-01-05").text], [3, 3, "Hết kỳ, thiếu 2 bài"]);
  const slow = planProgress({ items, goal: { ...goal, perWeek: 3 }, today: "2026-12-26", now: at("2026-12-26T12:00:00") });
  assert.deepEqual([slow.due, verdictOf(slow, "2026-12-26").text], [0, "Sớm 1 bài"]);
});

test("ba bài mỗi ngày: tới giờ nào mới cần đủ bài của giờ đó", () => {
  const three = { ...goal, start: "2026-12-30", perWeek: 21 };
  const due = (time) => planProgress({ items: [], goal: three, today: "2026-12-31", now: at(`2026-12-31T${time}`) }).due;
  assert.deepEqual(["07:30:00", "08:30:00", "12:30:00", "18:30:00"].map(due), [3, 4, 5, 6]);
});
