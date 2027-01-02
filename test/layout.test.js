// Mọi trang dùng chung một khung (src/styles/layout.css) và để trình duyệt tự cuộn.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { appRoot, startApp } from "./helpers.js";

const read = (path) => readFileSync(join(appRoot, path), "utf8");
const styles = ["styles.css", ...readdirSync(join(appRoot, "src/styles")).map((name) => `src/styles/${name}`)];
const scripts = readdirSync(join(appRoot, "src"), { recursive: true }).filter((name) => /\.jsx?$/.test(name)).map((name) => `src/${name}`);

const SHARED = [374, 480, 640, 760, 1000, 1240, 1440];

test("tệp CSS nào cũng chỉ dùng các mốc màn hình chung", () => {
  const allowed = new Set([...SHARED.map((mark) => `max-width: ${mark}px`), ...SHARED.map((mark) => `min-width: ${mark + 1}px`)]);
  for (const path of styles) {
    for (const [query] of read(path).matchAll(/@media [^{]+/g)) {
      for (const [mark] of query.matchAll(/(?:min|max)-width: \d+px/g)) assert.ok(allowed.has(mark), `${path}: ${query.trim()}`);
    }
  }
});

test("bề ngang nội dung chỉ đặt một chỗ", () => {
  for (const path of styles) {
    const own = [...read(path).matchAll(/(?:^|\n)\s*\.container \{[^}]*width/g)];
    assert.equal(own.length, path.endsWith("layout.css") ? 1 : 0, path);
  }
});

test("trang không bắt dính theo chiều dọc và không chặn con lăn (hai cách này làm trang nhảy cóc trên MacBook)", () => {
  for (const path of styles) assert.doesNotMatch(read(path), /scroll-snap-type: (?:y|both|block)/, path);
  // Khung 3D dùng con lăn để phóng to, nên được chặn trong khung của nó.
  for (const path of scripts.filter((name) => !name.startsWith("src/tour/"))) {
    assert.doesNotMatch(read(path), /addEventListener\("wheel"[^)]*passive: false/, path);
  }
});

test("liên kết #id trong cùng trang nào cũng có đích", async () => {
  const app = await startApp();
  try {
    for (const path of ["/blog", "/chinh-sach", "/visit", "/space", "/story", "/"]) {
      const html = await (await fetch(`${app.url}${path}`)).text();
      const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id));
      for (const [, id] of html.matchAll(/ href="#([^"]+)"/g)) assert.ok(ids.has(id), `${path}#${id}`);
    }
  } finally {
    await app.stop();
  }
});

test("mở menu ba gạch trên điện thoại thì thanh giỏ và nút cuộn dính ở đáy ẩn đi, không đè lên menu", () => {
  assert.match(read("src/components/layout/SiteHeader.jsx"), /site-burger"[\s\S]*?aria-expanded=\{isMenuOpen\}/);
  assert.match(read("src/styles/site.css"), /body:has\(\.site-burger\[aria-expanded="true"\]\) :is\(\.order-dock, \.page-dock\) \{\s*display: none;/);
});

test("biển giờ mở cửa nằm trên tay nắm cửa ở mọi cỡ màn hình, không chỉ điện thoại", () => {
  // Đứng đầu dòng là nằm ngoài @media.
  assert.match(read("src/styles/house.css"), /\n\.glass-panel em \{[^}]*z-index: 1;/);
});

test("cột nhóm món ở màn hình gọi món: nhóm nào cũng có đích để cuộn tới", () => {
  const layout = read("src/pages/station/StationLayout.jsx");
  assert.match(layout, /id=\{`nhom-\$\{group\.value\}`\}/);
  assert.match(layout, /useScrollSpy\(/);
  assert.match(read("src/styles/station.css"), /section\[id\] \{[^}]*scroll-margin-top: 0/);
});

test("trang không tự cuộn khi khách dừng tay; điện thoại mẫu chỉ giữ cú vuốt sau khi được bấm vào", async () => {
  assert.doesNotMatch(read("src/components/tour/ShopTour.jsx"), /setTimeout\(centre/);
  for (const path of styles) assert.doesNotMatch(read(path), /content-visibility: auto/, `${path}: chiều cao đoán sai làm trang giật khi cuộn trên iPhone`);
  const phone = read("src/components/order/OrderPhone.jsx");
  assert.match(phone, /inert=\{Boolean\(Station\) && !isOn\}/);
  assert.match(phone, /className="phone-wake"/);
});
