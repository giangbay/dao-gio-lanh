// Blog dàn trang kiểu tạp chí: chia bài không mất chữ, ba khuôn đầu bài, câu trích thật, trang nhất theo chuyên mục.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { arrange, layoutOf, splitArticle, textOf } from "../src/article.js";
import STORIES from "../src/menuStories.json" with { type: "json" };
import { STOCK_PHOTOS } from "../src/stockPhotos.js";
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

test("câu trích là câu có thật trong bài và luôn có chỗ hiện", () => {
  let quoted = 0;
  for (const [slug, post] of posts) {
    if (!post.quote) continue;
    quoted += 1;
    assert.ok(textOf(post.html).replace(/\s+/g, " ").includes(post.quote), `${slug}: câu trích không có trong bài`);
    assert.notEqual(arrange(post, splitArticle(post.html), true).quoteAt, undefined, slug);
  }
  assert.ok(quoted >= 50, `mới có ${quoted} câu trích`);
});

test("ba khuôn đầu bài theo loại bài; ảnh giữa bài không dùng lại ảnh khác", () => {
  const layout = (slug) => layoutOf(posts.get(slug));
  assert.equal(layout("tra-gung-cong-dung"), "mon");
  assert.equal(layout("vitamin-c-trong-nuoc-ep"), "cam-nang");
  assert.equal(layout("khong-gian-cafe-448-tay-son"), "quan");
  assert.equal(layoutOf({ cover: "/uploads/2026-12/00000000000000000000.webp" }), "quan");
  const links = Object.values(STOCK_PHOTOS).map(({ link }) => link);
  assert.equal(new Set(links).size, links.length);
});

test("trang bài: một tiêu đề, có mục lục, món để gọi, nguồn tham khảo và lời nhắc; không ảnh nào hiện hai lần", async () => {
  for (const slug of ["tra-gung-cong-dung", "vitamin-c-trong-nuoc-ep", "khong-gian-cafe-448-tay-son", "cafe-448-tay-son-o-dau", "menu-bang-gia-cafe-448"]) {
    const html = await page(`/blog/${slug}`);
    assert.equal(html.match(/<h1/g).length, 1, slug);
    assert.match(html, /class="mag-toc"/, slug);
    const photos = [...html.matchAll(/<img[^>]*? src="([^"]+?)-\d+\.webp"/g)].map(([, src]) => src);
    assert.deepEqual(photos.filter((src, index) => photos.indexOf(src) !== index), [], slug);
  }
  const html = await page("/blog/tra-gung-cong-dung");
  assert.match(html, /class="mag-hero is-mon"/);
  assert.match(html, /<blockquote class="mag-quote">Gừng cũng không phải nguồn vitamin/);
  assert.match(html, /aria-label="Thêm Trà gừng vào giỏ"/);
  assert.match(html, /mag-sources[\s\S]*Nguồn tham khảo[\s\S]*không thay lời khuyên của bác sĩ/);
});

test("trang Blog: mỗi bài hiện một lần, có đủ chuyên mục và năm loại đồ uống", async () => {
  const html = await page("/blog");
  const main = html.slice(html.indexOf('class="mag-front"'), html.indexOf('class="blog-next"'));
  const links = [...main.matchAll(/href="(\/blog\/[^"]+)"/g)].map(([, href]) => href);
  assert.ok(links.length >= 30);
  assert.equal(new Set(links).size, links.length);
  for (const name of ["Cà phê", "Nước ép", "Sinh tố", "Trà", "Sữa chua và hạt"]) assert.match(main, new RegExp(`<h3>${name}</h3>`));
  for (const tag of ["Công dụng", "Đồ uống", "Menu"]) assert.ok(main.includes(`/blog?chu-de=${encodeURIComponent(tag)}`), tag);
  assert.match(html, /<link rel="canonical" href="https:\/\/cafe448\.com\/blog"/);
});

test("nguồn hàng chỉ ghi điều chủ quán đã kể", async () => {
  assert.deepEqual(Object.keys(STORIES).filter((key) => STORIES[key].sourcing).sort(), ["coffee", "juice", "smoothie"]);
  assert.match(await page("/menu/ca-phe"), /Quán lấy hàng ở đâu<\/h3><p>Cà phê của quán lấy từ xưởng/);
  assert.match(await page("/menu/nuoc-ep"), /chợ đầu mối của thành phố/);
  assert.doesNotMatch(await page("/menu/tra"), /Quán lấy hàng ở đâu/);
});
