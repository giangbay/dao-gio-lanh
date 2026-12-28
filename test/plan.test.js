// Lịch nội dung nối hai chiều với file Google Sheets; bài chưa duyệt thì giữ lại, bài đã duyệt tự lên lúc 7:00.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { line, serial, SHEET_ID, startFakeSheets } from "./fakeSheets.js";
import { startApp } from "./helpers.js";

const folder = mkdtempSync(join(tmpdir(), "lich-"));
const writePost = (slug, meta) => writeFileSync(join(folder, `${slug}.md`),
  `---\n${Object.entries({ title: `Bài ${slug}`, description: `Mô tả ${slug}`, date: "2026-12-26", status: "review", tag: "Đồ uống", ...meta }).map(([key, value]) => `${key}: ${value}`).join("\n")}\n---\nNội dung.\n`);
writePost("tra-gung", { ma: "C448-009", date: "2026-12-26" });
writePost("nuoc-ep", { ma: "C448-010", date: "2026-12-25" });
writePost("ngay-mai", { ma: "C448-011", date: "2026-12-27" });
writeFileSync(join(folder, "C448-009.md"), "---\nma: C448-009\nanh: /photos/quan-tang-1.jpg\n---\n## Google\nBài Google\n\nDòng hai\n\n## Facebook\nBài Facebook\n");

let app;
let fake;
let cookie;
const dataDir = mkdtempSync(join(tmpdir(), "cafe448-lich-"));
// 6:59:52 sáng 26/12 ở Hà Nội: đủ để xem cả trước và sau giờ đăng.
const env = (now) => ({ BLOG_DIR: folder, SOCIAL_DIR: folder, TEST_GOOGLE_URL: fake.url, TEST_NOW: now, PLAN_POLL_MS: "300", TEST_PUSH_OUTBOX: "push.jsonl", PLAN_APPROVAL: "1", PLAN_SHEET_ID: SHEET_ID });
const admin = (path = "", options = {}) => app.api(`/api/admin/cms/plan${path}`, { cookie, ...options });
const post = (path, body) => admin(path, { method: "POST", body });
const patch = (code, body) => admin(`/${code}`, { method: "PATCH", body });
const item = async (code) => (await admin()).data.items.find((entry) => entry.code === code);
const live = async (slug) => (await app.api(`/api/blog/${slug}`)).status === 200;
const until = async (check, message) => {
  for (let tries = 0; tries < 100; tries += 1) { if (await check()) return; await new Promise((done) => setTimeout(done, 150)); }
  assert.fail(message);
};

before(async () => {
  fake = await startFakeSheets([
    line("C448-001", "2026-12-25", "Ngồi quầy bar", "Chờ duyệt", { summary: "Tóm tắt cũ", link: "https://cafe448.com/menu" }),
    line("C448-009", "2026-12-26", "Trà gừng mật ong", "Đã duyệt", { link: "https://nguon.example/cu" }),
    line("C448-010", "2026-12-25", "Nước ép mùa đông", "Chờ duyệt"),
    line("", "2027-01-03", "Dòng mới chưa có mã", ""),
  ]);
  app = await startApp({ env: env("2026-12-25T23:59:52Z"), dataDir });
  cookie = await app.admin();
});
after(async () => {
  await app.stop();
  await fake.stop();
  rmSync(folder, { recursive: true, force: true });
});

test("đọc file: ngày dạng số, dòng chưa có mã được đặt mã, bản nháp chưa có dòng thì thêm vào cuối file", async () => {
  const { data } = await admin();
  assert.equal(data.connection.connected, true);
  assert.equal(data.connection.email, "lich-noi-dung@thu.iam.gserviceaccount.com");
  assert.equal((await item("C448-001")).date, "2026-12-25");
  const titles = fake.grid.slice(4).map((cells) => [cells[1], cells[4]]);
  assert.equal(new Set(titles.map(([code]) => code)).size, titles.length, "không trùng mã");
  const added = fake.grid.find((cells) => cells[4] === "Dòng mới chưa có mã");
  assert.match(added[1], /^C448-\d{3}$/);
  const draft = fake.row("C448-011");
  assert.deepEqual([draft[2], draft[4], draft[6]], [serial("2026-12-27"), "Bài ngay-mai", "Chờ duyệt"]);
});

test("bài đã duyệt lên web lúc 7:00 và file ghi Đã đăng kèm link; bài chưa duyệt bị giữ lại", async () => {
  assert.equal(await live("tra-gung"), false, "6:59 thì chưa lên");
  await until(() => live("tra-gung"), "7:00 phải lên");
  await until(() => fake.row("C448-009")[6] === "Đã đăng", "file chưa đổi trạng thái");
  assert.equal(fake.row("C448-009")[9], "https://cafe448.com/blog/tra-gung\nhttps://nguon.example/cu");
  assert.equal(await live("nuoc-ep"), false, "chưa duyệt thì giữ lại dù đã qua giờ");
  const card = (await app.api("/api/blog")).data.find((entry) => entry.slug === "tra-gung");
  assert.deepEqual([card.date, card.title], ["2026-12-26", "Trà gừng mật ong"], "ngày và tiêu đề theo lịch");
  await patch("C448-009", { title: "Trà gừng mật ong ngày rét" });
  assert.equal((await app.api("/api/blog/tra-gung")).data.post.title, "Trà gừng mật ong ngày rét");
});

test("duyệt trên web: ghi ngay vào file và bài lên luôn nếu đã tới giờ", async () => {
  const { data } = await post("/approve", { codes: ["C448-010", "C448-001", "khong-co"] });
  assert.deepEqual(data.approved, ["C448-010"], "bài chưa có bản nháp thì không duyệt");
  assert.equal(await live("nuoc-ep"), true);
  assert.equal(fake.row("C448-010")[6], "Đã đăng");
});

test("sửa trên web thì file đổi theo, sửa trong file thì web đổi theo, hai bên sửa hai ô khác nhau thì giữ cả hai", async () => {
  await patch("C448-001", { title: "Tiêu đề sửa trên web" });
  assert.equal(fake.row("C448-001")[4], "Tiêu đề sửa trên web");
  fake.row("C448-001")[5] = "từ khoá sửa trong file";
  await until(async () => (await item("C448-001")).keyword === "từ khoá sửa trong file", "web chưa nhận");

  fake.fail = 503;
  const { data } = await patch("C448-001", { summary: "Viết lúc mất kết nối" });
  assert.equal(data.connection.connected, false);
  assert.match(data.connection.error, /không phản hồi/);
  fake.row("C448-001")[3] = "Không gian";
  fake.fail = null;
  await until(() => fake.row("C448-001")[7] === "Viết lúc mất kết nối", "chưa ghi bù vào file");
  assert.equal((await item("C448-001")).group, "Không gian");
});

test("chữ bắt đầu bằng dấu = được ghi nguyên văn, ngày sai bị từ chối", async () => {
  await patch("C448-001", { summary: '=IMPORTXML("https://xau.example")' });
  assert.equal(fake.row("C448-001")[7], '=IMPORTXML("https://xau.example")');
  assert.equal((await patch("C448-001", { date: "hôm qua" })).status, 400);
  assert.equal((await patch("C448-001", { status: "Xong" })).status, 400);
  assert.equal((await patch("C448-999", { title: "x" })).status, 404);
});

test("kéo sang ngày đã có bài: mỗi ngày ba bài thì ở chung, đủ bài theo mục tiêu thì đổi chỗ; bài đã đăng thì đứng yên", async () => {
  await post("/move", { code: "C448-001", date: "2026-12-27" });
  assert.deepEqual([(await item("C448-001")).date, (await item("C448-011")).date], ["2026-12-27", "2026-12-27"]);
  await post("/move", { code: "C448-001", date: "2026-12-25" });
  await post("/goal", { start: "2026-12-25", weeks: 4, perWeek: 7, stock: 14 });
  await post("/move", { code: "C448-001", date: "2026-12-27" });
  assert.equal((await item("C448-001")).date, "2026-12-27");
  assert.equal((await item("C448-011")).date, "2026-12-25");
  assert.equal(fake.row("C448-011")[2], serial("2026-12-25"));
  assert.equal((await post("/move", { code: "C448-009", date: "2026-12-30" })).status, 409);
  await post("/move", { code: "C448-011", date: "2026-12-27" });
});

test("thêm chủ đề từ web: có mã mới ở cuối file. Xoá dòng trong file: lịch bỏ theo, bài đã đăng vẫn còn", async () => {
  const { data } = await post("", { title: "Chủ đề thêm từ web", date: "2027-01-05" });
  assert.equal(fake.grid.at(-1)[1], data.added);
  assert.equal(fake.grid.at(-1)[4], "Chủ đề thêm từ web");
  for (const code of [data.added, "C448-009"]) fake.grid.splice(fake.grid.indexOf(fake.row(code)), 1);
  await until(async () => !(await item(data.added)), "lịch còn dòng đã xoá");
  assert.equal(await live("tra-gung"), true);
  assert.equal((await post("", { title: " " })).status, 400);
});

test("yêu cầu sửa ở trang duyệt bài: file về Đang viết nháp; duyệt lại thì Đã duyệt. Trang duyệt có sẵn bài Google và Facebook", async () => {
  const decide = (action, text = "") => app.api("/api/admin/cms/reviews/decide", { method: "POST", cookie, body: { slug: "ngay-mai", action, text } });
  assert.equal((await decide("changes", "Thêm giá")).data.state, "changes");
  assert.equal(fake.row("C448-011")[6], "Đang viết nháp");
  assert.equal((await decide("approve")).data.state, "scheduled");
  assert.equal(fake.row("C448-011")[6], "Đã duyệt");
  assert.equal(await live("ngay-mai"), false);
  const reviews = (await app.api("/api/admin/cms/reviews", { cookie })).data;
  assert.deepEqual(reviews.find(({ slug }) => slug === "tra-gung").social, { photo: "/photos/quan-tang-1.jpg", google: "Bài Google\n\nDòng hai", facebook: "Bài Facebook", sent: { google: null, facebook: null } });
});

test("tiến độ Google và Facebook đọc từ nhật ký cuối tệp; dòng ghi chưa đăng thì không tính", async () => {
  const file = join(folder, "C448-009.md");
  const text = readFileSync(file, "utf8");
  const channels = async () => { const { google, facebook } = (await item("C448-009")).draft; return [google, facebook]; };
  assert.deepEqual(await channels(), [{ sent: false, time: "" }, { sent: false, time: "" }]);
  writeFileSync(file, `${text}\n---\nĐã đăng 26/12/2026:\n- Google Business Profile (Cafe 448): Buffer, đăng ngay lúc 7:41 giờ Việt Nam. Trạng thái: đã gửi, không lỗi.\n- Facebook (trang Cafe 448): chưa đăng, chờ cấp quyền.\n`);
  assert.deepEqual(await channels(), [{ sent: true, time: "7:41" }, { sent: false, time: "" }]);
  const { data } = await app.api("/api/admin/cms/library/read?slug=tra-gung", { cookie });
  assert.equal(data.social.facebook, "Bài Facebook", "nhật ký không lẫn vào bài đăng");
  writeFileSync(file, text);
  assert.equal((await item("C448-011")).draft.google, null, "bài chưa soạn cho Google");
});

test("mục tiêu của kỳ: đổi được và nhớ lại, số vô lý bị từ chối", async () => {
  const goal = { start: "2027-01-22", weeks: 2, perWeek: 5, stock: 7 };
  assert.deepEqual((await post("/goal", goal)).data.goal, goal);
  assert.deepEqual((await admin()).data.goal, goal);
  for (const wrong of [{ start: "hôm nay" }, { weeks: 0 }, { weeks: 9 }, { perWeek: 2.5 }, { stock: "" }]) {
    assert.equal((await post("/goal", { ...goal, ...wrong })).status, 400, JSON.stringify(wrong));
  }
  assert.deepEqual((await admin()).data.goal, goal, "nhập sai thì mục tiêu cũ còn nguyên");
});

test("đọc bài trước khi đăng: đủ nội dung và ảnh bìa, chỉ quản trị viên xem được", async () => {
  const read = (query, options = { cookie }) => app.api(`/api/admin/cms/library/read?${query}`, options);
  assert.equal(await live("ngay-mai"), false);
  const { data } = await read("slug=ngay-mai");
  assert.match(data.html, /Nội dung/);
  assert.match(data.cover, /^\/(minh-hoa|photos)\//);
  assert.deepEqual([data.kind, data.live, data.date], ["plan", false, "2026-12-27"]);
  assert.equal((await read("slug=khong-co-bai-nay")).status, 404);
  assert.equal((await read("slug=ngay-mai", {})).status, 401);

  const own = (await app.api("/api/admin/cms/posts", { method: "POST", cookie, body: { title: "Bài chủ quán viết", platform: "web", status: "draft", format: "html", body: "<p>Chào bạn</p><script>x</script>" } })).data;
  const { articles, views } = (await app.api("/api/admin/cms/library", { cookie })).data;
  assert.equal(typeof views, "object");
  assert.ok(articles.some(({ id, live: isLive }) => id === own.id && !isLive), "có bài chủ quán tự viết");
  assert.ok(!articles.some(({ slug }) => slug === "ngay-mai"), "bài trong lịch đã có ở danh sách kế hoạch");
  assert.equal((await read(`id=${own.id}`)).data.html.includes("script"), false);
  assert.equal((await app.api("/api/admin/cms/library")).status, 401);
});

test("file đổi tên cột hay bị xoá trắng thì web giữ lịch cũ và nói rõ lý do", async () => {
  const before = (await admin()).data.items.length;
  const saved = fake.grid.splice(4);
  await until(async () => /đang trống/.test((await admin("/sync", { method: "POST", body: {} })).data.connection.error), "không báo file trống");
  fake.grid[3][4] = "Tên";
  assert.match((await post("/sync", {})).data.connection.error, /Không thấy cột "tiêu đề"/);
  assert.equal((await admin()).data.items.length, before);
  fake.grid[3][4] = "Tiêu đề bài viết";
  fake.grid.push(...saved);
  assert.equal((await post("/sync", {})).data.connection.connected, true);
});

test("chỉ quản trị viên mở được, và không lộ thẻ ra vào", async () => {
  assert.equal((await app.api("/api/admin/cms/plan")).status, 401);
  const text = await (await app.api("/api/admin/cms/plan", { cookie, raw: true })).text();
  assert.doesNotMatch(text, /the-ra-vao|token/);
  assert.equal((await post("/sheet", { url: "https://example.com" })).status, 400);
  const { data } = await post("/sheet", { url: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit#gid=0` });
  assert.match(data.connection.url, new RegExp(SHEET_ID));
});

test("duyệt và đổi ngày trước khi nối Google thì lần nối đầu tiên không bị file đè mất", async () => {
  const sheet = await startFakeSheets([
    line("C448-009", "2026-12-26", "Tên trong file", "Chờ duyệt", { group: "Mùa đông", link: "https://nguon.example/cu" }),
    line("C448-011", "2026-12-27", "Bài ngày mai", "Chờ duyệt"),
  ]);
  sheet.robot = false;
  const other = await startApp({ env: { ...env("2026-12-26T05:00:00Z"), TEST_GOOGLE_URL: sheet.url, PLAN_POLL_MS: "600000" } });
  try {
    const own = await other.admin();
    const call = (path, body) => other.api(`/api/admin/cms/plan${path}`, { method: "POST", cookie: own, body });
    await call("/sync", {});
    assert.deepEqual((await call("/approve", { codes: ["C448-009"] })).data.approved, ["C448-009"]);
    await call("/move", { code: "C448-011", date: "2027-01-09" });
    sheet.robot = true;
    const { data } = await call("/sync", {});
    assert.equal(data.connection.connected, true);
    assert.equal((await other.api("/api/blog/tra-gung")).status, 200, "bài đã lên thì không bị gỡ");
    assert.deepEqual([sheet.row("C448-009")[6], sheet.row("C448-009")[4], sheet.row("C448-009")[3]], ["Đã đăng", "Tên trong file", "Mùa đông"]);
    assert.equal(sheet.row("C448-011")[2], serial("2027-01-09"));
    assert.equal(sheet.row("C448-009")[9], "https://cafe448.com/blog/tra-gung\nhttps://nguon.example/cu", "giữ link nguồn đang có trong file");
  } finally {
    await other.stop();
    await sheet.stop();
  }
});

test("không cần duyệt (mặc định): bài có bản nháp tự lên lúc 7:00, file ghi Đã duyệt; giữ lại hay yêu cầu sửa thì không lên; không nhắc duyệt", async () => {
  const sheet = await startFakeSheets([
    line("C448-009", "2026-12-26", "Trà gừng", "Chờ duyệt"),
    line("C448-010", "2026-12-26", "Nước ép", "Đang viết nháp"),
    line("C448-001", "2026-12-26", "Chưa có bản nháp", "Chờ duyệt"),
  ]);
  const other = await startApp({ env: { ...env("2026-12-26T11:00:00Z"), TEST_GOOGLE_URL: sheet.url, PLAN_APPROVAL: "" } });
  try {
    const own = await other.admin();
    const status = async (slug) => (await other.api(`/api/blog/${slug}`)).status;
    const call = (path, body, method = "POST") => other.api(`/api/admin/cms/plan${path}`, { method, cookie: own, body });
    await until(async () => (await status("tra-gung")) === 200, "bài tới ngày phải tự lên");
    await until(() => sheet.row("C448-009")[6] === "Đã đăng", "file chưa ghi Đã đăng");
    assert.equal(sheet.row("C448-011")[6], "Đã duyệt", "bài ngày mai có bản nháp thì sẵn sàng đăng");
    assert.equal(await status("ngay-mai"), 404, "chưa tới ngày thì chưa lên");
    assert.equal(await status("nuoc-ep"), 404, "đang giữ lại");
    assert.equal(sheet.row("C448-001")[6], "Chờ duyệt", "chưa có bản nháp thì để nguyên");
    await call("/C448-010", { status: "Đã duyệt" }, "PATCH");
    assert.equal(await status("nuoc-ep"), 200, "cho đăng thì lên ngay vì đã tới ngày");

    await other.api("/api/admin/cms/reviews/decide", { method: "POST", cookie: own, body: { slug: "ngay-mai", action: "changes", text: "Thêm giá" } });
    assert.equal(sheet.row("C448-011")[6], "Đang viết nháp", "yêu cầu sửa thì giữ lại");
    sheet.row("C448-011")[6] = "Chờ duyệt"; // đội sửa xong
    await until(() => sheet.row("C448-011")[6] === "Đã duyệt", "sửa xong thì tự về lịch đăng");
    assert.throws(() => readFileSync(join(other.dataDir, "push.jsonl")), "không nhắc duyệt");

    const { data } = await call("/approval", { on: true });
    assert.equal(data.approval, true);
    sheet.row("C448-011")[6] = "Chờ duyệt";
    await call("/sync", {});
    await new Promise((done) => setTimeout(done, 700));
    assert.equal(sheet.row("C448-011")[6], "Chờ duyệt", "bật lại bước duyệt thì chờ");
  } finally {
    await other.stop();
    await sheet.stop();
  }
});

test("18:00 nhắc một lần nếu bài ngày mai chưa duyệt; chưa nối Google thì lịch vẫn chạy bằng bản nháp", async () => {
  const other = await startApp({ env: { ...env("2026-12-26T11:00:00Z"), TEST_GOOGLE_URL: "" } });
  try {
    const own = await other.admin();
    const { publicKey, auth } = { publicKey: "B".repeat(87), auth: "a".repeat(22) };
    const saved = await other.api("/api/push/subscriptions", { method: "POST", cookie: own, body: { subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/may-cua-giang", keys: { p256dh: publicKey, auth } } } });
    assert.ok(saved.status < 300, `đăng ký nhận thông báo: ${saved.status}`);
    const board = (await other.api("/api/admin/cms/plan", { cookie: own })).data;
    assert.equal(board.connection.connected, false);
    assert.deepEqual(board.items.map(({ code, status }) => [code, status]), [["C448-010", "Chờ duyệt"], ["C448-009", "Chờ duyệt"], ["C448-011", "Chờ duyệt"]]);
    let sent = [];
    await until(() => { try { sent = readFileSync(join(other.dataDir, "push.jsonl"), "utf8").trim().split("\n").map((entry) => JSON.parse(entry)); } catch { sent = []; } return sent.length > 0; }, "chưa nhắc");
    await new Promise((done) => setTimeout(done, 900));
    const reminders = readFileSync(join(other.dataDir, "push.jsonl"), "utf8").trim().split("\n");
    assert.equal(reminders.length, 1);
    assert.match(reminders[0], /Bài ngày mai chưa duyệt.*C448-011/);
  } finally {
    await other.stop();
  }
});

test("ba bài một ngày lên lần lượt 7:00, 11:00, 17:00 theo mã; mặc định cần 21 bài mỗi tuần", async () => {
  const posts = mkdtempSync(join(tmpdir(), "ba-bai-"));
  const names = ["sang", "trua", "chieu"];
  names.forEach((slug, index) => writeFileSync(join(posts, `${slug}.md`), `---\ntitle: Bài ${slug}\ndescription: Mô tả\ndate: 2026-12-30\nstatus: review\ntag: Đồ uống\nma: C448-10${index}\n---\nNội dung.\n`));
  const at = async (time) => {
    const shop = await startApp({ env: { BLOG_DIR: posts, SOCIAL_DIR: posts, TEST_NOW: `2026-12-30T${time}:00+07:00`, PLAN_POLL_MS: "3600000" } });
    try {
      const signed = await shop.admin();
      const { data } = await shop.api("/api/admin/cms/plan", { cookie: signed });
      const blog = (await shop.api("/api/blog")).data.map(({ slug }) => slug);
      return { goal: data.goal, times: data.items.map(({ time: hour }) => hour), blog };
    } finally {
      await shop.stop();
    }
  };
  try {
    const [morning, noon, evening] = await Promise.all(["10:59", "11:00", "17:00"].map(at));
    assert.deepEqual(morning.times, ["07:00", "11:00", "17:00"]);
    assert.deepEqual([morning.blog, noon.blog, evening.blog], [["sang"], ["trua", "sang"], ["chieu", "trua", "sang"]], "bài mới lên nhất đứng đầu");
    assert.equal(morning.goal.perWeek, 21);
  } finally {
    rmSync(posts, { recursive: true, force: true });
  }
});
