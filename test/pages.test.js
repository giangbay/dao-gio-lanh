// HTML máy chủ gửi ra: có sẵn chữ khi không chạy JavaScript, đủ thẻ cho Google, giữ các địa chỉ cũ.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { appRoot, startApp } from "./helpers.js";

const allSlugs = readdirSync(join(appRoot, "content/blog")).filter((file) => file.endsWith(".md")).map((file) => file.slice(0, -3));
// Bài có mã trong Lịch nội dung chờ chủ quán duyệt; cơ sở dữ liệu của bài kiểm thử chưa duyệt bài nào nên phải ẩn hết.
const waiting = allSlugs.filter((slug) => /^ma: C448-\d+$/m.test(readFileSync(join(appRoot, `content/blog/${slug}.md`), "utf8")));
const slugs = allSlugs.filter((slug) => !waiting.includes(slug));
const oldPages = ["/", "/blog", ...slugs.map((slug) => `/blog/${slug}`)];
const newPages = ["/menu", "/space", "/story", "/visit", "/chinh-sach"];
let app;
// Mốc giờ thử chỉ có tác dụng khi NODE_ENV=test; máy chủ này chạy đúng chế độ thật nên dùng giờ thật.
before(async () => { app = await startApp({ production: true, env: { REVIEW_TOKEN_SHA256: "0".repeat(64) } }); });
after(() => app.stop());

const get = async (path) => {
  const response = await app.api(path, { raw: true });
  return { status: response.status, headers: response.headers, html: await response.text() };
};
const visibleWords = (html) =>
  html.replace(/^[\s\S]*?<body>/, "").replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
const pick = (html, pattern) => [...html.matchAll(pattern)].map((match) => match[1]);

test("địa chỉ cũ và trang mới: 200, có sẵn chữ, tiêu đề và canonical riêng, JSON-LD đọc được", async () => {
  const titles = new Set();
  for (const path of [...oldPages, ...newPages]) {
    const { status, html } = await get(path);
    assert.equal(status, 200, path);
    const least = path === "/" ? 500 : path === "/chinh-sach" ? 200 : 300;
    assert.ok(visibleWords(html) > least, `${path}: ${visibleWords(html)} từ`);
    const [title, ...extra] = pick(html, /<title>([^<]+)<\/title>/g);
    assert.equal(extra.length, 0, path);
    assert.ok(!titles.has(title), `trùng tiêu đề: ${title}`);
    titles.add(title);
    assert.deepEqual(pick(html, /<link rel="canonical" href="([^"]+)"/g), [`https://cafe448.com${path}`]);
    assert.equal(pick(html, /<meta name="description" content="([^"]{50,})"/g).length, 1, path);
    assert.equal(pick(html, /<h1[ >]/g).length || (html.match(/<h1[ >]/g) ?? []).length, 1, `${path}: số thẻ h1`);
    assert.doesNotMatch(html, /name="robots" content="noindex/, path);
    for (const block of pick(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(block);
  }
  const home = (await get("/")).html;
  assert.match(home, /CafeOrCoffeeShop/);
  assert.match(home, /Cà phê muối/);
  for (const anchor of ["menu", "khong-gian", "ghe-quan"]) assert.match(home, new RegExp(`id="${anchor}"`));
});

test("trang Không gian mời tham quan 3D, nói rõ tầng 3 và tầng 4 không dành cho khách; trang chủ dẫn tới đó", async () => {
  const { html } = await get("/space");
  const tour = html.match(/<section[^>]*id="tham-quan-3d"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.match(tour, /<h2[^>]*>Tham quan quán 3D<\/h2>/);
  assert.match(tour, /Xem 3D/);
  assert.match(tour, /Khu riêng của quán, không phải chỗ ngồi cho khách/);
  assert.match(tour, /Kho của quán, không phải chỗ ngồi cho khách/);
  assert.match(tour, /minh hoạ/);
  for (const floor of ["Tầng 1", "Tầng 2", "Tầng 3", "Tầng 4"]) assert.ok(tour.includes(`<dt>${floor}</dt>`), floor);
  assert.match(tour, /<img[^>]+src="\/minh-hoa\/tham-quan-3d\.webp"/);
  assert.match(tour, /href="\/menu"/);
  assert.doesNotMatch(html, /assets\/tour-/, "chưa bấm thì chưa tải phần 3D");
  assert.match((await get("/")).html, /href="\/space#tham-quan-3d"/);
});

test("trang riêng của quán không cho Google lập chỉ mục và không gửi sẵn nội dung", async () => {
  for (const path of ["/admin", "/admin/orders", "/login", "/orders", "/shifts"]) {
    const { status, headers, html } = await get(path);
    assert.equal(status, 200, path);
    assert.match(html, /name="robots" content="noindex/);
    assert.match(headers.get("x-robots-tag"), /noindex/);
  }
  assert.match((await get("/gop-y")).html, /Góp ý cho Cafe 448/);
  assert.match((await get("/chinh-sach")).html, /Nguồn ảnh minh hoạ/);
});

test("địa chỉ không có thì 404, địa chỉ cũ của trang quản trị và game được chuyển hướng", async () => {
  for (const path of ["/khong-co", "/blog/khong-co", "/menu/khong-co", "/assets/khong-co.js", "/uploads/khong-co.png"]) {
    assert.equal((await get(path)).status, 404, path);
  }
  assert.match((await get("/khong-co")).html, /name="robots" content="noindex/);
  const redirects = { "/quan-tri": "/admin", "/quan-tri/": "/admin", "/dao-gio-lanh": "/", "/blog/": "/blog", "/index.html": "/", "/menu/?a=1": "/menu?a=1" };
  for (const [from, to] of Object.entries(redirects)) {
    const { status, headers } = await get(from);
    assert.ok([301, 302].includes(status), `${from}: ${status}`);
    assert.equal(headers.get("location"), to, from);
  }
  assert.equal((await get("//evil.example/")).headers.get("location")?.startsWith("//") ?? false, false);
  assert.equal((await get("/%E0%A4%A")).status, 400);
});

test("trang món: 200, món mới chưa có chữ thì chưa mời Google lập chỉ mục; món ẩn thì 404", async () => {
  const items = (await app.api("/api/menu")).data;
  const item = items.find((entry) => entry.name === "Cà phê muối");
  const path = (await get("/menu")).html.match(/href="(\/menu\/[^"]*muoi[^"]*)"/)[1];
  assert.doesNotMatch((await get(path)).html, /content="noindex/);
  const cookie = await app.admin();
  const fresh = await app.api("/api/admin/menu", { method: "POST", cookie, body: { name: "Nước ép cần tây", category: "juice", price: 35000, galleryImages: [] } });
  assert.match((await get(`/menu/nuoc-ep-can-tay-${fresh.data.id}`)).html, /content="noindex, follow"/);
  const update = (changes) => app.api(`/api/admin/menu/${item.id}`, { method: "PUT", cookie, body: { ...item, ...changes } });
  assert.equal((await update({ introduction: "Cà phê phin với lớp kem muối." })).status, 200);
  const page = await get(path);
  assert.doesNotMatch(page.html, /content="noindex/);
  assert.match(page.html, /lớp kem muối/);
  assert.match((await get("/sitemap.xml")).html, new RegExp(path));
  await update({ status: "hidden" });
  assert.equal((await get(path)).status, 404);
  assert.doesNotMatch((await get("/sitemap.xml")).html, new RegExp(path));
});

test("sitemap, RSS, robots giữ tên miền thật; chưa có hàng thì không khai báo cửa hàng", async () => {
  const sitemap = (await get("/sitemap.xml")).html;
  const urls = pick(sitemap, /<loc>([^<]+)<\/loc>/g);
  for (const path of [...oldPages, ...newPages]) assert.ok(urls.includes(`https://cafe448.com${path}`), path);
  assert.ok(!urls.some((url) => /\/(shop|admin|gop-y)/.test(url)));
  assert.equal(new Set(urls).size, urls.length);
  assert.match((await get("/shop")).html, /content="noindex/);
  const rss = await get("/blog/rss.xml");
  assert.match(rss.headers.get("content-type"), /rss\+xml/);
  assert.equal(pick(rss.html, /<item>/g).length || rss.html.match(/<item>/g).length, Math.min(30, slugs.length)); // RSS chỉ lấy 30 bài mới nhất
  assert.match((await get("/robots.txt")).html, /Sitemap: https:\/\/cafe448\.com\/sitemap\.xml/);
  // Trình duyệt, trình đọc RSS và máy tìm kiếm vẫn tự hỏi /favicon.ico dù trang đã khai báo favicon.svg.
  const ico = await app.api("/favicon.ico", { raw: true });
  assert.equal(ico.status, 200);
  assert.match(ico.headers.get("content-type"), /icon/);
});

test("mọi địa chỉ trong sitemap đều mở được, cho lập chỉ mục và là địa chỉ chính", async () => {
  const urls = pick((await get("/sitemap.xml")).html, /<loc>([^<]+)<\/loc>/g);
  assert.ok(urls.length > 40, String(urls.length));
  for (const url of urls) {
    const { status, headers, html } = await get(new URL(url).pathname);
    assert.equal(status, 200, url);
    assert.doesNotMatch(headers.get("x-robots-tag") ?? "", /noindex/, url);
    assert.doesNotMatch(html, /name="robots" content="noindex/, url);
    assert.deepEqual(pick(html, /<link rel="canonical" href="([^"]+)"/g), [url]);
  }
});

test("bài chờ duyệt không lộ ra ở đâu cả: trang bài, trang blog, sitemap, RSS", async () => {
  const places = [];
  for (const path of ["/blog", "/sitemap.xml", "/blog/rss.xml", "/", "/api/blog"]) places.push((await get(path)).html);
  for (const slug of waiting) {
    assert.equal((await get(`/blog/${slug}`)).status, 404, slug);
    for (const html of places) assert.ok(!html.includes(`/blog/${slug}`) && !html.includes(`"${slug}"`), slug);
  }
});

test("nội dung bài viết không thoát ra khỏi khối dữ liệu, tiêu đề được mã hoá", async () => {
  const cookie = await app.admin();
  const saved = await app.api("/api/admin/cms/posts", {
    method: "POST", cookie,
    body: { title: 'Bài </script><script>alert("x")</script> $& thử', slug: "bai-thu-ma", format: "html", status: "published", platform: "web", topic: "cafe", body: "<p>Chữ &lt;/script&gt; <!-- --> $' trong bài.</p>" },
  });
  assert.equal(saved.status, 200);
  const { html } = await get("/blog/bai-thu-ma");
  assert.doesNotMatch(html, /<script>alert/);
  const data = JSON.parse(pick(html, /<script type="application\/json" id="initial-data">([\s\S]*?)<\/script>/g)[0]);
  assert.match(data["/blog/bai-thu-ma"].post.title, /<\/script>/);
  assert.match((await get("/blog")).html, /bai-thu-ma/, "bài mới hiện ngay trên trang blog");
});

test("trang HTML luôn được hỏi lại, file có mã băm được giữ lâu; máy chủ báo còn sống", async () => {
  const { headers, html } = await get("/");
  assert.equal(headers.get("cache-control"), "no-cache");
  // fetch của Node tự thêm Cache-Control: no-cache nên phải hỏi bằng http thường như trình duyệt.
  const again = await new Promise((done, fail) => {
    request(`${app.url}/`, { headers: { "If-None-Match": headers.get("etag") } }, (response) => done(response.resume())).on("error", fail).end();
  });
  assert.equal(again.statusCode, 304);
  const script = html.match(/<script type="module"[^>]* src="([^"]+)"/)[1];
  assert.match((await get(script)).headers.get("cache-control"), /immutable/);
  assert.equal((await get("/photos/mat-tien-448-tay-son.jpg")).status, 200);
  const health = await app.api("/healthz");
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
});

test("thiếu bản dựng thì báo rõ, không chạy nửa vời", async () => {
  const empty = mkdtempSync(join(tmpdir(), "trong-"));
  writeFileSync(join(empty, "x"), "");
  await assert.rejects(startApp({ production: true, env: { BUILD_DIR: empty } }), /npm run build/);
  rmSync(empty, { recursive: true });
});
