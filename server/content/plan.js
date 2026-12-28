// Lịch nội dung: mỗi dòng của file Google Sheets "Lịch nội dung & Kho bài nháp" là một bài dự kiến.
// File là bản gốc. Web giữ bản sao trong cms_items (kind "plan") để vẫn chạy khi mất kết nối, kèm `base` là giá trị
// hai bên cùng thấy lần gần nhất: ô nào khác base ở bên nào thì bên đó vừa sửa. Cả hai cùng sửa một ô thì theo file.
import { now, shiftVietnamDate, vietnamDate, vietnamMinutes } from "../lib/clock.js";
import { userError } from "../lib/http.js";
import { getSetting, setSetting } from "../services/settings.js";
import { copyRowStyle, findRobot, readTab, SheetError, sheetIdOf, writeCells } from "../services/sheets.js";
import { repoPosts } from "./repoPosts.js";
import { getItem, listItems, putItem } from "./store.js";
import { isDate, text } from "./text.js";

export const PLAN_STATUSES = ["Ý tưởng", "Đang viết nháp", "Chờ duyệt", "Đã duyệt", "Đã đăng"];
const [IDEA, WRITING, WAITING, APPROVED, PUBLISHED] = PLAN_STATUSES;
export { APPROVED, PUBLISHED, WAITING, WRITING };
const TAB = "Lịch nội dung";
/** Giờ lên web của bài thứ nhất, thứ hai, thứ ba trong một ngày. Từ bài thứ tư thì lên cùng giờ bài chiều. */
export const SLOTS = ["07:00", "11:00", "17:00"];
const SITE = "https://cafe448.com";
export const PLAN_CODE = /^C448-\d{3,5}$/;

// Tên cột trong file: chỉ cần khớp phần đầu, để đổi thứ tự hay thêm chữ vào tên cột vẫn đọc được.
const COLUMNS = {
  code: "mã bài", date: "ngày", group: "nhóm", title: "tiêu đề", keyword: "từ khóa", status: "trạng thái",
  summary: "tóm tắt", image: "gợi ý ảnh", link: "link",
};
const LONGEST = { group: 80, title: 200, keyword: 200, status: 40, summary: 4000, image: 1000, link: 1000 };
const FIELDS = ["date", ...Object.keys(LONGEST)];

const plain = (value) => String(value ?? "").normalize("NFC").trim().toLowerCase().replaceAll("khoá", "khóa");
const DAY = 86_400_000;
function readDate(value) {
  if (typeof value === "number") return new Date(Math.round(value - 25_569) * DAY).toISOString().slice(0, 10);
  const raw = String(value ?? "").trim();
  if (isDate(raw)) return raw;
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(raw);
  const date = local ? `${local[3]}-${local[2].padStart(2, "0")}-${local[1].padStart(2, "0")}` : "";
  return isDate(date) ? date : "";
}
const clean = (field, value) =>
  field === "date" ? readDate(value) : text(typeof value === "string" ? value.normalize("NFC") : String(value ?? ""), LONGEST[field]);

export const planRow = (code) => {
  const row = code ? getItem("plan", code) : null;
  return row && !row.hidden ? row : null;
};
const rows = () => listItems("plan").filter((row) => !row.hidden);
const draftOf = (code) => repoPosts().find((post) => post.plan === code) ?? null;
/** Bài trong cùng một ngày xếp theo mã. Dòng mới là ý tưởng, chưa có bản nháp thì không giữ chỗ. */
export function releaseTime(row) {
  const place = rows().filter((other) => other.date === row.date && other.code < row.code && (other.status === PUBLISHED || draftOf(other.code))).length;
  return SLOTS[Math.min(place, SLOTS.length - 1)];
}
function isReleased(row) {
  const today = vietnamDate();
  if (!row.date || row.date !== today) return Boolean(row.date) && row.date < today;
  const [hour, minute] = releaseTime(row).split(":").map(Number);
  return vietnamMinutes() >= hour * 60 + minute;
}
/** Giang chọn ngày 25/12/2026: bài có bản nháp tự lên đúng ngày, không cần duyệt. Bật lại bước duyệt bằng công tắc ở /admin/posts. */
export const needsApproval = () => getItem("option", "plan")?.approval ?? process.env.PLAN_APPROVAL === "1";
/** Bài của kế hoạch chỉ hiện trên web khi ở trạng thái "Đã duyệt" và tới giờ đăng. "Đang viết nháp" là đang giữ lại. */
export const isPlanLive = (row) => Boolean(row) && (row.status === PUBLISHED || (row.status === APPROVED && isReleased(row)));

const nextCode = (taken) => {
  const highest = Math.max(0, ...taken.map((code) => Number(/(\d+)$/.exec(code)?.[1] ?? 0)));
  return `C448-${String(highest + 1).padStart(3, "0")}`;
};

async function save(code, values) {
  const old = getItem("plan", code) ?? { status: IDEA };
  return putItem("plan", code, { ...old, ...values, code });
}

/** Bản nháp trong repo mà lịch chưa có dòng nào (chưa nối file) thì tự có dòng, ghi là chờ duyệt. */
async function adoptDrafts() {
  for (const post of repoPosts()) {
    if (!post.plan || getItem("plan", post.plan)) continue;
    const first = {
      date: post.date, title: post.title, group: post.tag, keyword: post.keywords.split(",")[0].trim(),
      status: WAITING, summary: post.description, image: "", link: "",
    };
    // `first` để lúc nối file lần đầu biết ô nào chủ quán đã sửa trên web, ví dụ đã duyệt.
    await save(post.plan, { ...first, first });
  }
}

/** Không cần duyệt thì bài nào có bản nháp và đang chờ duyệt được chuyển luôn sang "Đã duyệt", ở web lẫn trong file. */
async function approveAll() {
  if (needsApproval()) return 0;
  const waiting = rows().filter((row) => row.status === WAITING && draftOf(row.code));
  for (const row of waiting) {
    // Chưa nối file: web tự đổi chứ không phải chủ quán đổi, nên lúc nối, trạng thái trong file vẫn được ưu tiên.
    await save(row.code, { status: APPROVED, ...(row.first && { first: { ...row.first, status: APPROVED } }) });
  }
  return waiting.length;
}

/** Tới giờ đăng: bài đã duyệt chuyển thành "Đã đăng" và có link trong file. */
async function markPublished() {
  let count = 0;
  for (const row of rows()) {
    if (row.status !== APPROVED || !isReleased(row)) continue;
    const draft = draftOf(row.code);
    if (!draft) continue;
    const url = `${SITE}/blog/${draft.slug}`;
    const link = (row.link ?? "").includes(url) ? row.link : [url, row.link].filter(Boolean).join("\n");
    await save(row.code, { status: PUBLISHED, link });
    count += 1;
  }
  return count;
}

// ---------- Nối với file ----------
const state = { syncedAt: 0, error: "", problems: [] };
const sheetId = async () => (await getSetting("plan-sheet", {})).id || process.env.PLAN_SHEET_ID || "";

function locate(values) {
  const header = values.findIndex((cells, index) => index < 12 && cells.some((cell) => plain(cell) === COLUMNS.code));
  if (header < 0) throw new SheetError(`Không thấy cột "Mã bài" ở tab "${TAB}".`);
  const at = {};
  for (const [field, name] of Object.entries(COLUMNS)) {
    at[field] = values[header].findIndex((cell) => plain(cell).startsWith(name));
    if (at[field] < 0) throw new SheetError(`Không thấy cột "${name}" ở tab "${TAB}".`);
  }
  return { header, at };
}

async function synchronise() {
  const id = await sheetId();
  if (!id || !(await findRobot())) return;
  const values = await readTab(id, TAB);
  const { header, at } = locate(values);
  const problems = [];
  const cells = [];
  const found = new Map();
  const taken = [...listItems("plan").map((row) => row.id), ...values.map((line) => String(line[at.code] ?? "").trim())].filter((code) => PLAN_CODE.test(code));

  for (let row = header + 1; row < values.length; row += 1) {
    const line = values[row];
    const theirs = Object.fromEntries(FIELDS.map((field) => [field, clean(field, line[at[field]])]));
    let code = String(line[at.code] ?? "").trim().toUpperCase();
    if (!code && !theirs.title) continue;
    if (!code) {
      code = nextCode(taken);
      taken.push(code);
      cells.push({ row, column: at.code, value: code });
    }
    if (!PLAN_CODE.test(code)) { problems.push(`Dòng ${row + 1}: mã "${code.slice(0, 20)}" không đúng dạng C448-001.`); continue; }
    if (found.has(code)) { problems.push(`Dòng ${row + 1}: mã ${code} bị trùng.`); continue; }
    if (line[at.date] && !theirs.date) problems.push(`Dòng ${row + 1}: không đọc được ngày.`);
    theirs.status ||= IDEA;
    if (!PLAN_STATUSES.includes(theirs.status)) problems.push(`Dòng ${row + 1}: trạng thái "${theirs.status}" không có trong danh sách.`);
    found.set(code, { row, theirs });
  }

  // File trống hoặc vừa bị xoá sạch thì không xoá theo.
  const known = listItems("plan").filter((row) => row.base && !row.hidden);
  if (found.size === 0 && known.length > 0) throw new SheetError(`Tab "${TAB}" đang trống nên web giữ lịch cũ.`);

  const settled = []; // [mã, giá trị sau khi gộp, giá trị của web lúc gộp]
  for (const [code, { row, theirs }] of found) {
    const ours = getItem("plan", code);
    const base = ours?.base;
    const merged = {};
    for (const field of FIELDS) {
      const mine = ours?.[field] ?? "";
      const start = base ?? ours?.first;
      const weChanged = start ? mine !== (start[field] ?? "") : Boolean(mine && !theirs[field]);
      const theyChanged = base ? theirs[field] !== (base[field] ?? "") : !weChanged;
      merged[field] = theyChanged || !weChanged ? theirs[field] : mine;
      // Lần nối đầu: ô link giữ cả link bài mới của web lẫn link nguồn đang có trong file.
      if (field === "link" && !base && weChanged && theirs.link) merged.link = theirs.link.includes(mine) ? theirs.link : `${mine}\n${theirs.link}`;
      if (merged[field] !== theirs[field]) cells.push({ row, column: at[field], value: merged[field], isDate: field === "date" });
    }
    settled.push([code, merged, ours]);
  }

  const fresh = listItems("plan").filter((row) => !row.base && !row.hidden && !found.has(row.id)).sort((a, b) => a.id.localeCompare(b.id));
  const end = Math.max(header, ...[...found.values()].map(({ row }) => row)) + 1;
  fresh.forEach((item, index) => {
    const line = { code: item.id, ...Object.fromEntries(FIELDS.map((field) => [field, item[field] ?? ""])) };
    for (const [field, value] of Object.entries(line)) if (value) cells.push({ row: end + index, column: at[field], value, isDate: field === "date" });
    settled.push([item.id, Object.fromEntries(FIELDS.map((field) => [field, line[field]])), item]);
  });
  if (fresh.length > 0 && found.size > 0) await copyRowStyle(id, TAB, end - 1, end, fresh.length);
  if (cells.length > 0) await writeCells(id, TAB, cells);

  for (const [code, merged, seen] of settled) {
    const ours = getItem("plan", code);
    const same = ours && !ours.hidden && ours.base && FIELDS.every((field) => (ours[field] ?? "") === merged[field] && (ours.base[field] ?? "") === merged[field]);
    if (same) continue;
    // Ô vừa được sửa trên web trong lúc chờ Google thì giữ, lượt sau sẽ ghi vào file.
    const later = Object.fromEntries(FIELDS.filter((field) => ours && (ours[field] ?? "") !== (seen?.[field] ?? "")).map((field) => [field, ours[field]]));
    await save(code, { ...merged, ...later, base: merged, first: undefined, hidden: false });
  }
  for (const row of known) {
    // Xoá dòng trong file thì ẩn khỏi lịch. Bài đã đăng vẫn ở trên web.
    if (!found.has(row.id) && row.status !== PUBLISHED) await save(row.id, { hidden: true });
  }
  state.problems = problems;
}

let running = null;
async function readAndWriteSheet() {
  try {
    await synchronise();
    Object.assign(state, { syncedAt: now(), error: "" });
  } catch (error) {
    if (!(error instanceof SheetError)) throw error;
    state.error = error.message;
  }
}
async function run() {
  await adoptDrafts();
  // Đọc file trước rồi mới đăng, để bài vừa được giữ lại trong file không kịp lên web. Google hỏng thì vẫn đăng theo bản sao.
  await readAndWriteSheet();
  const changed = (await approveAll()) + (await markPublished());
  if (changed > 0 && !state.error) await readAndWriteSheet();
}
/** Mỗi lúc chỉ một lượt. Gọi giữa chừng thì chạy thêm một lượt sau đó, để thay đổi vừa lưu chắc chắn được ghi. */
export async function syncPlan() {
  const before = running;
  const turn = (async () => {
    if (before) await before.catch(() => {});
    await run();
  })();
  running = turn;
  try {
    await turn;
  } finally {
    if (running === turn) running = null;
  }
}

// ---------- Trang quản trị ----------
export async function planConnection() {
  const email = await findRobot();
  const id = await sheetId();
  return {
    connected: Boolean(email && id && !state.error && state.syncedAt),
    email,
    url: id ? `https://docs.google.com/spreadsheets/d/${id}/edit` : "",
    syncedAt: state.syncedAt,
    error: email && id ? state.error : "",
    problems: state.problems,
  };
}

export async function planBoard({ describe }) {
  // Google chậm thì trả lịch đang có, lượt tải sau sẽ mới.
  if (now() - state.syncedAt > 10_000) await Promise.race([syncPlan(), new Promise((done) => { setTimeout(done, 3000).unref(); })]);
  const items = rows()
    .map(({ base, first, hidden, id, updated, ...row }) => ({ ...row, time: row.date ? releaseTime(row) : "", live: isPlanLive(row), draft: describe(draftOf(row.code)) }))
    .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || a.code.localeCompare(b.code));
  return { now: now(), approval: needsApproval(), goal: planGoal(), connection: await planConnection(), statuses: PLAN_STATUSES, today: vietnamDate(), items };
}

function findRow(code) {
  const row = planRow(code);
  if (!row) throw userError(404, "Không thấy bài này trong lịch. Bạn tải lại trang nhé.");
  return row;
}

function readChanges(body) {
  const changes = {};
  for (const field of FIELDS) if (body?.[field] !== undefined) changes[field] = clean(field, body[field]);
  if (changes.title === "") throw userError(400, "Bài cần có tiêu đề.");
  if (body?.date && !changes.date) throw userError(400, "Ngày đăng chưa đúng.");
  if (changes.status !== undefined && !PLAN_STATUSES.includes(changes.status)) throw userError(400, "Trạng thái không hợp lệ.");
  return changes;
}

export async function updatePlan(code, body) {
  findRow(code);
  await save(code, readChanges(body));
  await syncPlan();
}

export async function addPlan(body) {
  const changes = readChanges(body);
  if (!changes.title) throw userError(400, "Bài cần có tiêu đề.");
  await syncPlan(); // lấy mã mới nhất trong file trước khi đặt mã
  const code = nextCode(listItems("plan").map((row) => row.id));
  await save(code, { group: "", keyword: "", summary: "", image: "", link: "", date: "", status: IDEA, ...changes });
  await syncPlan();
  return code;
}

/** Kéo bài sang ngày khác. Ngày đó đã đủ bài theo mục tiêu thì đổi chỗ với bài chưa đăng xếp cuối ngày đó. */
export async function movePlan(code, date) {
  const row = findRow(code);
  if (!isDate(date)) throw userError(400, "Ngày đăng chưa đúng.");
  if (row.status === PUBLISHED) throw userError(409, "Bài đã đăng thì không đổi ngày được.");
  const there = rows().filter((entry) => entry.date === date && entry.code !== code).sort((a, b) => a.code.localeCompare(b.code));
  const other = there.filter((entry) => entry.status !== PUBLISHED).at(-1);
  if (other && row.date && there.length >= Math.ceil(planGoal().perWeek / 7)) await save(other.code, { date: row.date });
  await save(code, { date });
  await syncPlan();
}

/** Duyệt (hay bỏ duyệt) một hoặc nhiều bài. Bài chưa có bản nháp thì bỏ qua, để không duyệt nhầm bài trống. */
export async function approvePlan(codes, undo = false) {
  const chosen = [...new Set(Array.isArray(codes) ? codes.map(String) : [])].slice(0, 100).map(planRow).filter(Boolean);
  const from = undo ? [APPROVED, PUBLISHED] : [WAITING];
  const ready = chosen.filter((row) => from.includes(row.status) && draftOf(row.code));
  for (const row of ready) await save(row.code, { status: undo ? WAITING : APPROVED });
  if (ready.length > 0) await syncPlan();
  return ready.map((row) => row.code);
}

/** Mục tiêu của kỳ kế hoạch. Mặc định theo điều Giang chốt ngày 29/12/2026: mỗi ngày ba bài, viết trước 5 ngày. */
const GOAL = { start: "2026-12-30", weeks: 4, perWeek: 21, stock: 5 };
export const planGoal = () => {
  const { start, weeks, perWeek, stock } = { ...GOAL, ...getItem("option", "goal") };
  return { start, weeks, perWeek, stock };
};
export async function setGoal(body) {
  const start = String(body?.start ?? "");
  if (!isDate(start)) throw userError(400, "Bạn chọn ngày bắt đầu nhé.");
  const read = (field, least, most, name) => {
    const value = Number(body?.[field]);
    if (!Number.isInteger(value) || value < least || value > most) throw userError(400, `${name} nằm trong khoảng ${least} đến ${most}.`);
    return value;
  };
  await putItem("option", "goal", {
    start,
    weeks: read("weeks", 1, 8, "Số tuần"),
    perWeek: read("perWeek", 1, 21, "Số bài mỗi tuần"),
    stock: read("stock", 3, 30, "Số ngày viết trước"),
  });
}

/** Bật hay tắt bước duyệt. Bài đã duyệt trước đó giữ nguyên. */
export async function setApproval(on) {
  await putItem("option", "plan", { approval: on === true });
  await syncPlan();
}

export async function connectSheet(url) {
  const id = sheetIdOf(url);
  if (!id) throw userError(400, "Đường dẫn chưa đúng. Bạn mở file Google Sheets rồi chép địa chỉ trên thanh trình duyệt.");
  await setSetting("plan-sheet", { id });
  await syncPlan();
}

/** Bài của ngày mai chưa duyệt, để nhắc chủ quán từ 18:00 hôm nay. Không cần duyệt thì không nhắc. */
export function unapprovedTomorrow() {
  if (!needsApproval()) return [];
  const tomorrow = shiftVietnamDate(vietnamDate(), 1);
  return rows().filter((row) => row.date === tomorrow && ![APPROVED, PUBLISHED].includes(row.status));
}
