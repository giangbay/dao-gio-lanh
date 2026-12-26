// Blog dàn trang kiểu tạp chí: chia bài không mất chữ, ba khuôn đầu bài, câu trích thật, trang nhất theo chuyên mục.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { arrange, layoutOf, splitArticle, textOf } from "../src/utils/article.js";
import ADS from "../src/data/ads.json" with { type: "json" };
import { topicOf, TOPICS } from "../src/data/blogTopics.js";
import STORIES from "../src/data/menuStories.json" with { type: "json" };
import { STOCK_PHOTOS } from "../src/data/stockPhotos.js";
import { startApp } from "./helpers.js";

let app;
let posts; // mọi bài đang hiện trên web, đủ nội dung
before(async () => {
  app = await startApp({ production: true });
  const cards = (await app.api("/api/blog")).data;
  posts = new Map(await Promise.all(cards.map(async ({ slug }) => [slug, (await app.api(`/api/blog/${slug}`)).data.post])));
});
after(() => app.stop());

const page = async (path) => (await (await app.api(path, { raw: true })).text()).replaceAll("<!-- -->", "");
const undo = (html) => html.replace(/<h2 id="muc-[^"]*"/g, "<h2").replaceAll('<div class="prose-table" tabindex="0" role="group" aria-label="Bảng">', "").replaceAll("</table></div>", "</table>");

test("chia bài theo đề mục: ghép lại đủ nguyên văn, mỗi phần có đường dẫn riêng", () => {
  for (const [slug, post] of posts) {
    const { lead, sections } = splitArticle(post.html);
    assert.equal(undo([lead, ...sections.map(({ html }) => html)].join("")).replace(/\s+/g, ""), post.html.replace(/\s+/g, ""), slug);
    assert.equal(new Set(sections.map(({ id }) => id)).size, sections.length, slug);
    assert.ok(textOf(lead).length > 40, `${slug} cần đoạn mở đầu`);
  }
});

test("đề mục nằm trong trích dẫn hay khung không bị cắt đôi; bài không có đề mục vẫn hiện đủ", () => {
  const html = "<p>Mở</p><blockquote><h2>Trong khung</h2><p>a</p></blockquote><h2>Một &amp; hai</h2><p>b<br />c</p><h2>Một &amp; hai</h2><table><tr><td>1</td></tr></table>";
  const { lead, sections } = splitArticle(html);
  assert.match(lead, /Trong khung/);
  assert.deepEqual(sections.map(({ title, id, isWide }) => [title, id, isWide]), [["Một & hai", "muc-mot-hai", false], ["Một & hai", "muc-mot-hai-2", true]]);
  assert.deepEqual(splitArticle("<p>Chỉ có chữ.</p>"), { lead: "<p>Chỉ có chữ.</p>", sections: [] });
});

test("câu trích là câu có thật trong bài và đứng ngay sau phần có câu đó", () => {
  let quoted = 0;
  for (const [slug, post] of posts) {
    if (!post.quote) continue;
    quoted += 1;
    const article = splitArticle(post.html);
    assert.ok(textOf(post.html).includes(post.quote), `${slug}: câu trích không có trong bài`);
    const { quoteAt } = arrange(post, article);
    assert.ok(article.lead.includes("<p") && Number.isInteger(quoteAt), slug);
  }
  assert.ok(quoted >= 50, `mới có ${quoted} câu trích`);
});

test("ba khuôn đầu bài theo loại bài; không ảnh gốc nào khai báo hai lần", () => {
  const layout = (slug) => layoutOf(posts.get(slug));
  assert.equal(layout("tra-gung-cong-dung"), "mon");
  assert.equal(layout("vitamin-c-trong-nuoc-ep"), "cam-nang");
  assert.equal(layout("khong-gian-cafe-448-tay-son"), "quan");
  assert.equal(layoutOf({ cover: "/uploads/2026-12/00000000000000000000.webp" }), "quan");
  const links = Object.values(STOCK_PHOTOS).map(({ link }) => link);
  assert.equal(new Set(links).size, links.length);
});

test("mỗi bài có ít nhất ba ảnh xen với nội dung, không ảnh nào hiện hai lần trên trang", async () => {
  for (const slug of posts.keys()) {
    const html = await page(`/blog/${slug}`);
    const reader = html.slice(html.indexOf('class="reader-box"'), html.indexOf('class="reader-right"'));
    const inArticle = [...reader.slice(0, reader.includes('class="reader-drinks"') ? reader.indexOf('class="reader-drinks"') : undefined).matchAll(/<img/g)].length;
    assert.ok(inArticle >= 3, `${slug} mới có ${inArticle} ảnh`);
    const photos = [...html.matchAll(/<img[^>]*? src="([^"]+?)-\d+\.webp"/g)].map(([, src]) => src);
    assert.deepEqual(photos.filter((src, index) => photos.indexOf(src) !== index), [], slug);
  }
});

test("trang bài: khung cuộn, mục lục, món để gọi, chỗ quảng cáo, nguồn tham khảo và lời nhắc", async () => {
  const html = await page("/blog/tra-gung-cong-dung");
  assert.equal(html.match(/<h1/g).length, 1);
  assert.match(html, /class="reader-box" data-scroll-box="" tabindex="0"/i);
  assert.match(html, /class="mag-toc"/);
  assert.match(html, /class="mag-hero is-mon"/);
  assert.match(html, /<blockquote class="mag-quote">Gừng cũng không phải nguồn vitamin/);
  assert.match(html, /aria-label="Thêm Trà gừng vào giỏ"/);
  assert.match(html, /class="ad-slot" aria-label="Giới thiệu của quán"/);
  assert.match(html, /mag-sources[\s\S]*Nguồn tham khảo[\s\S]*không thay lời khuyên của bác sĩ/);
  assert.doesNotMatch(await page("/blog/khong-gian-cafe-448-tay-son"), /không thay lời khuyên của bác sĩ/);
});

test("quảng cáo khai báo đủ thông tin; còn trống thì không ghi chữ Quảng cáo", async () => {
  for (const ad of Object.values(ADS).flat()) {
    for (const key of ["image", "alt", "link", "sponsor"]) assert.ok(ad[key], key);
    assert.match(ad.link, /^https:\/\//);
  }
  if (ADS["bai-viet"].length === 0) assert.doesNotMatch(await page("/blog/tra-gung-cong-dung"), /Quảng cáo của/);
});

test("ba danh mục: nhãn cũ được xếp đúng chỗ", () => {
  const name = (tag) => topicOf({ tag }).name;
  assert.deepEqual(["Công dụng", "Dinh dưỡng", "Đồ uống", "Menu", "", "Quán", "Không gian", "Sự kiện", "Cộng đồng"].map(name),
    ["Dinh dưỡng", "Dinh dưỡng", "Bài đọc", "Bài đọc", "Bài đọc", "Cộng đồng", "Cộng đồng", "Cộng đồng", "Cộng đồng"]);
  for (const { slug } of TOPICS) assert.ok([...posts.values()].some((post) => topicOf(post).slug === slug), slug);
});

test("trang Blog: đủ mọi bài trên một trang, mỗi bài hiện một lần, mục lục nào cũng dẫn tới một phần có id", async () => {
  const html = await page("/blog");
  const main = html.slice(html.indexOf('class="blog-page"'), html.indexOf('class="site-foot"'));
  assert.match(main, /<h1 class="visually-hidden">Blog Cafe 448<\/h1>/);
  const links = [...main.matchAll(/href="(\/blog\/[^"]+)"/g)].map(([, href]) => href);
  assert.deepEqual([...links].sort(), [...posts.keys()].map((slug) => `/blog/${slug}`).sort());
  const rows = main.split('class="tile is-row"').slice(1).map((part) => part.slice(0, part.indexOf("</article>")));
  assert.ok(rows.length >= 30);
  for (const row of rows) {
    assert.match(row, /<img/);
    assert.match(row, /topic-chip is-(?:bai-doc|dinh-duong|cong-dong)"/);
  }
  const index = main.slice(main.indexOf('class="section-index"')).split("</nav>")[0];
  const stops = [...index.matchAll(/href="#([\w-]+)"/g)].map(([, id]) => id);
  assert.ok(stops.length >= 8, stops.join(" "));
  for (const id of [...stops, ...TOPICS.map(({ slug }) => slug)]) assert.equal(main.split(` id="${id}"`).length, 2, `phần #${id}`);
  assert.match(html, /<link rel="canonical" href="https:\/\/cafe448\.com\/blog"/);
});

test("trang món: món trước và món sau là thẻ có ảnh, tên, giá; trang danh sách nào cũng dùng thẻ có bộ ảnh xoè", async () => {
  const tea = await page("/menu/tra");
  assert.equal(tea.match(/<ul class="fan"/g).length, 7);
  const all = await page("/menu");
  assert.equal(all.match(/<ul class="fan"/g).length, 32);
  assert.ok(all.split('<ul class="fan"').slice(1).every((part) => part.split("</ul>")[0].match(/<img/g).length === 1), "ảnh bên cạnh chỉ tải khi cuộn tới");
  const turn = await page(/href="(\/menu\/tra-gung-\d+)"/.exec(tea)[1]);
  assert.match(turn, /class="recipe"/);
  assert.doesNotMatch(turn, /aria-label="(Cỡ|Phần)"/, "quán đang bán một cỡ ly nên công thức không cho chọn cỡ");
  const cards = turn.slice(turn.indexOf('class="product-turn"')).split("</nav>")[0];
  assert.match(cards, /Món trước<\/small><a[^>]*>Trà dâu<\/a><b>25\.000đ[\s\S]*Món sau<\/small><a[^>]*>Trà Thái xanh<\/a><b>35\.000đ/);
  assert.equal(cards.match(/<img/g).length, 2);
});

test("nguồn hàng chỉ ghi điều chủ quán đã kể", async () => {
  assert.deepEqual(Object.keys(STORIES).filter((key) => STORIES[key].sourcing).sort(), ["coffee", "juice", "smoothie"]);
  assert.match(await page("/menu/ca-phe"), /Quán lấy hàng ở đâu<\/h3><p>Cà phê của quán lấy từ xưởng/);
  assert.match(await page("/menu/nuoc-ep"), /chợ đầu mối của thành phố/);
  assert.doesNotMatch(await page("/menu/tra"), /Quán lấy hàng ở đâu/);
});

test("chia sẻ bài lên mạng xã hội hiện đúng ảnh bìa của bài, không phải ảnh chung của quán", async () => {
  for (const [slug, post] of posts) {
    assert.ok(post.cover, `${slug} cần ảnh bìa`);
    const html = await page(`/blog/${slug}`);
    const cover = `https://cafe448.com${post.cover}`;
    assert.match(html, new RegExp(`<meta property="og:image" content="${cover.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`), slug);
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].flatMap(([, json]) => JSON.parse(json));
    assert.equal(blocks.find((entry) => entry["@type"] === "BlogPosting")?.image, cover, slug);
  }
});
