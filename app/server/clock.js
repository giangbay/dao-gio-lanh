// Mọi quyết định theo giờ của quán đều dùng giờ Việt Nam, không phụ thuộc múi giờ của máy chủ.
const TIME_ZONE = "Asia/Ho_Chi_Minh";
const startedAt = Date.now();
const fixedStart =
  process.env.NODE_ENV === "test" && process.env.TEST_NOW
    ? Date.parse(process.env.TEST_NOW)
    : null;

export function now() {
  return fixedStart === null ? Date.now() : fixedStart + (Date.now() - startedAt);
}

function vietnamParts(milliseconds) {
  return Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(milliseconds))
      .map(({ type, value }) => [type, value]),
  );
}

export function vietnamDate(milliseconds = now()) {
  const parts = vietnamParts(milliseconds);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function vietnamDateTime(milliseconds = now()) {
  const parts = vietnamParts(milliseconds);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** Số phút tính từ 0 giờ, theo giờ Việt Nam. */
export function vietnamMinutes(milliseconds = now()) {
  const parts = vietnamParts(milliseconds);
  return Number(parts.hour) * 60 + Number(parts.minute);
}

/** "2026-12-24" lùi hay tiến bao nhiêu ngày. */
export function shiftVietnamDate(date, offsetDays) {
  const [year, month, day] = date.split("-").map(Number);
  const shiftedDate = new Date(Date.UTC(year, month - 1, day));
  shiftedDate.setUTCDate(shiftedDate.getUTCDate() + offsetDays);
  return shiftedDate.toISOString().slice(0, 10);
}
