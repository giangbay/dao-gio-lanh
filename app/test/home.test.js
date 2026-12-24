// Trang chủ: kệ "Hôm nay uống gì?" đổi theo ngày, khay "Chọn nhanh vài món" có đủ thẻ con.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { SHELF_PHOTOS } from "../src/shelfPhotos.js";
import { STOCK_PHOTOS } from "../src/stockPhotos.js";
import { dayLabel, dayNumber, todaysPick } from "../src/today.js";
import { startApp } from "./helpers.js";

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

test("kệ có năm nhóm món và con lật đật, mỗi ô có món gợi ý; ảnh trên kệ có thật và không lặp", () => {
  const shelf = html.slice(html.indexOf('class="cubbies"'), html.indexOf('id="chon-nhanh"'));
  assert.equal(shelf.match(/class="cubby is-/g).length, 6);
  assert.equal(shelf.match(/Hôm nay thử/g).length, 5);
  for (const path of ["/menu/ca-phe", "/menu/nuoc-ep", "/menu/sinh-to", "/menu/tra", "/menu/sua-chua"]) assert.ok(shelf.includes(`href="${path}"`), path);
  const keys = Object.values(SHELF_PHOTOS).flat();
  assert.equal(new Set(keys.map((key) => STOCK_PHOTOS[key].link)).size, keys.length);
  const others = Object.values(STOCK_PHOTOS).filter(({ key }) => !keys.includes(key)).map(({ link }) => link);
  assert.deepEqual(keys.filter((key) => others.includes(STOCK_PHOTOS[key].link)), [], "ảnh trên kệ không dùng lại ở trang khác");
});

test("chọn nhanh: mười món trong bảng, khay của món đầu có bốn ảnh và các thẻ con", () => {
  const picks = html.slice(html.indexOf('id="chon-nhanh"'), html.indexOf('id="khong-gian"'));
  assert.equal(picks.match(/data-item="/g).length, 10);
  const tray = picks.slice(picks.indexOf('class="tray"'));
  assert.equal(tray.slice(tray.indexOf('class="tray-photos"')).split("</section>")[0].match(/<img/g).length, 4);
  for (const kind of ["is-photos", "is-head", "is-glass", "is-energy"]) assert.ok(tray.includes(`tray-card ${kind}`), kind);
  assert.equal(tray.match(/tray-card is-about/g).length, 3);
  assert.match(tray, /<dt>kcal<\/dt><dd>\d+<\/dd>/);
});
