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
  return google || facebook ? { photo, google, facebook } : null;
}
