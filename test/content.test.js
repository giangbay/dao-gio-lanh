// Không còn thương hiệu cũ hay thông tin quán không có trong cafe-data.json; ảnh minh hoạ phải ghi rõ nguồn.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { buildSeedMenu } from "../server/services/seedMenu.js";
import { displayImage, STOCK_PHOTOS, stockPhotoOf, stockSrc } from "../src/data/stockPhotos.js";
import { appRoot } from "./helpers.js";

const files = ["src", "server", "index.html", "styles.css"].flatMap((entry) =>
  /\.\w+$/.test(entry)
    ? [join(appRoot, entry)]
    : readdirSync(join(appRoot, entry), { recursive: true, withFileTypes: true })
        .filter((file) => file.isFile())
        .map((file) => join(file.parentPath, file.name)));

test("không sót chữ của dự án cũ và điều chưa xác minh về quán", () => {
  const found = files.flatMap((file) => {
    // "Có wifi" là điều Giang đã kể ngày 25/12/2026 (content/seo/chuyen-quan.md); tên mạng, tốc độ thì chưa.
    // Mẫu nhận biết câu hỏi của robot, has(/…/), không phải chữ hiện cho khách. Robot trả lời "chưa có thông tin", xem robot.test.js.
    const shown = file.endsWith("robotTalk.js") ? readFileSync(file, "utf8").replace(/has\(\/[^\n]*?\/\)/g, "") : readFileSync(file, "utf8");
    const match = shown.replaceAll('"Có wifi"', "").match(/Mộc|images\.unsplash\.com|Wi-?fi|ngoài trời|★★★★★/i);
    return match ? [`${relative(appRoot, file)}: ${match[0]}`] : [];
  });
  assert.deepEqual(found, []);
});

test("món nào cũng có ảnh minh hoạ riêng; ảnh nào cũng lưu trên máy chủ, có tên tác giả và liên kết", () => {
  const pages = {
    Unsplash: /^https:\/\/unsplash\.com\/photos\//,
    Burst: /^https:\/\/www\.shopify\.com\/stock-photos\/photos\//,
    freestocks: /^https:\/\/freestocks\.org\/photo\//,
    Foodiesfeed: /^https:\/\/www\.foodiesfeed\.com\/free-food-photo\//,
  };
  for (const [key, photo] of Object.entries(STOCK_PHOTOS)) {
    for (const width of photo.widths) assert.ok(existsSync(join(appRoot, "public", stockSrc(key, width))), `${key} ${width}`);
    assert.ok(photo.by && photo.alt, key);
    assert.match(photo.link, pages[photo.source], key);
  }
  const images = buildSeedMenu().map((item) => displayImage(item.image));
  assert.equal(new Set(images).size, 32);
  assert.ok(images.every(stockPhotoOf));
  assert.equal(displayImage("/uploads/2026-12/anh-that.webp"), "/uploads/2026-12/anh-that.webp");
});

test("các liên kết #menu, #khong-gian, #ghe-quan của trang cũ vẫn có chỗ đến ở trang chủ", () => {
  const home = ["HomePage.jsx", "house/SecondFloor.jsx", "house/Balcony.jsx"].map((file) => readFileSync(join(appRoot, "src/sections", file), "utf8")).join("");
  for (const id of ["menu", "khong-gian", "ghe-quan"]) assert.match(home, new RegExp(`id="${id}"`));
});
