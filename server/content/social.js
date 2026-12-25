// Bài Google và Facebook soạn sẵn cho từng bài trong Lịch nội dung: content/gbp/C448-009.md.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CONTENT_DIR } from "../lib/paths.js";

const FOLDER = resolve(process.env.SOCIAL_DIR ?? resolve(CONTENT_DIR, "gbp"));

export function socialOf(code) {
  if (!code) return null;
  let raw;
  try {
    raw = readFileSync(resolve(FOLDER, `${code}.md`), "utf8").replace(/\r\n/g, "\n");
  } catch {
    return null;
  }
  const part = (name) => new RegExp(`^## ${name}\\s*\\n([\\s\\S]*?)(?=^## |^---\\s*$|(?![\\s\\S]))`, "m").exec(raw)?.[1].trim() ?? "";
  const photo = /^anh:\s*(\/photos\/[\w./-]+)\s*$/m.exec(raw)?.[1] ?? "";
  const google = part("Google");
  const facebook = part("Facebook");
  return google || facebook ? { photo, google, facebook, sent: sentOf(raw) } : null;
}

/** Nhật ký đăng nằm sau dòng `---` cuối tệp, mỗi nền tảng một dòng. Trả về giờ đăng, "" khi không ghi giờ, null khi chưa đăng. */
function sentOf(raw) {
  const [, , , ...after] = raw.split(/^---\s*$/m);
  const log = after.join("\n");
  const timeOf = (name) => {
    const line = new RegExp(`^[-*] *${name}[^\\n]*$`, "mi").exec(log)?.[0] ?? "";
    if (!/đã gửi|đã đăng|đăng ngay|đăng lúc/i.test(line) || /chưa đăng|không đăng|chưa gửi/i.test(line)) return null;
    return /\b(\d{1,2}:\d{2})\b/.exec(line)?.[1] ?? "";
  };
  return { google: timeOf("Google"), facebook: timeOf("Facebook") };
}
