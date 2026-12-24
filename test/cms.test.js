// Bài viết, quy trình duyệt của đội nội dung, ảnh và video. Quy tắc giống hệt máy chủ cũ (cms.js, content.js).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { startApp } from "./helpers.js";

// Hôm nay trong bài kiểm thử: 2026-12-22 (giờ Việt Nam).
const TOKEN = "a".repeat(40);
const blogDir = mkdtempSync(join(tmpdir(), "bai-viet-"));
const writePost = (slug, meta = {}, body = "Nội dung bài.\n\n## Mục\n\n<script>alert(1)</script>") =>
  writeFileSync(
    join(blogDir, `${slug}.md`),
    `---\n${Object.entries({ title: `Bài ${slug}`, description: `Mô tả ${slug}`, date: "2026-12-05", tag: "Đồ uống", ...meta })
      .map(([key, value]) => `${key}: ${value}`).join("\n")}\n---\n${body}\n`,
  );
writePost("bai-cu");
writePost("hen-ngay", { date: "2026-12-30" });
writePost("ban-nhap", { draft: "true" });
writePost("cho-duyet", { status: "review", date: "2027-01-10" });
writePost("da-len-lich", { status: "scheduled", date: "2026-12-25" });
writePost("tu-dang", { status: "review", date: "2026-12-10" });
writePost("qua-ngay-can-sua", { status: "review", date: "2026-12-11" });
writeFileSync(join(blogDir, "bai-hong.md"), "không có phần đầu");
writeFileSync(join(blogDir, "ngay-sai.md"), "---\ntitle: A\ndescription: B\ndate: hôm qua\n---\nx");

let app;
let cookie;
before(async () => {
  app = await startApp({
    env: { BLOG_DIR: blogDir, REVIEW_TOKEN_SHA256: createHash("sha256").update(TOKEN).digest("hex") },
  });
  cookie = await app.admin();
});
after(async () => {
  await app.stop();
  rmSync(blogDir, { recursive: true, force: true });
});

const admin = (path, options = {}) => app.api(`/api/admin/cms${path}`, { cookie, ...options });
const live = async (slug) => (await app.api(`/api/blog/${slug}`)).status === 200;
const decide = (slug, action, text = "") => admin("/reviews/decide", { method: "POST", body: { slug, action, text } });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const upload = (body, type, options = {}) => admin("/media", { method: "POST", body, headers: { "Content-Type": type }, ...options });

test("bai hong: file lỗi bị bỏ qua có cảnh báo, các bài khác vẫn lên", async () => {
  const { data } = await app.api("/api/blog");
  assert.deepEqual(data.map((post) => post.slug), ["qua-ngay-can-sua", "tu-dang", "bai-cu"]);
  assert.match(app.output(), /bai-hong\.md/);
  assert.match(app.output(), /ngay-sai\.md/);
});

test("danh sách và trang bài: có ảnh bìa, số phút đọc, HTML đã lọc", async () => {
  const [card] = (await app.api("/api/blog")).data;
  assert.deepEqual(Object.keys(card).sort(), ["cover", "coverAlt", "date", "description", "minutes", "slug", "tag", "title", "updated"]);
  assert.match(card.cover, /^\/(minh-hoa|photos)\//);
  const { data } = await app.api("/api/blog/bai-cu");
  assert.match(data.post.html, /<h2>Mục<\/h2>/);
  assert.doesNotMatch(data.post.html, /<script|alert\(1\)<\/script/);
  assert.deepEqual(data.related.map((post) => post.slug), ["qua-ngay-can-sua", "tu-dang"]);
});

test("chưa duyệt chưa đến ngày thì không lên; đến ngày mà chưa duyệt thì tự đăng", async () => {
  assert.equal(await live("cho-duyet"), false);
  assert.equal(await live("da-len-lich"), false);
  assert.equal(await live("hen-ngay"), false);
  assert.equal(await live("ban-nhap"), false);
  assert.equal(await live("tu-dang"), true);
  const { data } = await admin("/reviews");
  const states = Object.fromEntries(data.map((post) => [post.slug, post.state]));
  assert.deepEqual(states, { "bai-cu": "published", "hen-ngay": "scheduled", "cho-duyet": "pending", "da-len-lich": "pending", "tu-dang": "auto", "qua-ngay-can-sua": "auto" });
});

test("yêu cầu sửa, duyệt và mốc 7 ngày", async () => {
  assert.equal((await decide("cho-duyet", "changes")).status, 400);
  assert.equal((await decide("khong-co", "approve")).status, 400);
  assert.equal((await decide("cho-duyet", "changes", "Thêm giá trà gừng")).data.state, "changes");
  await decide("qua-ngay-can-sua", "changes", "Sửa giá");
  assert.equal(await live("qua-ngay-can-sua"), false);
  const late = await decide("tu-dang", "approve");
  assert.equal(late.data.live, true);
  assert.equal(await live("tu-dang"), true);
  const approved = await decide("da-len-lich", "approve");
  assert.equal(approved.data.state, "scheduled");
  assert.equal(approved.data.publishOn, "2026-12-29");
  assert.equal(await live("da-len-lich"), false);
  writePost("cho-duyet", { status: "review", date: "2027-01-10", rev: "2" });
  const { data } = await admin("/reviews");
  assert.equal(data.find((post) => post.slug === "cho-duyet").state, "pending");
});

test("đội nội dung đọc góp ý bằng khoá, khoá sai bị từ chối", async () => {
  for (const wrong of ["", "?t=ngan", `?t=${"b".repeat(40)}`]) {
    assert.equal((await app.api(`/doi-noi-dung/duyet.json${wrong}`)).status, 403);
  }
  const feed = await app.api(`/doi-noi-dung/duyet.json?t=${TOKEN}`);
  assert.equal(feed.status, 200);
  assert.equal(feed.data.today, "2026-12-22");
  assert.equal(feed.headers.get("x-robots-tag"), "noindex");
  const entry = feed.data.posts.find((post) => post.slug === "cho-duyet");
  assert.deepEqual(entry.comments.map(({ rev, kind, text }) => ({ rev, kind, text })), [{ rev: 1, kind: "changes", text: "Thêm giá trà gừng" }]);
  assert.equal("html" in entry, false);
  assert.equal((await app.api(`/api/review/feed?t=${TOKEN}`)).status, 200);
});

test("chỉ admin vào được mục nội dung", async () => {
  for (const path of ["/posts", "/reviews", "/media", "/feedback", "/ops", "/metrics"]) {
    assert.equal((await app.api(`/api/admin/cms${path}`)).status, 401, path);
  }
  assert.equal((await upload(PNG, "image/png", { cookie: undefined })).status, 401);
});

test("tải ảnh, video: nhận diện theo nội dung file, xem lại được, tua được", async () => {
  const image = await upload(PNG, "image/png");
  assert.equal(image.status, 201, JSON.stringify(image.data));
  assert.match(image.data.url, /^\/uploads\/2026-12\/[0-9a-f]{20}\.png$/);
  const served = await app.api(image.data.url, { raw: true });
  assert.equal(served.headers.get("content-type"), "image/png");
  assert.match(served.headers.get("cache-control"), /immutable/);
  assert.equal((await upload(Buffer.from("<script>alert(1)</script>xxxxxxxx"), "image/png")).status, 415);
  assert.equal((await upload(Buffer.from("<svg onload=alert(1)>          "), "image/svg+xml")).status, 415);
  const video = await upload(Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypisom"), Buffer.alloc(200, 1)]), "video/mp4");
  const range = await app.api(video.data.url, { raw: true, headers: { Range: "bytes=0-9" } });
  assert.equal(range.status, 206);
  assert.equal((await range.arrayBuffer()).byteLength, 10);
  assert.equal((await admin("/media")).data.length, 2);
});

test("bài soạn trong trang quản trị: lọc HTML, lên blog, không trùng đường dẫn", async () => {
  const body = {
    title: "Trà đào cam sả ở Tây Sơn", format: "html", status: "published", platform: "web", topic: "drink", publishAt: "2026-12-01",
    body: '<h2>Vì sao</h2><p onclick="x()">Ngon <strong>thật</strong><script>alert(1)</script></p><img src="javascript:alert(1)"><div data-youtube-video=""><iframe src="https://www.youtube.com/embed/abc123"></iframe></div><iframe src="https://evil.example/x"></iframe>',
  };
  const saved = await admin("/posts", { method: "POST", body });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal(saved.data.slug, "tra-dao-cam-sa-o-tay-son");
  assert.doesNotMatch(saved.data.body, /script|onclick|javascript:|evil\.example/);
  assert.match(saved.data.body, /youtube-nocookie\.com\/embed\/abc123/);
  assert.equal(await live(saved.data.slug), true);
  const twin = await admin("/posts", { method: "POST", body });
  assert.notEqual(twin.data.slug, saved.data.slug);
  assert.notEqual((await admin("/posts", { method: "POST", body: { ...body, slug: "bai-cu" } })).data.slug, "bai-cu");
  const hidden = await admin("/posts", { method: "POST", body: { ...body, id: twin.data.id, status: "draft" } });
  assert.equal(await live(hidden.data.slug), false);
  const future = await admin("/posts", { method: "POST", body: { ...body, slug: "bai-tuong-lai", publishAt: "2027-02-01" } });
  assert.equal(await live(future.data.slug), false);
  assert.equal((await admin(`/posts/${twin.data.id}`, { method: "DELETE" })).status, 204);
  assert.equal((await admin("/posts")).data.some((post) => post.id === twin.data.id), false);
  assert.equal((await admin("/posts", { method: "POST", body: { ...body, title: "" } })).status, 400);
});

test("bài hẹn ngày tự lên khi tới ngày; danh sách trong trang quản trị nói đúng bài đang ở đâu", async () => {
  const body = { title: "Bài hẹn", format: "html", platform: "web", status: "scheduled", body: "<p>Chào</p>" };
  assert.equal((await admin("/posts", { method: "POST", body })).status, 400, "hẹn đăng thì phải có ngày");
  const due = await admin("/posts", { method: "POST", body: { ...body, publishAt: "2026-12-22" } });
  assert.equal(await live(due.data.slug), true);
  const later = await admin("/posts", { method: "POST", body: { ...body, slug: "hen-mai", publishAt: "2026-12-23" } });
  assert.equal(await live("hen-mai"), false);
  const social = await admin("/posts", { method: "POST", body: { ...body, platform: "tiktok", publishAt: "2026-12-01" } });
  const { data } = await admin("/posts");
  const shown = (id) => data.find((post) => post.id === id).shownAs;
  assert.deepEqual([shown(due.data.id), shown(later.data.id), shown(social.data.id)], ["published", "scheduled", "scheduled"]);
  assert.equal(data.find((post) => post.slug === "bai-tuong-lai").shownAs, "scheduled");
  for (const { data: post } of [due, later, social]) await admin(`/posts/${post.id}`, { method: "DELETE" });
});

test("số liệu mạng xã hội: mỗi tuần mỗi nền tảng một dòng", async () => {
  const row = { week: "2026-12-14", platform: "facebook", views: "1200", followers: 90, orders: 3 };
  await admin("/metrics", { method: "POST", body: row });
  const saved = await admin("/metrics", { method: "POST", body: { ...row, views: 1500 } });
  assert.equal(saved.data.id, "2026-12-14_facebook");
  const { data } = await admin("/metrics");
  assert.equal(data.length, 1);
  assert.equal(data[0].views, 1500);
  assert.equal((await admin("/metrics", { method: "POST", body: { week: "sai" } })).status, 400);
});

test("tổng quan và lịch trình: bài chờ duyệt, bài sắp đăng, tình trạng máy chủ", async () => {
  const { data } = await admin("/overview");
  assert.deepEqual(data.pending.map((post) => post.slug), ["cho-duyet"]);
  assert.deepEqual(data.upcoming.map((post) => post.slug), ["da-len-lich", "hen-ngay", "bai-tuong-lai"]);
  assert.equal(data.unreadFeedback, 0);
  const ops = (await admin("/ops")).data;
  assert.ok(Array.isArray(ops.plan) && Array.isArray(ops.connections));
  assert.equal(ops.site.ok, true);
  // bai-cu, tu-dang và hai bài vừa soạn trong trang quản trị.
  assert.equal(ops.posts.published, 4);
});

test("khởi động lại vẫn còn bài, quyết định duyệt và số liệu", async () => {
  await app.stop({ drop: false });
  app = await startApp({ database: app.database, dataDir: app.dataDir, env: { BLOG_DIR: blogDir } });
  cookie = await app.admin();
  assert.equal(await live("tra-dao-cam-sa-o-tay-son"), true);
  assert.equal((await admin("/reviews")).data.find((post) => post.slug === "da-len-lich").state, "scheduled");
  assert.equal((await admin("/metrics")).data.length, 1);
});
