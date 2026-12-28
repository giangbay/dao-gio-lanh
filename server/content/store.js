// Kho nội dung (bài soạn trong trang quản trị, quyết định duyệt, số liệu, lịch nội dung): bảng cms_items, giữ sẵn trong bộ nhớ.
import { execute, many } from "../database.js";
import { now } from "../lib/clock.js";

export const KINDS = ["post", "metric", "review", "plan", "option", "sample", "social"];
const items = Object.fromEntries(KINDS.map((kind) => [kind, new Map()]));

export async function loadStore() {
  for (const kind of KINDS) items[kind].clear();
  for (const row of await many("SELECT kind, id, data, updated FROM cms_items")) {
    items[row.kind]?.set(row.id, { ...JSON.parse(row.data), id: row.id, updated: Number(row.updated) });
  }
}

export const listItems = (kind) => [...items[kind].values()].sort((a, b) => b.updated - a.updated);
export const getItem = (kind, id) => items[kind].get(id) ?? null;

export async function putItem(kind, id, value, updated = now()) {
  const { id: _id, updated: _updated, ...data } = value;
  await execute(
    `INSERT INTO cms_items (kind, id, data, updated) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE data = VALUES(data), updated = VALUES(updated)`,
    [kind, id, JSON.stringify(data), updated],
  );
  const item = { ...data, id, updated };
  items[kind].set(id, item);
  return item;
}

export async function removeItem(kind, id) {
  if (!items[kind].has(id)) return false;
  await execute("DELETE FROM cms_items WHERE kind = ? AND id = ?", [kind, id]);
  return items[kind].delete(id);
}
