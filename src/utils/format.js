const TIME_ZONE = "Asia/Ho_Chi_Minh";

export const formatPrice = (price) => `${Number(price).toLocaleString("vi-VN")}đ`;

/** "2026-12-21" hoặc một mốc thời gian đầy đủ, luôn hiện theo giờ Việt Nam. */
export function formatDate(value, options = { day: "2-digit", month: "2-digit", year: "numeric" }) {
  if (!value) return "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+07:00`) : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("vi-VN", { timeZone: TIME_ZONE, ...options });
}

const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  day: "2-digit",
  month: "2-digit",
});

/** "09:05, 22/12" */
export function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = Object.fromEntries(DATE_TIME.formatToParts(date).map(({ type, value: text }) => [type, text]));
  return `${parts.hour}:${parts.minute}, ${parts.day}/${parts.month}`;
}
