// Ngày của Lịch nội dung là chuỗi 2026-12-28, tính bằng UTC để không lệch theo múi giờ của máy.
const NAMES = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const parse = (date) => new Date(`${date}T00:00:00Z`);

export const dayName = (date) => NAMES[parse(date).getUTCDay()];
export const shortDay = (date) => `${parse(date).getUTCDate()}/${parse(date).getUTCMonth() + 1}`;
export const shiftDay = (date, days) => new Date(parse(date).getTime() + days * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((parse(to) - parse(from)) / 86_400_000);
export const dayLabel = (date) => `${dayName(date)} ${shortDay(date)}`;
