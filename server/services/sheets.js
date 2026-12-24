// Đọc và ghi file Google Sheets bằng tài khoản dịch vụ (một "địa chỉ robot" của Google Cloud).
// Khoá nằm ở DATA_DIR/google-sheets.json, do deploy/noi-google-sheets.sh đặt lên máy chủ; không bao giờ nằm trong repo.
import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DATA_DIR } from "../lib/paths.js";

const SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const fake = process.env.NODE_ENV === "test" ? process.env.TEST_GOOGLE_URL : "";
const TOKEN_URL = fake ? `${fake}/token` : "https://oauth2.googleapis.com/token";
const API_URL = `${fake || "https://sheets.googleapis.com"}/v4/spreadsheets`;
const TIMEOUT_MS = 12_000;

export class SheetError extends Error {}

/** Đọc lại mỗi lần dùng, nên đặt khoá mới lên máy chủ là có hiệu lực ngay, không cần khởi động lại. */
export function readKey() {
  try {
    const key = JSON.parse(readFileSync(resolve(DATA_DIR, "google-sheets.json"), "utf8"));
    return key.client_email && key.private_key ? key : null;
  } catch {
    return null;
  }
}

let token = { value: "", email: "", expires: 0 };
async function accessToken(key) {
  if (token.email === key.client_email && token.expires > Date.now() + 60_000) return token.value;
  const issued = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: key.client_email, scope: SCOPE, aud: "https://oauth2.googleapis.com/token", iat: issued, exp: issued + 3600,
  })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key.private_key, "base64url");
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok || !answer.access_token) throw new SheetError("Google không nhận khoá của website. Bạn chạy lại lệnh nối Google Sheets.");
  token = { value: answer.access_token, email: key.client_email, expires: Date.now() + (answer.expires_in ?? 3600) * 1000 };
  return token.value;
}

function explain(status, answer, key) {
  const reason = JSON.stringify(answer?.error?.details ?? "") + (answer?.error?.message ?? "");
  if (/SERVICE_DISABLED|has not been used/.test(reason)) return "Google Sheets chưa được bật cho dự án. Bạn chạy lại lệnh nối Google Sheets.";
  if (status === 403) return `Website chưa được mở file. Bạn chia sẻ file cho ${key.client_email} với quyền Người chỉnh sửa.`;
  if (status === 404) return "Không thấy file. Bạn kiểm tra lại đường dẫn file Google Sheets.";
  if (status === 429) return "Google đang giới hạn số lần đọc. Web sẽ tự thử lại sau một phút.";
  return "Google Sheets đang không phản hồi. Web sẽ tự thử lại.";
}

async function call(path, body) {
  const key = readKey();
  if (!key) throw new SheetError("Website chưa có quyền dùng Google Sheets.");
  let response;
  try {
    response = await fetch(`${API_URL}/${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${await accessToken(key)}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof SheetError) throw error;
    throw new SheetError("Không gọi được Google Sheets. Web sẽ tự thử lại.");
  }
  const answer = await response.json().catch(() => ({}));
  if (response.ok) return answer;
  if (response.status === 401) token.expires = 0;
  throw new SheetError(explain(response.status, answer, key));
}

const quoted = (tab) => `'${tab.replaceAll("'", "''")}'`;

/** Mọi ô của tab, ngày tháng trả về dạng số thứ tự của Google Sheets. */
export async function readTab(id, tab) {
  const range = encodeURIComponent(`${quoted(tab)}!A1:Z1000`);
  const { values = [] } = await call(`${id}/values/${range}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`);
  return values;
}

const column = (index) => String.fromCharCode(65 + index);
/** cells: [{ row, column, value, isDate }], đếm từ 0. Chữ ghi nguyên văn, để ô bắt đầu bằng dấu = không thành công thức. */
export async function writeCells(id, tab, cells) {
  for (const isDate of [false, true]) {
    const data = cells.filter((cell) => Boolean(cell.isDate) === isDate)
      .map((cell) => ({ range: `${quoted(tab)}!${column(cell.column)}${cell.row + 1}`, values: [[cell.value]] }));
    if (data.length > 0) await call(`${id}/values:batchUpdate`, { valueInputOption: isDate ? "USER_ENTERED" : "RAW", data });
  }
}

/** Dòng mới lấy kiểu chữ, màu và danh sách chọn của dòng mẫu. */
export async function copyRowStyle(id, tab, from, to, count) {
  const { sheets = [] } = await call(`${id}?fields=sheets.properties(sheetId,title)`);
  const sheetId = sheets.find(({ properties }) => properties.title === tab)?.properties.sheetId;
  if (sheetId === undefined) return;
  const area = (start, rows) => ({ sheetId, startRowIndex: start, endRowIndex: start + rows, startColumnIndex: 0, endColumnIndex: 26 });
  await call(`${id}:batchUpdate`, {
    requests: ["PASTE_FORMAT", "PASTE_DATA_VALIDATION"].map((pasteType) => ({
      copyPaste: { source: area(from, 1), destination: area(to, count), pasteType },
    })),
  });
}
