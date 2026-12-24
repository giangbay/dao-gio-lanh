// Ba trang Không gian, Về quán, Ghé quán: đủ nội dung, không lặp ảnh, số liệu lấy từ dữ liệu thật.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { CAFE, CLOSES, OPENS } from "../src/data/cafe.js";
import { BEVERAGE_CATEGORIES } from "../src/menuCategories.js";
import { startApp } from "./helpers.js";

let app;
before(async () => { app = await startApp({ production: true }); });
after(() => app.stop());

const page = async (path) => (await (await app.api(path, { raw: true })).text()).replaceAll("<!-- -->", "");
const part = (html, from, to) => html.slice(html.indexOf(from), html.indexOf(to, html.indexOf(from)));
const photosIn = (html) => [...html.matchAll(/<img[^>]*?src="\/photos\/web\/([\w-]+?)-\d+\.webp"/g)].map((match) => match[1]);

test("Không gian: bốn chỗ ngồi trên bản vẽ ứng với bốn dòng trong bảng, chỉ một chỗ lên đèn; mô hình 3D vẫn còn", async () => {
  const html = await page("/space");
  const cut = part(html, 'class="cut-section"', 'id="tham-quan-3d"');
  assert.equal(cut.match(/class="seat-dot"/g).length, 4);
  assert.equal(cut.match(/aria-expanded="/g).length, 4);
  assert.equal(cut.match(/class="zone" data-on="true"/g).length, 1);
  for (const seat of ["Quầy bar chữ U, tầng 1", "Bàn cao, tầng 1", "Sofa và bàn dài, tầng 2", "Cây hoa đào và ban công"]) assert.ok(cut.includes(`>${seat}</button>`), seat);
  assert.match(html, /id="goc-chia-se"/, "phần góp ý vẫn còn");
});

test("Về quán: các con số đúng với dữ liệu, bấm được hai con lật đật", async () => {
  const html = await page("/story");
  const total = BEVERAGE_CATEGORIES.reduce((sum, { value }) => sum + CAFE.menu.find(({ id }) => id === value).items.length, 0);
  assert.deepEqual([...html.matchAll(/<span class="plate" aria-hidden="true">(\d+)<\/span><\/figure>/g)].map(([, number]) => Number(number)), [448, 2, 1, total]);
  const groups = part(html, 'class="hook-groups"', "</ul>");
  assert.equal([...groups.matchAll(/<b>(\d+)<\/b>/g)].reduce((sum, [, count]) => sum + Number(count), 0), total);
  assert.equal(html.match(/aria-label="Đẩy con lật đật/g).length, 2);
});

test("Ghé quán: trên cửa có giờ, địa chỉ, số gọi, bản đồ; đủ ba bước vào quán, ba phiếu, bốn câu hỏi", async () => {
  const html = await page("/visit");
  const door = part(html, 'class="doorfront"', "</section>");
  for (const text of [OPENS, CLOSES, "448 Tây Sơn", "tel:", "facebook.com/448tayson", 'href="/gop-y"', "google.com/maps/embed", "Xem đường đến quán"]) assert.ok(door.includes(text), text);
  assert.equal(part(html, 'class="way-in"', "</section>").match(/<li>/g).length, 3);
  assert.equal(part(html, 'class="ticket-rail"', "</section>").match(/<li>/g).length, 3);
  assert.equal(html.match(/<details/g).length, 4);
  assert.match(html, /href="\/chinh-sach"/);
});

test("không ảnh thật nào của quán hiện hai lần trên cùng một trang", async () => {
  for (const path of ["/", "/space", "/story", "/visit"]) {
    const photos = photosIn(await page(path));
    assert.ok(photos.length > 0, path);
    assert.equal(new Set(photos).size, photos.length, `${path}: ${photos.join(", ")}`);
  }
});
