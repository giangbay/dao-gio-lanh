// Bài được ưa chuộng: bài mẫu ngoài thị trường, số liệu bài của quán, và công thức mỗi tuần cho đội nội dung.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { shiftVietnamDate, vietnamDate } from "../lib/clock.js";
import { userError } from "../lib/http.js";
import { CONTENT_DIR } from "../lib/paths.js";
import { getItem, listItems, putItem, removeItem } from "./store.js";
import { integer, isDate, newId, oneOf, text } from "./text.js";
import { CHOICES, compare, layOut, PARTS, quotas } from "./trendMath.js";

const market = JSON.parse(readFileSync(resolve(CONTENT_DIR, "seo/bai-duoc-ua-chuong.json"), "utf8"));
const FORMS = market.dang.map(({ ma }) => ma);
const CHANNELS = ["facebook", "google"];
const DAY = 86_400_000;
const LONGEST_LIST = 300;

const choices = () => getItem("option", "trends")?.choices ?? {};
const ownPosts = () => listItems("social").sort((a, b) => `${b.ngay} ${b.gio}`.localeCompare(`${a.ngay} ${a.gio}`));
const mondayOf = (date) => shiftVietnamDate(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

/** Google không cho biết số người thấy từng bài, nên chỉ học từ bài Facebook đã đăng hơn một ngày. */
function learnFrom(today) {
  const from = shiftVietnamDate(today, -60);
  return ownPosts().filter((post) => post.kenh === "facebook" && post.ngay < today && post.ngay >= from);
}

function formula() {
  const today = vietnamDate();
  const posts = learnFrom(today);
  const byForm = compare(posts.filter(({ dang }) => dang), ({ dang }) => dang);
  const shares = quotas(market.dang, byForm, choices());
  const monday = mondayOf(today);
  return { today, posts, byForm, shares, week: layOut(shares, Math.round(Date.parse(monday) / DAY / 7)).map((forms, index) => ({ ngay: shiftVietnamDate(monday, index), dang: forms })) };
}

const samples = () => [
  ...listItems("sample").map(({ updated, ...sample }) => ({ ...sample, cuaQuan: true })),
  ...market.mau.map((sample, index) => ({ ...sample, id: `mau-${index}`, link: market.nguon[sample.nguon].link })),
];

export function trendBoard() {
  const { today, posts, byForm, shares, week } = formula();
  const mine = choices();
  return {
    today,
    capNhat: market.capNhat,
    nguon: market.nguon,
    bangChung: market.bangChung,
    dang: market.dang.map((form) => ({ ...form, quan: byForm.get(form.ma) ?? null, bai: shares.get(form.ma), chon: mine[form.ma] ?? "vua" })),
    tuan: week,
    mau: samples(),
    baiCuaQuan: ownPosts().filter(({ ngay }) => ngay >= shiftVietnamDate(today, -30)).map(({ updated, ...post }) => post),
    buoi: Object.fromEntries(compare(posts, ({ buoi }) => buoi)),
    nhanLuc: Math.max(0, ...listItems("social").map(({ updated }) => updated)),
  };
}

export async function chooseForm(body) {
  const form = oneOf(body?.dang, FORMS, "");
  const choice = oneOf(body?.chon, CHOICES, "");
  if (!form || !choice) throw userError(400, "Lựa chọn chưa đúng. Bạn tải lại trang nhé.");
  const next = { ...choices(), [form]: choice };
  if (FORMS.every((name) => next[name] === "nghi")) throw userError(400, "Cần giữ lại ít nhất một dạng bài.");
  await putItem("option", "trends", { choices: next });
}

const httpsLink = (value) => {
  try {
    const url = new URL(text(value, 500));
    return url.protocol === "https:" ? url.href : "";
  } catch { return ""; }
};

export async function addSample(body) {
  const link = httpsLink(body?.link);
  const words = text(body?.chu, 1000);
  if (!link) throw userError(400, "Bạn dán đường dẫn của bài đăng, bắt đầu bằng https://");
  if (!words) throw userError(400, "Bạn ghi vài chữ về nội dung bài, để đội biết bài nói gì.");
  await putItem("sample", newId(), {
    link,
    chu: words,
    trang: text(body?.trang, 80) || new URL(link).hostname.replace(/^www\./, ""),
    dang: oneOf(body?.dang, FORMS, FORMS[0]),
    so: text(body?.so, 120),
    tuongTac: 0,
    viSao: text(body?.viSao, 500),
    apDung: "",
  });
}
export async function removeSample(id) {
  if (!(await removeItem("sample", id))) throw userError(404, "Không thấy bài mẫu này.");
}

/** Đội nội dung gửi số liệu từng bài đọc được trên Buffer. Gửi lại bài cũ thì cập nhật số. */
export async function receiveNumbers(body) {
  const rows = Array.isArray(body?.bai) ? body.bai.slice(0, 100) : [];
  let saved = 0;
  for (const row of rows) {
    const id = /^[\w-]{6,60}$/.test(row?.id ?? "") ? row.id : "";
    const kenh = oneOf(row?.kenh, CHANNELS, "");
    if (!id || !kenh || !isDate(row.ngay)) continue;
    const count = (name) => integer(row[name], 0, 1e9);
    await putItem("social", id, {
      kenh,
      ngay: row.ngay,
      gio: /^\d{2}:\d{2}$/.test(row.gio ?? "") ? row.gio : "",
      buoi: oneOf(row.buoi, PARTS, "sang"),
      dang: oneOf(row.dang, FORMS, ""),
      chu: text(row.chu, 300),
      thay: count("thay"), camXuc: count("camXuc"), binhLuan: count("binhLuan"), chiaSe: count("chiaSe"), bam: count("bam"),
    });
    saved += 1;
  }
  const old = ownPosts().slice(LONGEST_LIST);
  for (const post of old) await removeItem("social", post.id);
  return { nhan: rows.length, luu: saved };
}

/** Phần đội nội dung đọc mỗi sáng trong bản duyet.json. */
export function teamFormula() {
  const { shares, week, byForm } = formula();
  const name = (ma) => market.dang.find((form) => form.ma === ma)?.ten ?? "";
  return {
    giaiThich: "Dạng bài Facebook cho từng buổi trong tuần (sáng, trưa, chiều). Làm theo thứ tự này; bí thì đổi chỗ trong cùng ngày. Google lấy ý của cùng buổi nhưng viết bài khác, hình khác.",
    tuan: week.map(({ ngay, dang }) => ({ ngay, sang: dang[0], trua: dang[1], chieu: dang[2] })),
    dang: market.dang.map(({ ma, ten, cach, ghi }) => ({ ma, ten, moiTuan: shares.get(ma), cach, viSao: ghi, soCuaQuan: byForm.get(ma) ?? null })),
    chuQuanGui: listItems("sample").slice(0, 20).map(({ link, trang, dang, chu, so, viSao }) => ({ link, trang, dang: name(dang), chu, so, viSao })),
    tranh: market.mau.filter(({ nenTranh }) => nenTranh).map(({ chu, viSao }) => ({ chu, viSao })),
  };
}
