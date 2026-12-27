// Đọc và ghi file Google Sheets bằng địa chỉ robot gắn vào máy chủ (deploy/noi-google-sheets.sh).
// Không có khoá nào: máy chủ Google Cloud tự cấp thẻ ra vào ngắn hạn cho robot, chỉ dùng được với Google Sheets.
const SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const isTest = process.env.NODE_ENV === "test";
const fake = isTest ? process.env.TEST_GOOGLE_URL : "";
const METADATA_URL = fake ? `${fake}/metadata` : "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default";
const API_URL = `${fake || "https://sheets.googleapis.com"}/v4/spreadsheets`;
const TIMEOUT_MS = 12_000;

export class SheetError extends Error {}

/** Mã file trong đường dẫn Google Sheets (hoặc chính mã đó), "" khi không đọc được. */
export function sheetIdOf(url) {
  const text = String(url ?? "").trim();
  return /\/d\/([\w-]{20,})/.exec(text)?.[1] ?? (/^[\w-]{20,}$/.test(text) ? text : "");
}

async function askServer(path) {
  const response = await fetch(`${METADATA_URL}/${path}`, { headers: { "Metadata-Flavor": "Google" }, signal: AbortSignal.timeout(3000) });
  if (!response.ok) throw new Error(`Máy chủ trả lời ${response.status}`);
  return response.text();
}

let robotEmail = "";
/** Địa chỉ robot của máy chủ, hoặc "" khi chưa gắn. Đổi robot phải khởi động lại máy, nên tìm thấy rồi thì nhớ luôn. */
export async function findRobot() {
  if (robotEmail || (isTest && !fake)) return robotEmail;
  try {
    if ((await askServer("scopes")).split(/\s+/).includes(SCOPE)) robotEmail = (await askServer("email")).trim();
  } catch {
    // Không chạy trên Google Cloud: coi như chưa nối.
  }
  return robotEmail;
}

let token = { value: "", expires: 0 };
async function accessToken() {
  if (token.expires > Date.now() + 60_000) return token.value;
  const answer = JSON.parse(await askServer("token"));
  token = { value: answer.access_token, expires: Date.now() + (answer.expires_in ?? 3600) * 1000 };
  return token.value;
}

function explain(status, answer, email) {
  const reason = JSON.stringify(answer?.error?.details ?? "") + (answer?.error?.message ?? "");
  if (/SERVICE_DISABLED|has not been used/.test(reason)) return "Google Sheets chưa được bật cho dự án. Bạn chạy lại lệnh nối Google Sheets.";
  if (status === 403) return `Website chưa được mở file. Bạn chia sẻ file cho ${email} với quyền Người chỉnh sửa.`;
  if (status === 404) return "Không thấy file. Bạn kiểm tra lại đường dẫn file Google Sheets.";
  const missingTab = status === 400 && /Unable to parse range: '?([^'!"]+)/.exec(reason)?.[1];
  if (missingTab) return `Không thấy tab "${missingTab}" trong file. Bạn kiểm tra lại có dán đúng file không.`;
  if (status === 400 && /exceeds grid limits/.test(reason)) return "File đã hết dòng. Bạn thêm dòng ở cuối tab rồi web ghi tiếp.";
  if (status === 429) return "Google đang giới hạn số lần đọc. Web sẽ tự thử lại sau một phút.";
  return "Google Sheets đang không phản hồi. Web sẽ tự thử lại.";
}

async function call(path, body) {
  const email = await findRobot();
  if (!email) throw new SheetError("Website chưa có quyền dùng Google Sheets.");
  let response;
  try {
    response = await fetch(`${API_URL}/${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new SheetError("Không gọi được Google Sheets. Web sẽ tự thử lại.");
  }
  const answer = await response.json().catch(() => ({}));
  if (response.ok) return answer;
  if (response.status === 401) token.expires = 0;
  throw new SheetError(explain(response.status, answer, email));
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
