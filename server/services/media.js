// Nhận ảnh và video tải lên: ghi thẳng ra đĩa, nhận diện theo nội dung file chứ không tin tên hay Content-Type.
import { randomBytes } from "node:crypto";
import { createWriteStream, mkdirSync, readdirSync, statSync } from "node:fs";
import { rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { vietnamDate } from "../lib/clock.js";
import { userError } from "../lib/http.js";
import { UPLOADS_DIR } from "../lib/paths.js";

const EXTENSIONS = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif",
  "video/mp4": "mp4", "video/webm": "webm",
};
const LIMITS = { image: 10 * 1024 * 1024, video: 80 * 1024 * 1024 };
const ACCEPTED = "Chỉ nhận ảnh JPG, PNG, WebP, GIF, AVIF hoặc video MP4, WebM.";
const MEDIA_FILE = /^[0-9a-f]{20}\.(?:webp|jpe?g|png|gif|avif|mp4|webm)$/;

export function sniff(buffer) {
  if (buffer.length < 12) return "";
  const ascii = (from, to) => buffer.subarray(from, to).toString("latin1");
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (ascii(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (ascii(0, 4) === "GIF8") return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(4, 8) === "ftyp") return /^avi[fs]$/.test(ascii(8, 12)) ? "image/avif" : "video/mp4";
  if (ascii(0, 4) === "\x1a\x45\xdf\xa3") return "video/webm";
  return "";
}

export async function receiveMedia(request) {
  const declared = String(request.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!EXTENSIONS[declared]) throw userError(415, ACCEPTED);
  const [family] = declared.split("/");
  const limit = LIMITS[family];
  const tooLarge = () => userError(413, `File quá lớn, tối đa ${limit / 1024 / 1024} MB.`);
  if (Number(request.get("content-length")) > limit) throw tooLarge();

  const month = vietnamDate().slice(0, 7);
  const directory = join(UPLOADS_DIR, month);
  mkdirSync(directory, { recursive: true });
  const name = randomBytes(10).toString("hex");
  const temporary = join(directory, `.${name}.part`);
  let size = 0;
  let head = Buffer.alloc(0);
  const meter = new Transform({
    transform(chunk, _encoding, done) {
      size += chunk.length;
      if (head.length < 16) head = Buffer.concat([head, chunk.subarray(0, 16)]);
      done(size > limit ? tooLarge() : null, chunk);
    },
  });
  try {
    await pipeline(request, meter, createWriteStream(temporary, { flags: "wx", mode: 0o640 }));
    const type = sniff(head);
    if (!type || !type.startsWith(`${family}/`)) throw userError(415, "Nội dung file không đúng loại ảnh hoặc video.");
    const file = `${name}.${EXTENSIONS[type]}`;
    await rename(temporary, join(directory, file));
    return { url: `/uploads/${month}/${file}`, type, size };
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

export function listMedia(limit = 120) {
  const files = [];
  const months = readdirSync(UPLOADS_DIR).filter((name) => /^\d{4}-\d{2}$/.test(name)).sort().reverse();
  for (const month of months) {
    for (const file of readdirSync(join(UPLOADS_DIR, month))) {
      if (!MEDIA_FILE.test(file)) continue;
      const { size, mtimeMs } = statSync(join(UPLOADS_DIR, month, file));
      files.push({ url: `/uploads/${month}/${file}`, size, at: mtimeMs, video: /\.(mp4|webm)$/.test(file) });
    }
    if (files.length >= limit) break;
  }
  return files.sort((a, b) => b.at - a.at).slice(0, limit);
}
