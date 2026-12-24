import { readFile } from "node:fs/promises";
// Trang riêng của từng nhóm món (/menu/tra) và trang món làm mẫu: có chữ sẵn, có trong sitemap, liên kết cũ còn chạy.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, before, test } from "node:test";
import { BEVERAGE_CATEGORIES } from "../src/menuCategories.js";
import { getMenuItemPath, slugifyMenuName } from "../src/menuSlug.js";
import { MAX_PHOTOS, postsAbout, productGuide, productPhotos, similarProducts } from "../src/data/productGuides.js";
import { STOCK_PHOTOS } from "../src/data/stockPhotos.js";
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

test("sitemap có năm nhóm và đủ 32 món; món lạ trả 404", async () => {
  const { html: xml } = await get("/sitemap.xml");
  const paths = [...xml.matchAll(/<loc>https:\/\/cafe448\.com([^<]*)<\/loc>/g)].map((match) => match[1]);
  for (const slug of Object.keys(GROUPS)) assert.ok(paths.includes(`/menu/${slug}`), slug);
  const items = paths.filter((path) => /^\/menu\/.+-\d+$/.test(path));
  assert.equal(items.length, 32);
  const sample = await get(items.find((path) => path.includes("chanh-leo")));
  assert.doesNotMatch(sample.html, /content="noindex/);
  assert.doesNotMatch(sample.html, /Về nước ép chanh leo/);
  // Thứ tự: thẻ đặt, món trước và món sau, kể về món, rồi mới tới món tương ứng và bài đọc.
  const order = ["class=\"buy\"", "class=\"product-about\"", "id=\"mon-tuong-ung\"", "id=\"doc-ve-mon\"", "class=\"product-reviews\""].map((mark) => sample.html.indexOf(mark));
  assert.ok(order.every((at, index) => at > 0 && (index === 0 || at > order[index - 1])), order.join());
  assert.equal(sample.html.split('class="product-frame')[0].includes("product-price"), false);
  assert.equal(sample.html.match(/<svg class="toon"/g).length, 3);
  assert.equal(ldOf(sample.html).at(-1).itemListElement.length, 4);
  assert.equal((await get("/menu/tra-khong-co")).status, 404);
});

test("món nào cũng có 3 đến 5 ảnh, chữ giới thiệu và ít nhất 2 bài nói về công dụng", async () => {
  const { data: menu } = await app.api("/api/menu");
  const { data: posts } = await app.api("/api/blog");
  const benefits = posts.filter(({ tag }) => tag === "Công dụng");
  for (const item of menu) {
    const photos = productPhotos(item);
    assert.ok(photos.length >= 3 && photos.length <= MAX_PHOTOS, `${item.name}: ${photos.length} ảnh`);
    assert.ok(productGuide(item), item.name);
    assert.equal(similarProducts(item, menu).items.length, 3, item.name);
    assert.ok(postsAbout(item, benefits, 9).length >= 2, `${item.name} có ${postsAbout(item, benefits, 9).length} bài công dụng`);
  }
  const names = new Set(menu.map(({ name }) => slugifyMenuName(name)));
  for (const post of benefits) for (const name of post.items) assert.ok(names.has(name), `${post.slug} ghi món lạ ${name}`);
});

test("trang nhóm: thanh nhóm đứng đầu trang, có chuyện nguồn gốc; trang món có nút topping và cột bài viết", async () => {
  for (const slug of Object.keys(GROUPS)) {
    const { html } = await get(`/menu/${slug}`);
    assert.ok(html.indexOf('class="menu-bar"') < html.indexOf('class="menu-head'), slug);
    assert.match(html, /id="chuyen"[\s\S]*Vì sao có trong menu[\s\S]*Nguồn: /, slug);
  }
  const { data: menu } = await app.api("/api/menu");
  const page = (name) => get(getMenuItemPath(menu.find((item) => item.name === name)));
  const { html } = await page("Trà gừng");
  assert.match(html, /Thêm topping <b>\+5\.000đ/);
  assert.match(html, /Đọc về món này<\/h2>(<ul>)?(<li>[\s\S]*?<\/li>){2}/);
  assert.doesNotMatch((await page("Hướng dương")).html, /Thêm topping/);
});

test("ảnh nhóm món tên cũ chuyển sang tên mới, ảnh mới tải được", async () => {
  const old = await get("/photos/minh-hoa/nhom-tea-800.webp");
  assert.equal(old.status, 301);
  assert.equal(old.headers.get("location"), "/photos/minh-hoa/menu-tra-800.webp");
  assert.equal((await get("/photos/minh-hoa/menu-tra-800.webp")).status, 200);
});

// Tên ảnh, bỏ cỡ ảnh: /photos/minh-hoa/dau-tra-800.webp → dau-tra
// Cột ảnh nhỏ cạnh ảnh món là lối bấm tới chính các ảnh đó nên không tính là lặp.
const photosIn = (html) => [...html.replace(/<ul class="gallery-thumbs">[\s\S]*?<\/ul>/, "").matchAll(/<img[^>]*?src="([^"]+\.(?:webp|jpg))"/g)].map((match) => match[1].split("/").at(-1).replace(/(-\d+)?\.\w+$/, ""));

test("thẻ câu hỏi cùng nhóm: chung một tên nên mở thẻ này thì thẻ kia đóng, lúc đầu chỉ mở thẻ đầu", async () => {
  const names = new Set();
  for (const path of [...Object.keys(GROUPS).map((slug) => `/menu/${slug}`), "/visit"]) {
    const { html } = await get(path);
    const cards = [...html.split('class="faq"')[1].matchAll(/<details([^>]*)>/g)].map(([, attributes]) => attributes);
    assert.ok(cards.length >= 3, path);
    const own = new Set(cards.map((attributes) => /name="([^"]+)"/.exec(attributes)?.[1]));
    assert.equal(own.size, 1, path);
    assert.deepEqual(cards.map((attributes) => /\bopen\b/.test(attributes)), cards.map((_, index) => index === 0), path);
    names.add([...own][0]);
  }
  assert.equal(names.size, 6);
});

test("không trang mới nào dùng một ảnh hai lần, và mỗi bài viết có ảnh bìa riêng", async () => {
  const { html: xml } = await get("/sitemap.xml");
  const items = [...xml.matchAll(/\/menu\/[a-z-]+-\d+/g)].map(([path]) => path);
  for (const path of ["/chinh-sach", ...items, ...Object.keys(GROUPS).map((slug) => `/menu/${slug}`)]) {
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

test("mỗi đoạn kể về món có một hình hoạt hoạ, cảnh có thật và không lặp trong một trang", async () => {
  const guides = JSON.parse(await readFile(new URL("../src/data/productGuides.json", import.meta.url), "utf8"));
  const drawing = await readFile(new URL("../src/components/menu/Toon.jsx", import.meta.url), "utf8");
  const namesIn = (start, end) => new Set([...drawing.split(start)[1].split(end)[0].matchAll(/^ {2}"?([\w-]+)"?: (?:\(|\{)/gm)].map(([, name]) => name));
  const scenes = namesIn("const SCENES = {", "\n};");
  const things = namesIn("const THINGS = {", "\n};");
  const drinks = namesIn("const DRINKS = {", "\n};");
  const people = namesIn("const PEOPLE = {", "\n};");
  for (const [slug, { about }] of Object.entries(guides)) {
    assert.ok(drinks.has(slug), `chưa vẽ ly ${slug}`);
    const names = about.map(([title, , scene]) => {
      const [name, ...details] = scene.split(" ");
      assert.ok(scenes.has(name), `${slug}, ${title}: không có cảnh ${name}`);
      for (const detail of details) assert.ok([things, drinks, people].some((set) => set.has(detail.replace(/^no-/, ""))) || ["cup", "mug", "bowl", "fruit"].includes(detail), `${slug}, ${title}: không có ${detail}`);
      return name;
    });
    assert.equal(new Set(names).size, names.length, `${slug} dùng một cảnh hai lần`);
  }
});

test("ảnh trên thẻ món chỉ để xem: không ảnh nào là liên kết, tên món mới mở trang món", async () => {
  for (const path of ["/menu", "/menu/tra"]) {
    const { html } = await get(path);
    const cards = html.split('class="drink-photo"').slice(1).map((part) => part.split('class="drink-copy"'));
    assert.ok(cards.length >= 7, path);
    for (const [photo, copy] of cards) {
      assert.doesNotMatch(photo, /<a /, path);
      assert.match(copy, /^[^]*?<a [^>]*href="\/menu\//, path);
    }
  }
  // Trang chủ: ảnh trong khay chỉ để đổi ảnh, đường vào trang món nằm ở thẻ tên.
  const [, photos, head] = (await get("/")).html.split(/class="tray-photos"|class="tray-card is-head"/);
  assert.doesNotMatch(photos, /<a /);
  assert.match(head, /<a [^>]*href="\/menu\//);
});

test("bảng phấn ở trang menu: có nút chuyển, nhóm món nào cũng có hình vẽ và có chỗ trên bảng", async () => {
  const { html } = await get("/menu");
  assert.match(html, /aria-pressed="true"[^>]*>Xem ảnh món</);
  assert.match(html, /aria-pressed="false"[^>]*>Xem bảng giá</);
  const drawings = await readFile(new URL("../src/components/menu/ChalkDrawings.jsx", import.meta.url), "utf8");
  const styles = await readFile(new URL("../src/styles/chalk.css", import.meta.url), "utf8");
  for (const { value } of BEVERAGE_CATEGORIES) {
    assert.match(drawings.split("const DRAWINGS = ")[1], new RegExp(`\\b${value}: `), value);
    assert.match(styles, new RegExp(`\\[data-group="${value}"\\] \\{ grid-area`), value);
  }
});
