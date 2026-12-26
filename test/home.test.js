// Trang chủ là căn nhà 448: vỉa hè, tầng 1, cầu thang, tầng 2, ban công. Kệ "Hôm nay uống gì?" đổi theo ngày, khay "Chọn nhanh vài món" có đủ thẻ con.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { dayLabel, dayNumber, partOfDay, todaysPick } from "../src/utils/today.js";
import { isShopCategory } from "../src/menuCategories.js";
import { formatPrice } from "../src/utils/format.js";
import { appRoot, startApp } from "./helpers.js";

let app;
let html;
before(async () => {
  app = await startApp({ production: true });
  html = (await (await app.api("/", { raw: true })).text()).replaceAll("<!-- -->", "");
});
after(() => app.stop());

test("ngày mới bắt đầu lúc 0 giờ ở Hà Nội; mỗi ngày một món kế tiếp, hết thì quay lại", () => {
  const late = Date.parse("2026-12-24T23:59:59+07:00");
  assert.equal(dayLabel(late), "Thứ năm, 24/12");
  assert.equal(dayLabel(late + 1000), "Thứ sáu, 25/12");
  assert.equal(dayNumber(late + 1000), dayNumber(late) + 1);
  const seen = [0, 1, 2, 3].map((day) => todaysPick(["a", "b", "c"], late + day * 86_400_000));
  assert.equal(new Set(seen.slice(0, 3)).size, 3);
  assert.equal(seen[3], seen[0]);
});

test("trời đổi theo giờ Hà Nội: sáng, trưa, chiều, tối", () => {
  const at = (clock) => partOfDay(Date.parse(`2026-12-24T${clock}:00+07:00`));
  assert.deepEqual(["04:59", "05:00", "09:59", "10:00", "15:59", "16:00", "17:59", "18:00", "23:30"].map(at), ["night", "morning", "morning", "noon", "noon", "evening", "evening", "night", "night"]);
  assert.match(html, /class="house" data-time="(morning|noon|evening|night)"/);
});

test("đi qua năm phòng đúng thứ tự; bảng ngoài vỉa hè có ba món; ba bài viết đóng khung ở tầng 2; ban công có địa chỉ", () => {
  assert.deepEqual([...html.matchAll(/data-floor="([^"]+)"/g)].map(([, floor]) => floor), ["Vỉa hè", "Tầng 1", "Cầu thang", "Tầng 2", "Ban công"]);
  const part = (from, to) => html.slice(html.indexOf(from), html.indexOf(to));
  const street = part('id="trang-chu"', 'class="first-floor"');
  assert.match(street, /<h1>Cafe 448/);
  assert.equal(part('class="sidewalk-board"', 'class="facade"').match(/<li>/g).length, 3);
  assert.ok(street.includes('href="/menu"'), "không mở cửa vẫn vào thẳng menu được");
  assert.match(street, /href="tel:\d{10}"/, "gọi quán được ngay ở màn hình đầu");
  assert.ok(street.includes('href="/menu?xem=bang-phan"'), "bảng nhỏ ngoài vỉa hè dẫn tới bảng giá đủ 32 món");
  const upstairs = part('id="khong-gian"', 'id="ghe-quan"');
  assert.equal(upstairs.match(/class="wall-frame"/g).length, 3);
  assert.equal(upstairs.match(/href="\/blog\/[\w-]+"/g).length, 3);
  assert.equal(upstairs.match(/aria-pressed="/g).length, 4);
  const balcony = part('id="ghe-quan"', 'class="floor-rail"');
  for (const text of ["448 Tây Sơn", "tel:", "Mở Google Maps", 'href="/gop-y"']) assert.ok(balcony.includes(text), text);
});

test("màn hình đầu trên điện thoại: ảnh phòng thật, nút to nhất chỉ đường tới quán, giá thấp nhất lấy từ menu, bốn điều Giang đã kể", async () => {
  const street = html.slice(html.indexOf('id="trang-chu"'), html.indexOf('class="first-floor"'));
  assert.match(street, /<picture><source media="\(min-width: 641px\)"[^>]*\/><img[^>]*tang-2-ngang-[^>]*loading="eager"/i);
  const go = street.slice(street.indexOf('class="street-go'), street.indexOf('class="street-comforts'));
  assert.match(go, /^[^<]*<a class="button" href="https:\/\/maps\.google\.com\/\?cid=\d+"/, "nút đầu tiên là chỉ đường");
  for (const link of ['href="/menu"', 'href="tel:']) assert.ok(go.includes(link), link);
  const { data } = await app.api("/api/menu");
  const items = data.filter((item) => item.status === "active" && !isShopCategory(item.category));
  const cheapest = Math.min(...items.map((item) => Number(item.price)));
  assert.ok(street.includes(`Đồ uống từ ${formatPrice(cheapest)}.`), `giá thấp nhất ${cheapest}`);
  const told = readFileSync(join(appRoot, "content/seo/chuyen-quan.md"), "utf8");
  assert.ok(told.includes("có wifi, nhiều ổ cắm điện, để xe thoải mái, được dừng chờ đỗ ô tô"));
  assert.equal(street.slice(street.indexOf('class="street-comforts')).split("</ul>")[0].match(/<li>/g).length, 4);
  assert.equal(street.match(/<h1>/g).length, 1);
});

test("kệ có năm nhóm món và con lật đật, mỗi ô có món gợi ý; ly vẽ tay đựng đúng màu nước của món đó", () => {
  const shelf = html.slice(html.indexOf('class="cubbies"'), html.indexOf('id="chon-nhanh"'));
  assert.equal(shelf.match(/class="cubby is-/g).length, 6);
  assert.equal(shelf.match(/Hôm nay thử/g).length, 5);
  for (const path of ["/menu/ca-phe", "/menu/nuoc-ep", "/menu/sinh-to", "/menu/tra", "/menu/sua-chua"]) assert.ok(shelf.includes(`href="${path}"`), path);
  assert.ok(!shelf.includes("<img"), "kệ chỉ có bản vẽ, không lẫn ảnh chụp");
  const colors = new Map([...readFileSync(join(appRoot, "src/components/menu/Toon.jsx"), "utf8").matchAll(/^ {2}"?([\w-]+)"?: \{ (?:kind: "\w+", )?c: "(#\w+)"/gm)].map(([, slug, color]) => [slug, color]));
  const cubbies = shelf.split('class="cubby is-').slice(1, 6);
  for (const cubby of cubbies) {
    const [, slug] = cubby.match(/class="cubby-pick" href="\/menu\/([\w-]+?)(?:-\d+)?"/);
    assert.ok(colors.has(slug), `${slug} chưa có màu nước trong DRINKS`);
    assert.ok(cubby.includes(`--drink:${colors.get(slug)}`), slug);
  }
});

test("chọn nhanh: mười món trong bảng, khay của món đầu có bốn ảnh và các thẻ con", () => {
  const picks = html.slice(html.indexOf('id="chon-nhanh"'), html.indexOf('id="dat-truoc"'));
  assert.equal(picks.match(/data-item="/g).length, 10);
  const tray = picks.slice(picks.indexOf('class="tray"'));
  assert.equal(tray.slice(tray.indexOf('class="tray-photos"')).split("</section>")[0].match(/<img/g).length, 4);
  for (const kind of ["is-photos", "is-head", "is-glass", "is-energy"]) assert.ok(tray.includes(`tray-card ${kind}`), kind);
  assert.equal(tray.match(/tray-card is-about/g).length, 3);
  assert.match(tray, /<dt>kcal<\/dt><dd>\d+<\/dd>/);
});
