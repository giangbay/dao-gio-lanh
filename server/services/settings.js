import { CLOSES, HOURS_LABEL, OPENS, PHONE } from "../../src/data/cafe.js";
import { vietnamMinutes } from "../lib/clock.js";
import { execute, one } from "../database.js";

export async function getSetting(name, fallback) {
  const row = await one("SELECT value FROM settings WHERE name = ?", [name]);
  if (!row) return fallback;
  return typeof row.value === "string" ? JSON.parse(row.value) : row.value;
}

export async function setSetting(name, value) {
  await execute(
    `INSERT INTO settings (name, value) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE value = VALUES(value)`,
    [name, JSON.stringify(value)],
  );
}

const toMinutes = (clock) => {
  const [hours, minutes] = clock.split(":").map(Number);
  return hours * 60 + minutes;
};

export function isOpenNow() {
  const minutes = vietnamMinutes();
  return minutes >= toMinutes(OPENS) && minutes < toMinutes(CLOSES);
}

/** Web có nhận đơn lúc này không, và câu giải thích cho khách khi không nhận. */
export async function getOrderingState() {
  const { enabled } = await getSetting("ordering", { enabled: true });
  const openNow = isOpenNow();
  let message = "";
  if (!enabled) {
    message = `Quán đang tạm ngừng nhận đơn trên web. Bạn ghé quán hoặc gọi ${PHONE} nhé.`;
  } else if (!openNow) {
    message = `Web nhận đơn trong giờ mở cửa, ${HOURS_LABEL} mỗi ngày. Bạn quay lại trong giờ này nhé.`;
  }
  return { enabled, open: enabled && openNow, message };
}
