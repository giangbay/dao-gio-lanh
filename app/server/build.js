// Bản dựng nằm trong repo (app/build) để máy chủ nhỏ không phải tự dựng.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { APP_ROOT } from "./paths.js";

export const BUILD_DIR = resolve(process.env.BUILD_DIR ?? resolve(APP_ROOT, "build"));

export async function loadBuild() {
  const template = resolve(BUILD_DIR, "client/index.html");
  const renderer = resolve(BUILD_DIR, "server/entry-server.js");
  if (!existsSync(template) || !existsSync(renderer)) {
    throw new Error(`Chưa có bản dựng trong ${BUILD_DIR}. Chạy \`npm run build\` trước \`npm start\`.`);
  }
  return { template: readFileSync(template, "utf8"), ...(await import(pathToFileURL(renderer))) };
}
