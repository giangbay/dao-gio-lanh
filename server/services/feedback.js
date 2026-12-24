// Góp ý của khách (trang /gop-y). Mỗi góp ý là một thư mục trong DATA_DIR/feedback, đúng định dạng của website cũ
// để hai bản đọc chung: <ngày>-<mã>/data.json kèm tối đa hai ảnh 1.jpg, 2.jpg.
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { formatDateTime } from "../../src/utils/format.js";
import { now, vietnamDate } from "../lib/clock.js";
import { text } from "../content/text.js";
import { escapeHtml, isMailConfigured, mailLayout, sendMail, shopMailbox } from "./mailer.js";
import { sniff } from "./media.js";
import { DATA_DIR } from "../lib/paths.js";

const DIRECTORY = join(DATA_DIR, "feedback");
const IMAGE_EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_IMAGE = 3 * 1024 * 1024;
const FEEDBACK_ID = /^\d{8}-[0-9a-f]{12}$/;

/** Số Việt Nam 10 chữ số bắt đầu bằng 0; nhận cả +84 và dấu cách, chấm, gạch. */
export function normalizePhone(value) {
  let digits = String(value || "").replace(/[\s.\-()]/g, "");
  if (digits.startsWith("+84")) digits = `0${digits.slice(3)}`;
  else if (/^84\d{9}$/.test(digits)) digits = `0${digits.slice(2)}`;
  return /^0\d{9}$/.test(digits) ? digits : "";
}
const formatPhone = (digits) => digits.replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3");

function readImages(list) {
  const raw = Array.isArray(list) ? list : [];
  if (raw.length > 2) return { error: "Chỉ gửi được tối đa 2 ảnh." };
  const images = [];
  for (const entry of raw) {
    const match = typeof entry === "string" && /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(entry);
    const buffer = match ? Buffer.from(match[1], "base64") : Buffer.alloc(0);
    const type = sniff(buffer);
    if (!IMAGE_EXTENSIONS[type]) return { error: "Ảnh phải là JPG, PNG hoặc WebP." };
    if (buffer.length > MAX_IMAGE) return { error: "Mỗi ảnh tối đa 3 MB." };
    images.push({ buffer, type });
  }
  return { images };
}

// Ghi ra file tạm rồi mới đổi tên: người đọc cùng lúc, hay máy tắt giữa chừng, không bao giờ gặp file dở dang.
async function save(record) {
  const file = join(DIRECTORY, record.id, "data.json");
  const temporary = `${file}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(temporary, JSON.stringify(record));
  await rename(temporary, file);
}

function read(id) {
  if (!FEEDBACK_ID.test(id)) return null;
  try {
    return JSON.parse(readFileSync(join(DIRECTORY, id, "data.json"), "utf8"));
  } catch {
    return null;
  }
}

async function notifyShop(record, images) {
  if (!isMailConfigured()) return { mailed: false, mailError: "Máy chủ chưa có tài khoản gửi mail." };
  const phone = formatPhone(record.phone);
  try {
    await sendMail({
      to: shopMailbox("FEEDBACK_TO"),
      subject: `Góp ý mới từ khách: ${record.name}, ${phone}`,
      text: `Góp ý mới (${formatDateTime(record.at)})\nTên: ${record.name}\nSố điện thoại: ${phone}\nNội dung:\n${record.message}\nẢnh gửi kèm: ${images.length}`,
      html: mailLayout(
        formatDateTime(record.at),
        "Góp ý mới từ khách",
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;"><strong>${escapeHtml(record.name)}</strong><br><a href="tel:${record.phone}" style="color:#b66a43;">${phone}</a></p>
<div style="padding:14px 16px;background:#f5efe5;font-size:15px;line-height:1.65;white-space:pre-wrap;">${escapeHtml(record.message)}</div>
${images.map((_, index) => `<img src="cid:anh${index + 1}" width="220" style="margin:14px 8px 0 0;">`).join("")}`,
      ),
      attachments: images.map(({ buffer, type }, index) => ({
        filename: `anh-khach-${index + 1}.${IMAGE_EXTENSIONS[type]}`,
        content: buffer,
        contentType: type,
        cid: `anh${index + 1}`,
      })),
    });
    return { mailed: true, mailError: "" };
  } catch (error) {
    console.error("Không gửi được mail góp ý.", error);
    return { mailed: false, mailError: String(error.message ?? error).slice(0, 200) };
  }
}

export async function submitFeedback(body) {
  if (text(body?.website, 200)) return { ok: true }; // ô bẫy: người thật không thấy ô này
  const name = text(body?.name, 80);
  const phone = normalizePhone(body?.phone);
  const message = text(body?.message, 3000);
  const { images, error: imageError } = readImages(body?.images);
  const errors = {
    ...(name ? {} : { name: "Bạn cho quán biết tên nhé." }),
    ...(phone ? {} : { phone: "Số điện thoại chưa đúng (10 số, ví dụ 0912 345 678)." }),
    ...(message.length >= 5 ? {} : { message: "Bạn viết góp ý vào đây nhé (ít nhất vài chữ)." }),
    ...(imageError ? { images: imageError } : {}),
  };
  if (Object.keys(errors).length > 0) return { errors };

  const record = {
    id: `${vietnamDate().replaceAll("-", "")}-${randomBytes(6).toString("hex")}`,
    at: now(),
    name,
    phone,
    message,
    images: images.map(({ type }, index) => `${index + 1}.${IMAGE_EXTENSIONS[type]}`),
    mailed: false,
    mailError: "",
    read: false,
  };
  await mkdir(join(DIRECTORY, record.id), { recursive: true });
  await Promise.all(images.map(({ buffer }, index) => writeFile(join(DIRECTORY, record.id, record.images[index]), buffer)));
  await save(record);
  // Khách không phải chờ mail; kết quả gửi được ghi lại để admin thấy.
  notifyShop(record, images)
    .then((result) => save({ ...(read(record.id) ?? record), ...result }))
    .catch((error) => console.error("Không ghi được kết quả gửi mail góp ý.", error));
  return { ok: true };
}

export function listFeedback() {
  if (!existsSync(DIRECTORY)) return [];
  return readdirSync(DIRECTORY)
    .filter((id) => FEEDBACK_ID.test(id))
    .sort()
    .reverse()
    .slice(0, 300)
    .map(read)
    .filter(Boolean)
    .sort((a, b) => b.at - a.at);
}

export function feedbackImage(id, name) {
  const record = read(id);
  return record?.images?.includes(name) && /^[12]\.(?:jpg|png|webp)$/.test(name)
    ? { directory: join(DIRECTORY, id), name }
    : null;
}

export async function markFeedbackRead(id) {
  const record = read(id);
  if (!record) return false;
  await save({ ...record, read: true });
  return true;
}

export const feedbackStatus = () => ({ to: shopMailbox("FEEDBACK_TO"), mailReady: isMailConfigured() });
