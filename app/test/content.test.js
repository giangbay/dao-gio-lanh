// Không còn thương hiệu cũ, ảnh mượn hay thông tin quán không có trong cafe-data.json.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { appRoot } from "./helpers.js";

const files = ["src", "server", "index.html", "styles.css", "cafe.css"].flatMap((entry) =>
  /\.\w+$/.test(entry)
    ? [join(appRoot, entry)]
    : readdirSync(join(appRoot, entry), { recursive: true, withFileTypes: true })
        .filter((file) => file.isFile())
        .map((file) => join(file.parentPath, file.name)));

test("không sót chữ của dự án cũ và điều chưa xác minh về quán", () => {
  const found = files.flatMap((file) => {
    const match = readFileSync(file, "utf8").match(/Mộc|unsplash|Wi-?fi|ngoài trời|★★★★★/i);
    return match ? [`${relative(appRoot, file)}: ${match[0]}`] : [];
  });
  assert.deepEqual(found, []);
});

test("các liên kết #menu, #khong-gian, #ghe-quan của trang cũ vẫn có chỗ đến ở trang chủ", () => {
  const home = readFileSync(join(appRoot, "src/sections/HomePage.jsx"), "utf8");
  for (const id of ["menu", "khong-gian", "ghe-quan"]) assert.match(home, new RegExp(`id="${id}"`));
});
