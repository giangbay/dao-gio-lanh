// Bàn của quán và mã QR dán trên bàn. Mỗi bàn một mã ngẫu nhiên, để chỉ người đang ở quán mới gọi món theo bàn.
import { randomInt } from "node:crypto";
import { userError } from "../lib/http.js";
import { getSetting, setSetting } from "./settings.js";

const KEY = "tables";
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const newCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

export const listTables = () => getSetting(KEY, []);
export const findTable = async (code) => (await listTables()).find((table) => table.code === code) ?? null;

/** Lưu danh sách tên bàn. Bàn còn tên cũ thì giữ mã, nên mã đã in không phải in lại. */
export async function saveTables(names) {
  if (!Array.isArray(names) || names.length > 80) throw userError(400, "Danh sách bàn không hợp lệ.");
  const cleaned = names.map((name) => (typeof name === "string" ? name.trim().replace(/\s+/g, " ") : ""));
  if (cleaned.some((name) => !name || name.length > 20)) throw userError(400, "Tên bàn cần có từ 1 đến 20 ký tự.");
  if (new Set(cleaned.map((name) => name.toLowerCase())).size !== cleaned.length) throw userError(400, "Có hai bàn trùng tên.");
  const codes = new Map((await listTables()).map(({ name, code }) => [name, code]));
  const tables = cleaned.map((name) => ({ name, code: codes.get(name) ?? newCode() }));
  await setSetting(KEY, tables);
  return tables;
}

export async function renewTable(name) {
  const tables = await listTables();
  const table = tables.find((entry) => entry.name === name);
  if (!table) throw userError(404, "Không tìm thấy bàn này.");
  table.code = newCode();
  await setSetting(KEY, tables);
  return tables;
}
