import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const APP_ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
export const CONTENT_DIR = resolve(APP_ROOT, "content"); // bài viết, thông tin quán, lịch trình
// Dữ liệu do người dùng tạo ra nằm ngoài mã nguồn để cập nhật mã không đụng tới.
export const DATA_DIR = resolve(process.env.DATA_DIR || resolve(APP_ROOT, "data"));
export const UPLOADS_DIR = resolve(DATA_DIR, "uploads");
export const ASSETS_DIR = resolve(DATA_DIR, "web-assets");

mkdirSync(UPLOADS_DIR, { recursive: true });
