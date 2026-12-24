import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import nodemailer from "nodemailer";
import { ADDRESS, SITE_NAME, SITE_URL } from "../../src/data/cafe.js";
import { DATA_DIR } from "../lib/paths.js";
import { tableLabel } from "../../src/utils/tableLabel.js";

// Hộp thư của quán, giống nơi trang góp ý cũ đang gửi tới.
const DEFAULT_SHOP_MAILBOX = "toidencafe@gmail.com";
export const shopMailbox = (variable) =>
  process.env[variable]?.trim() || process.env.FEEDBACK_TO?.trim() || DEFAULT_SHOP_MAILBOX;

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const testOutbox = () =>
  process.env.NODE_ENV === "test" && process.env.TEST_MAIL_OUTBOX
    ? resolve(DATA_DIR, process.env.TEST_MAIL_OUTBOX)
    : null;

/** SMTP_* nếu có, không thì dùng tài khoản Gmail của quán (GMAIL_USER, GMAIL_APP_PASSWORD). */
export function getMailConfig() {
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  const smtp = [process.env.SMTP_HOST, process.env.SMTP_USER, process.env.SMTP_PASSWORD, process.env.SMTP_FROM];
  const usesSmtp = smtp.some((value) => value?.trim());
  if (!usesSmtp && !(gmailUser && gmailPassword)) return null;

  const host = usesSmtp ? process.env.SMTP_HOST?.trim() : "smtp.gmail.com";
  const user = usesSmtp ? process.env.SMTP_USER?.trim() : gmailUser;
  const pass = usesSmtp ? process.env.SMTP_PASSWORD : gmailPassword;
  const address = (usesSmtp && process.env.SMTP_FROM?.trim()) || user;
  if (!host || !user || !pass) {
    throw new Error("SMTP_HOST, SMTP_USER và SMTP_PASSWORD phải được khai báo cùng nhau.");
  }
  const port = Number(process.env.SMTP_PORT || (usesSmtp ? 587 : 465));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid TCP port.");
  }
  const secureSetting = process.env.SMTP_SECURE?.toLowerCase();
  if (secureSetting && !["true", "false"].includes(secureSetting)) {
    throw new Error("SMTP_SECURE must be true or false.");
  }
  return {
    from: address.includes("<") ? address : { name: SITE_NAME, address },
    transport: {
      host,
      port,
      secure: usesSmtp && secureSetting ? secureSetting === "true" : port === 465,
      auth: { user, pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    },
  };
}

export const isMailConfigured = () => Boolean(testOutbox() || getMailConfig());

export async function sendMail(message) {
  const outbox = testOutbox();
  if (outbox) {
    appendFileSync(outbox, `${JSON.stringify({ ...message, attachments: message.attachments?.map(({ filename }) => filename) })}\n`);
    return;
  }
  const config = getMailConfig();
  if (!config) throw new Error("Chưa cấu hình gửi email.");
  await nodemailer.createTransport(config.transport).sendMail({ from: config.from, ...message });
}

/** Khung email chung. body là HTML đã được escape. */
export function mailLayout(kicker, title, body) {
  return `<!doctype html>
<html lang="vi"><body style="margin:0;padding:0;background:#f5efe5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5efe5;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fffdf8;border:1px solid #e5d9ca;font-family:Arial,Helvetica,sans-serif;color:#332a22;">
<tr><td style="padding:28px 32px;">
<p style="margin:0 0 6px;font-size:13px;color:#b66a43;font-weight:bold;">${escapeHtml(kicker)}</p>
<h1 style="margin:0 0 18px;font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:26px;line-height:1.25;">${escapeHtml(title)}</h1>
${body}
</td></tr>
<tr><td style="padding:16px 32px;background:#efe3d2;font-size:12px;color:#766b60;">${escapeHtml(`${SITE_NAME} · ${ADDRESS}`)}</td></tr>
</table></td></tr></table></body></html>`;
}

const money = (value) => `${Number(value).toLocaleString("vi-VN")}đ`;

/** Báo đơn mới cho quán. Trả "off" khi máy chủ chưa có tài khoản gửi mail. */
export async function sendOrderMail(order) {
  if (!isMailConfigured()) return "off";
  const place = order.fulfillment === "dine_in" ? `Tại quán, ${tableLabel(order.tableNumber)}` : "Mang đi";
  const lines = order.items.map((item) => [`${item.name} × ${item.quantity}`, money(item.quantity * item.unitPrice)]);
  const link = `${SITE_URL}/admin/orders`;
  const text = [
    `Đơn #${order.id} · ${money(order.total)}`,
    place,
    [order.customerName, order.customerPhone].filter(Boolean).join(" · "),
    "",
    ...lines.map(([name, price]) => `${name}: ${price}`),
    ...(order.note ? ["", `Ghi chú: ${order.note}`] : []),
    "",
    `Xem đơn: ${link}`,
  ].join("\n");
  const rows = lines
    .map(([name, price]) => `<tr><td style="padding:6px 0;border-bottom:1px solid #e5d9ca;">${escapeHtml(name)}</td><td align="right" style="padding:6px 0;border-bottom:1px solid #e5d9ca;">${escapeHtml(price)}</td></tr>`)
    .join("");
  const html = mailLayout(
    place,
    `Đơn #${order.id}, tổng ${money(order.total)}`,
    `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;"><strong>${escapeHtml(order.customerName)}</strong><br>${escapeHtml(order.customerPhone)}</p>
<table role="presentation" width="100%" style="font-size:15px;border-collapse:collapse;">${rows}</table>
${order.note ? `<p style="margin:16px 0 0;font-size:15px;line-height:1.6;"><strong>Ghi chú:</strong> ${escapeHtml(order.note)}</p>` : ""}
<p style="margin:22px 0 0;"><a href="${link}" style="display:inline-block;background:#465b43;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold;padding:12px 22px;">Mở trang đơn hàng</a></p>`,
  );
  try {
    await sendMail({
      to: shopMailbox("ORDER_NOTIFY_TO"),
      subject: `Đơn mới #${order.id}: ${money(order.total)}, ${place.toLowerCase()}`,
      text,
      html,
    });
    return "sent";
  } catch (error) {
    console.error("Không gửi được email báo đơn.", error);
    return "failed";
  }
}
