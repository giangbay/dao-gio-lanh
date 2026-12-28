// Bài được ưa chuộng: đội gửi số liệu, chủ quán chọn dạng bài, đội đọc lại công thức tuần.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { compare, layOut, quotas } from "../server/content/trendMath.js";
import { startApp } from "./helpers.js";

const TOKEN = "khoa-doi-noi-dung-cho-bai-kiem-thu-448";
const market = JSON.parse(readFileSync(resolve(import.meta.dirname, "../content/seo/bai-duoc-ua-chuong.json"), "utf8"));
const sum = (values) => values.reduce((total, value) => total + value, 0);
let app;
let cookie;
before(async () => {
  app = await startApp({ env: { TEST_NOW: "2026-12-30T05:00:00Z", REVIEW_TOKEN_SHA256: createHash("sha256").update(TOKEN).digest("hex") } });
  cookie = await app.admin();
});
after(() => app.stop());
const admin = (path = "", options = {}) => app.api(`/api/admin/cms/trends${path}`, { cookie, ...options });
const report = (bai, token = TOKEN) => app.api(`/doi-noi-dung/so-lieu?t=${token}`, { method: "POST", body: { bai } });
const post = (id, ngay, dang, thay, more = {}) => ({ id: `bai-fb-${id}`, kenh: "facebook", ngay, gio: "07:38", buoi: "sang", dang, chu: `Bài ${id}`, thay, camXuc: 1, binhLuan: 0, chiaSe: 0, bam: 0, ...more });

test("kho bằng chứng: dạng nào cũng có nguồn mở được, bài mẫu nào cũng ghi vì sao và quán làm thế nào", () => {
  const forms = market.dang.map(({ ma }) => ma);
  assert.equal(sum(market.dang.map(({ muc }) => muc)), 21);
  for (const { link } of Object.values(market.nguon)) assert.match(link, /^https:\/\//);
  for (const entry of [...market.dang, ...market.bangChung, ...market.mau]) assert.ok(market.nguon[entry.nguon], JSON.stringify(entry));
  for (const sample of market.mau) { assert.ok(forms.includes(sample.dang)); assert.ok(sample.so && sample.viSao && sample.apDung, sample.chu); }
});

test("chia bài: luôn đủ 21, ba bài một ngày khác dạng nhau, không có dạng liền kề", () => {
  for (const choices of [{}, { meme: "nhieu", "mon-gia": "nghi" }, { "do-vui": "it", "bo-hinh": "nghi", "cong-thuc": "nghi" }]) {
    const shares = quotas(market.dang, new Map(), choices);
    assert.equal(sum([...shares.values()]), 21);
    for (const [form, choice] of Object.entries(choices)) if (choice === "nghi") assert.equal(shares.get(form), 0);
    for (let turn = 0; turn < 9; turn += 1) {
      const days = layOut(shares, turn);
      assert.equal(days.flat().filter(Boolean).length, 21);
      for (const day of days) assert.equal(new Set(day).size, 3, `${turn}: ${day}`);
      days.flat().forEach((form, index, all) => assert.notEqual(form, all[index + 1]));
    }
  }
});

test("dạng nào ở quán nhiều người thấy hơn hẳn thì tăng bài, kém hơn thì giảm; dưới ba bài thì chưa kết luận", () => {
  const posts = [["meme", 30], ["meme", 40], ["meme", 50], ["mon-gia", 10], ["mon-gia", 10], ["mon-gia", 12], ["mon-gia", 9], ["bo-hinh", 90]].map(([dang, thay], id) => post(id, "2026-12-20", dang, thay));
  const own = compare(posts, ({ dang }) => dang);
  assert.ok(own.get("meme").lan >= 1.2);
  assert.ok(own.get("mon-gia").lan <= 0.8);
  assert.equal(own.get("bo-hinh").lan, null);
  const [plain, learned] = [quotas(market.dang, new Map(), {}), quotas(market.dang, own, {})];
  assert.ok(learned.get("meme") > plain.get("meme"));
});

test("đội gửi số liệu bằng khoá riêng: gửi lại thì cập nhật, dòng sai bị bỏ, sai khoá thì không nhận", async () => {
  assert.equal((await report([post(1, "2026-12-28", "meme", 9)], "sai")).status, 403);
  assert.equal((await report([post(1, "2026-12-28", "meme", 9)], "")).status, 403);
  const { data } = await report([post(1, "2026-12-28", "meme", 9), post(2, "hôm qua", "meme", 5), { id: "x" }, post(3, "2026-12-29", "khong-co", 7, { kenh: "facebook", chu: "x".repeat(900) })]);
  assert.deepEqual(data, { nhan: 4, luu: 2 });
  await report([post(1, "2026-12-28", "meme", 25)]);
  const own = (await admin()).data.baiCuaQuan;
  assert.deepEqual(own.map(({ id, dang, thay }) => [id, dang, thay]), [["bai-fb-3", "", 7], ["bai-fb-1", "meme", 25]]);
  assert.equal(own[0].chu.length, 300);
});

test("chủ quán chọn dạng bài và gửi bài mình thích: đội đọc thấy ngay trong bản mỗi sáng", async () => {
  assert.equal((await admin("", { cookie: undefined })).status, 401);
  const { data } = await admin("/form", { method: "PUT", body: { dang: "mon-gia", chon: "nghi" } });
  assert.equal(data.dang.find(({ ma }) => ma === "mon-gia").bai, 0);
  assert.equal(data.tuan.length, 7);
  assert.equal(data.tuan[0].ngay, "2026-12-28", "tuần bắt đầu từ thứ Hai");
  assert.equal((await admin("/form", { method: "PUT", body: { dang: "la", chon: "nghi" } })).status, 400);

  for (const wrong of [{ link: "javascript:alert(1)", chu: "a" }, { link: "http://xau.example", chu: "a" }, { link: "https://www.facebook.com/x", chu: " " }]) {
    assert.equal((await admin("/samples", { method: "POST", body: wrong })).status, 400);
  }
  const added = await admin("/samples", { method: "POST", body: { link: "https://www.facebook.com/bai-hay", chu: "Ly nước biết nói", dang: "meme", so: "2 nghìn thích", viSao: "Buồn cười" } });
  const [mine] = added.data.mau;
  assert.deepEqual([mine.trang, mine.cuaQuan, mine.chu], ["facebook.com", true, "Ly nước biết nói"]);

  const feed = (await app.api(`/doi-noi-dung/duyet.json?t=${TOKEN}`)).data.congThuc;
  assert.equal(feed.tuan.length, 7);
  assert.ok(feed.tuan.every(({ sang, trua, chieu }) => sang && trua && chieu && ![sang, trua, chieu].includes("mon-gia")));
  assert.equal(feed.chuQuanGui[0].chu, "Ly nước biết nói");
  assert.equal((await admin(`/samples/${mine.id}`, { method: "DELETE" })).status, 200);
  assert.equal((await admin("/samples/mau-0", { method: "DELETE" })).status, 404);
});
