// Mỗi 5 phút ghi số tổng của quán vào file Google Sheets riêng "Số quán", để nơi khác (app Văn phòng 448) đọc lại.
// Chỉ ghi số tổng: không tên, số điện thoại, ghi chú hay mã đơn. Kho mã công khai nên mã file chỉ nằm trong bảng settings.
import { shiftVietnamDate, vietnamDate, vietnamDateTime, now } from "../lib/clock.js";
import { userError } from "../lib/http.js";
import { getSetting, setSetting } from "./settings.js";
import { findRobot, readTab, sheetIdOf, SheetError, writeCells } from "./sheets.js";
import { dayNumbers, topItems } from "./shopNumbers.js";

const POLL_MS = Number(process.env.SHOP_SHEET_POLL_MS) || 5 * 60_000;
const DAYS_TAB = "Số ngày";
const DAYS_HEADER = ["Ngày", "Đơn", "Doanh thu", "Trung bình một đơn", "Đơn huỷ", "Khách vào web", "Cập nhật lúc"];
const TOP_TAB = "Món bán chạy";
const TOP_HEADER = ["Hạng", "Món", "Số phần", "Cập nhật lúc"];
/** Dòng 2 của tab Số ngày là ngày này, mỗi ngày sau xuống một dòng. Đổi mốc này là lệch cả file. */
const FIRST_DAY = "2026-12-21";
const RECENT_DAYS = 7;
const TOP_DAYS = 30;
const TOP_COUNT = 5;

const DAY = 86_400_000;
/** Google Sheets lưu ngày giờ là số ngày tính từ 30/12/1899; ô đã định dạng sẵn nên hiện ra đúng ngày giờ. */
const serial = (local) => Date.parse(`${local.length > 10 ? local : `${local}T00:00`}:00Z`) / DAY + 25_569;
const rowOf = (date) => Math.round((Date.parse(date) - Date.parse(FIRST_DAY)) / DAY) + 1; // đếm từ 0, dòng 0 là tiêu đề
const spoken = (date) => date.split("-").reverse().join("/");
const plain = (value) => String(value ?? "").normalize("NFC").replace(/\s+/g, " ").trim();

function checkHeader(values, tab, header) {
  const wrong = header.findIndex((name, index) => !plain(values[0]?.[index]).startsWith(name));
  if (wrong >= 0) throw new SheetError(`Tab "${tab}" không có cột "${header[wrong]}" ở đúng chỗ. Web dừng ghi để không đè nhầm.`);
}

/** 7 ngày gần nhất, cộng các ngày trước đó còn trống trong file (lúc mới nối, hoặc sau khi mất nối lâu). */
function daysToWrite(values, today) {
  const recent = shiftVietnamDate(today, 1 - RECENT_DAYS);
  const days = [];
  for (let date = FIRST_DAY; date <= today; date = shiftVietnamDate(date, 1)) {
    const written = values[rowOf(date)]?.[0] ?? "";
    if (written !== "" && written !== serial(date)) {
      throw new SheetError(`Tab "${DAYS_TAB}", dòng ${rowOf(date) + 1} phải là ngày ${spoken(date)} nhưng đang ghi khác. Web dừng ghi để không đè nhầm.`);
    }
    if (date >= recent || written === "") days.push(date);
  }
  return days;
}

const cellsOf = (row, line) => line.map((value, column) => ({ row, column, value }));

async function write(id) {
  const [daysNow, topNow] = [await readTab(id, DAYS_TAB), await readTab(id, TOP_TAB)];
  checkHeader(daysNow, DAYS_TAB, DAYS_HEADER);
  checkHeader(topNow, TOP_TAB, TOP_HEADER);

  const today = vietnamDate();
  const dates = daysToWrite(daysNow, today);
  const top = await topItems(shiftVietnamDate(today, 1 - TOP_DAYS), TOP_COUNT);
  const cells = [];
  for (const date of dates) {
    const { orders, revenue, average, cancelled, visitors } = await dayNumbers(date);
    cells.push(...cellsOf(rowOf(date), [serial(date), orders, revenue, average, cancelled, visitors]));
  }
  const updated = serial(vietnamDateTime());
  cells.push(...dates.map((date) => ({ row: rowOf(date), column: DAYS_HEADER.length - 1, value: updated })));
  await writeCells(id, DAYS_TAB, cells);
  await writeCells(id, TOP_TAB, Array.from({ length: TOP_COUNT }, (_, index) =>
    cellsOf(index + 1, top[index] ? [index + 1, top[index].name, top[index].quantity, updated] : ["", "", "", ""])).flat());
}

// ---------- Nối với file ----------
const state = { error: "" };
const savedFile = () => getSetting("shop-sheet", {});

let running = null;
/** Ghi một lượt. Không bao giờ ném lỗi ra ngoài: Google hỏng thì chỉ trang quản trị báo, việc nhận đơn không liên quan. */
export function syncShopSheet() {
  running ??= (async () => {
    const { id } = await savedFile();
    if (!id) {
      state.error = "";
      return;
    }
    await write(id);
    await setSetting("shop-sheet-synced", now());
    state.error = "";
  })()
    .catch((error) => {
      state.error = error instanceof SheetError ? error.message : "Web chưa ghi được số vào file. Web sẽ tự thử lại sau 5 phút.";
      if (!(error instanceof SheetError)) console.error("Ghi số quán vào Google Sheets gặp lỗi.", error.message);
    })
    .finally(() => { running = null; });
  return running;
}

export const shopSheetError = () => state.error;

/** Trạng thái nối, và chính những con số web đang ghi, để đối chiếu với file. */
export async function shopSheetReport() {
  const { id = "" } = await savedFile();
  const today = vietnamDate();
  const from = shiftVietnamDate(today, 1 - RECENT_DAYS);
  const [email, syncedAt, top, ...days] = await Promise.all([
    findRobot(),
    getSetting("shop-sheet-synced", 0),
    topItems(shiftVietnamDate(today, 1 - TOP_DAYS), TOP_COUNT),
    ...Array.from({ length: RECENT_DAYS }, (_, index) => dayNumbers(shiftVietnamDate(from, index))),
  ]);
  return {
    now: now(),
    url: id && `https://docs.google.com/spreadsheets/d/${id}/edit`,
    connected: Boolean(id && email && syncedAt && !state.error),
    email,
    error: state.error,
    syncedAt: id ? syncedAt : 0,
    days,
    top: top.map(({ name, quantity }) => ({ name, quantity })),
  };
}

/** Dán đường dẫn để nối, để trống là ngắt. */
export async function connectShopSheet(url) {
  const id = sheetIdOf(url);
  if (!id && String(url ?? "").trim()) throw userError(400, "Đường dẫn chưa đúng. Bạn mở file Google Sheets rồi chép địa chỉ trên thanh trình duyệt.");
  await running; // lượt đang ghi vào file cũ xong đã
  await setSetting("shop-sheet", { id });
  await setSetting("shop-sheet-synced", 0);
  await syncShopSheet();
}

export function startShopSheetClock() {
  // Không ghi ngay lúc khởi động: bản mới chạy thử vài giây cạnh bản đang chạy. Nếu hai bản cùng ghi thì cũng chỉ đè đúng ô đó.
  const timer = setInterval(syncShopSheet, POLL_MS);
  timer.unref();
  return () => clearInterval(timer);
}
