import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { startApp } from "./helpers.js";

let app;
before(async () => {
  app = await startApp({ env: { TEST_MAIL_OUTBOX: "outbox.jsonl", FEEDBACK_TO: "quan@example.test", DISABLE_RATE_LIMIT: "0" } });
});
after(() => app.stop());

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const send = (body) => app.api("/api/feedback", { method: "POST", body });
const good = { name: "Chị <b>Lan</b>", phone: "+84 912 345 678", message: "Nước ép ngon, nhạc hơi to." };
const folders = () => (existsSync(join(app.dataDir, "feedback")) ? readdirSync(join(app.dataDir, "feedback")) : []);

test("báo lỗi từng ô khi thiếu thông tin", async () => {
  const { status, data } = await send({ name: "", phone: "123", message: "a", images: ["data:image/png;base64,AAAA"] });
  assert.equal(status, 400);
  assert.deepEqual(Object.keys(data.errors).sort(), ["images", "message", "name", "phone"]);
  assert.equal(folders().length, 0);
});

test("ô bẫy của bot: trả lời bình thường nhưng không lưu", async () => {
  assert.equal((await send({ ...good, website: "http://spam" })).status, 200);
  assert.equal(folders().length, 0);
});

test("lưu góp ý đúng định dạng cũ, gửi mail, admin đọc được và đánh dấu đã đọc", async () => {
  assert.equal((await send({ ...good, images: [PNG] })).status, 200);
  const [id] = folders();
  assert.match(id, /^20261222-[0-9a-f]{12}$/);
  const record = JSON.parse(readFileSync(join(app.dataDir, "feedback", id, "data.json"), "utf8"));
  assert.equal(record.phone, "0912345678");
  assert.deepEqual(record.images, ["1.png"]);
  const deadline = Date.now() + 3000;
  while (!existsSync(join(app.dataDir, "outbox.jsonl")) && Date.now() < deadline) await new Promise((done) => setTimeout(done, 30));
  const mail = JSON.parse(readFileSync(join(app.dataDir, "outbox.jsonl"), "utf8").trim());
  assert.equal(mail.to, "quan@example.test");
  assert.match(mail.html, /Chị &lt;b&gt;Lan&lt;\/b&gt;/);
  assert.equal(mail.attachments.length, 1);

  const cookie = await app.admin();
  const { data } = await app.api("/api/admin/cms/feedback", { cookie });
  assert.equal(data.items[0].id, id);
  assert.equal(data.items[0].read, false);
  assert.equal((await app.api(`/api/admin/cms/feedback/${id}/1.png`)).status, 401);
  assert.equal((await app.api(`/api/admin/cms/feedback/${id}/1.png`, { cookie, raw: true })).headers.get("content-type"), "image/png");
  assert.equal((await app.api(`/api/admin/cms/feedback/${id}/..%2f..%2foutbox.jsonl`, { cookie })).status, 404);
  assert.equal((await app.api(`/api/admin/cms/feedback/${id}/read`, { method: "POST", body: {}, cookie })).status, 200);
  assert.equal((await app.api("/api/admin/cms/feedback", { cookie })).data.items[0].read, true);
});

test("tối đa 5 góp ý mỗi giờ từ một địa chỉ", async () => {
  const codes = [];
  for (let index = 0; index < 6; index += 1) codes.push((await send(good)).status);
  assert.equal(codes.at(-1), 429);
  assert.ok(folders().length <= 5);
});
