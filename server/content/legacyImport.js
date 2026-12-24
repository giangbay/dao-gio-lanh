// Mang dữ liệu của website cũ (SQLite game.db, hoặc cms.json) sang MySQL. Chỉ đọc bản sao, không đụng file gốc.
// Chạy mỗi lần khởi động nhưng chỉ làm việc khi file gốc thay đổi, nên có thể quay về bản cũ rồi chuyển lại.
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { vietnamDate } from "../lib/clock.js";
import { execute, one } from "../database.js";
import { DATA_DIR } from "../lib/paths.js";
import { getSetting, setSetting } from "../services/settings.js";
import { getItem, KINDS, putItem } from "./store.js";
import { integer, text } from "./text.js";

const signatureOf = (files) =>
  files.filter(existsSync).map((file) => {
    const { mtimeMs, size } = statSync(file);
    return `${mtimeMs}:${size}`;
  }).join("|");

function readSqlite(file) {
  const directory = mkdtempSync(join(tmpdir(), "nhap-du-lieu-cu-"));
  try {
    const copy = join(directory, "game.db");
    for (const suffix of ["", "-wal"]) if (existsSync(file + suffix)) copyFileSync(file + suffix, copy + suffix);
    const db = new DatabaseSync(copy);
    try {
      const hasCms = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'cms'").get();
      return hasCms
        ? db.prepare("SELECT kind, id, data, updated FROM cms").all().map((row) => ({ ...row, data: JSON.parse(row.data) }))
        : [];
    } finally {
      db.close();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function readJson(file) {
  const all = JSON.parse(readFileSync(file, "utf8"));
  return Object.entries(all).flatMap(([kind, list]) =>
    list.map(({ id, updated, ...data }) => ({ kind, id, updated: updated ?? 0, data })));
}

// Website cũ không tự đăng bài "đã hẹn"; bài quá hẹn về lại bản nháp để không bất ngờ hiện ra.
const importedValue = (kind, data) =>
  kind === "post" && data.platform === "web" && data.status === "scheduled" && !(data.publishAt > vietnamDate())
    ? { ...data, status: "draft" }
    : data;

async function importProduct(id, product) {
  const imported = await getSetting("legacy_products", []);
  if (imported.includes(id)) return;
  let name = text(product.name, 100);
  if (name) {
    // Tên món là duy nhất trong bảng menu.
    if (await one("SELECT id FROM menu_items WHERE name = ?", [name])) name = `${name} (sản phẩm cũ)`;
    const { position } = await one("SELECT COALESCE(MAX(sort_order), 0) + 1 AS position FROM menu_items");
    // Để ẩn cho tới khi chủ quán xem lại: sản phẩm cũ chưa từng hiện trên website.
    await execute(
      `INSERT INTO menu_items (name, category, description, introduction, price, image, image_alt, gallery_images, status, sort_order)
       VALUES (?, 'drinkware', ?, '', ?, '', ?, '[]', 'hidden', ?)`,
      [name, text(product.description, 500), integer(product.price, 0, 1e9), name, position],
    );
  }
  await setSetting("legacy_products", [...imported, id]);
}

export async function importLegacy() {
  const database = join(DATA_DIR, "game.db");
  const json = join(DATA_DIR, "cms.json");
  const source = existsSync(database) ? database : existsSync(json) ? json : null;
  if (!source) return;
  const signature = signatureOf([source, `${source}-wal`]);
  if ((await getSetting("legacy_import", null))?.signature === signature) return;

  let rows;
  try {
    rows = source === database ? readSqlite(database) : readJson(json);
  } catch (error) {
    throw new Error(`Không đọc được dữ liệu cũ trong ${source}: ${error.message}`, { cause: error });
  }
  const counts = {};
  for (const { kind, id, data, updated } of rows) {
    if (kind === "product") {
      await importProduct(id, data);
    } else if (KINDS.includes(kind) && Number(updated) > (getItem(kind, id)?.updated ?? -1)) {
      await putItem(kind, id, importedValue(kind, data), Number(updated));
    } else {
      continue;
    }
    counts[kind] = (counts[kind] ?? 0) + 1;
  }
  await setSetting("legacy_import", { signature, counts });
  console.log("Đã nhập dữ liệu của website cũ:", JSON.stringify(counts));
}
