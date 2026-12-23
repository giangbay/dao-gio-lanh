// Trang riêng của từng nhóm món (/menu/tra) và trang món làm mẫu: có chữ sẵn, có trong sitemap, liên kết cũ còn chạy.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, before, test } from "node:test";
import { STOCK_PHOTOS } from "../src/stockPhotos.js";
import { startApp } from "./helpers.js";

const GROUPS = { "ca-phe": "Cà phê", "nuoc-ep": "Nước ép trái cây", "sinh-to": "Sinh tố", tra: "Trà", "sua-chua": "Sữa chua &amp; nhâm nhi" };
let app;
before(async () => { app = await startApp({ production: true }); });
after(() => app.stop());

const get = async (path) => {
  const response = await app.api(path, { raw: true, redirect: "manual" });
  return { status: response.status, headers: response.headers, html: (await response.text()).replaceAll("<!-- -->", "") };
};
const ldOf = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => JSON.parse(match[1]));

test("mỗi nhóm món có trang riêng: tiêu đề có giá thật, đủ món, câu hỏi và dữ liệu cho Google", async () => {
  const { data: menu } = await app.api("/api/menu");
  const titles = new Set();
  for (const [slug, label] of Object.entries(GROUPS)) {
    const path = `/menu/${slug}`;
    const { status, html } = await get(path);
    assert.equal(status, 200, path);
    const title = /<title>([^<]+)<\/title>/.exec(html)[1];
    assert.ok(title.startsWith(`${label} ở 448 Tây Sơn: `) && title.length < 80, title);
    titles.add(title);
    assert.ok(html.includes(`<link rel="canonical" href="https://cafe448.com${path}"`), path);
    assert.doesNotMatch(html, /content="noindex/, path);
    assert.equal(html.match(/<h1[ >]/g).length, 1, path);
    const [section, faq, crumbs] = ldOf(html);
    const names = section.hasMenuSection.flatMap((part) => part.hasMenuItem.map(({ name }) => name));
    assert.ok(names.length > 0 && names.every((name) => html.includes(name)), path);
    assert.deepEqual(names, menu.filter(({ name }) => names.includes(name)).map(({ name }) => name));
    assert.ok(faq.mainEntity.length >= 4 && faq.mainEntity.every(({ acceptedAnswer }) => acceptedAnswer.text.length > 20), path);
    assert.deepEqual(crumbs.itemListElement.map(({ item }) => item.replace("https://cafe448.com", "")), ["/", "/menu", path]);
  }
  assert.equal(titles.size, 5);
});

test("sitemap có năm nhóm và chỉ các món đã có chữ để đọc; món lạ trả 404", async () => {
  const { html: xml } = await get("/sitemap.xml");
  const paths = [...xml.matchAll(/<loc>https:\/\/cafe448\.com([^<]*)<\/loc>/g)].map((match) => match[1]);
  for (const slug of Object.keys(GROUPS)) assert.ok(paths.includes(`/menu/${slug}`), slug);
  const items = paths.filter((path) => /^\/menu\/.+-\d+$/.test(path));
  assert.deepEqual(items.map((path) => path.replace(/-\d+$/, "")), ["/menu/nuoc-ep-chanh-leo"]);
  const sample = await get(items[0]);
  assert.doesNotMatch(sample.html, /content="noindex/);
  assert.match(sample.html, /Về nước ép chanh leo/);
  assert.equal(ldOf(sample.html).at(-1).itemListElement.length, 4);
  assert.equal((await get("/menu/tra-khong-co")).status, 404);
});

test("ảnh nhóm món tên cũ chuyển sang tên mới, ảnh mới tải được", async () => {
  const old = await get("/photos/minh-hoa/nhom-tea-800.webp");
  assert.equal(old.status, 301);
  assert.equal(old.headers.get("location"), "/photos/minh-hoa/menu-tra-800.webp");
  assert.equal((await get("/photos/minh-hoa/menu-tra-800.webp")).status, 200);
});

// Tên ảnh, bỏ cỡ ảnh: /photos/minh-hoa/dau-tra-800.webp → dau-tra
const photosIn = (html) => [...html.matchAll(/<img[^>]*?src="([^"]+\.(?:webp|jpg))"/g)].map((match) => match[1].split("/").at(-1).replace(/(-\d+)?\.\w+$/, ""));

test("không trang mới nào dùng một ảnh hai lần, và mỗi bài viết có ảnh bìa riêng", async () => {
  const { html: xml } = await get("/sitemap.xml");
  const sample = /\/menu\/nuoc-ep-chanh-leo-\d+/.exec(xml)[0];
  for (const path of ["/chinh-sach", sample, ...Object.keys(GROUPS).map((slug) => `/menu/${slug}`)]) {
    const photos = photosIn((await get(path)).html);
    assert.ok(photos.length >= 3, `${path} có ${photos.length} ảnh`);
    assert.deepEqual(photos.filter((photo, index) => photos.indexOf(photo) !== index), [], path);
  }
  const { data: posts } = await app.api("/api/blog");
  const covers = posts.map(({ cover }) => cover);
  assert.equal(new Set(covers).size, covers.length, covers.join(" "));
});

test("ảnh minh hoạ lấy từ nhiều nguồn, ảnh nào cũng có tệp và ghi nguồn", async () => {
  const entries = Object.entries(STOCK_PHOTOS);
  assert.ok(new Set(entries.map(([, { source }]) => source)).size >= 4);
  const { html } = await get("/chinh-sach");
  for (const [key, { widths, link, by }] of entries) {
    assert.ok(by && html.includes(link), key);
    for (const width of widths) assert.ok(existsSync(new URL(`../public/photos/minh-hoa/${key}-${width}.webp`, import.meta.url)), `${key}-${width}`);
  }
});
