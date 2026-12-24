// Lúc máy chủ đổi sang bản mới: tệp trên ổ đĩa bị thay trước, website cũ còn chạy thêm một lúc rồi mới khởi động lại.
// Khách vào đúng lúc đó vẫn phải thấy trang đủ kiểu dáng.
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { KEEP_MS, keepAssets } from "../server/lib/assets.js";
import { appRoot, startApp } from "./helpers.js";

const places = [];
const folder = (name) => { const path = mkdtempSync(join(tmpdir(), `${name}-`)); places.push(path); return path; };
const buildCopy = () => { const path = folder("ban-dung"); cpSync(join(appRoot, "build"), path, { recursive: true }); return path; };
const assetsOf = (html) => [...new Set(html.match(/\/assets\/[\w.-]+\.(?:js|css)/g))];

let dataDir;
let build;
let old;
let html;
before(async () => {
  dataDir = folder("du-lieu");
  build = buildCopy();
  old = await startApp({ production: true, dataDir, keep: true, env: { BUILD_DIR: build } });
  html = await (await old.api("/", { raw: true })).text();
});
after(async () => {
  await old?.stop();
  for (const path of places) rmSync(path, { recursive: true, force: true });
});

/** Bản mới có tên tệp khác hẳn, như khi mã nguồn đổi. */
function swapFiles() {
  const assets = join(build, "client/assets");
  for (const file of readdirSync(assets)) rmSync(join(assets, file));
  writeFileSync(join(assets, "index-banmoi00.css"), "body{color:navy}");
  rmSync(join(build, "server"), { recursive: true });
}

test("tệp trên ổ đĩa đã bị thay mà website cũ chưa khởi động lại: trang vẫn đủ kiểu dáng và mã", async () => {
  const wanted = assetsOf(html);
  assert.ok(wanted.some((file) => file.endsWith(".css")) && wanted.some((file) => file.endsWith(".js")), wanted.join());
  swapFiles();
  for (const file of wanted) {
    const response = await old.api(file, { raw: true });
    assert.equal(response.status, 200, file);
    assert.match(response.headers.get("cache-control"), /immutable/, file);
    assert.ok((await response.text()).length > 200, file);
  }
  // Trang chưa ai mở trước lúc đổi cũng phải dựng được.
  for (const path of ["/menu", "/space", "/blog", "/visit"]) {
    const response = await old.api(path, { raw: true });
    assert.equal(response.status, 200, path);
    assert.match(await response.text(), /<h1[ >]/, path);
  }
  const health = (await old.api("/healthz")).data;
  assert.equal(health.ok, true);
  assert.ok("running" in health, "healthz cho biết bản đang chạy thật");
});

test("bản mới vừa chạy: khách còn mở trang của bản cũ vẫn tải được tệp cũ; tệp lạ vẫn báo 404", async () => {
  const next = buildCopy();
  const [css] = assetsOf(html).filter((file) => file.endsWith(".css"));
  rmSync(join(next, "client", css));
  const fresh = await startApp({ production: true, dataDir, keep: true, env: { BUILD_DIR: next } });
  try {
    const response = await fresh.api(css, { raw: true });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/css/);
    for (const path of ["/assets/khong-co.js", "/assets/", "/assets/..%2f..%2fpackage.json", "/assets/..%2fuploads"]) {
      assert.notEqual((await fresh.api(path, { raw: true })).status, 200, path);
    }
  } finally {
    await fresh.stop();
  }
});

test("kho tệp: giữ tệp của bản trước trong ba ngày rồi dọn, tệp đang dùng không bao giờ bị dọn", () => {
  const [store, first, second] = [folder("kho"), folder("ban-mot"), folder("ban-hai")];
  writeFileSync(join(first, "a-1.css"), "a{}");
  writeFileSync(join(first, "chung.js"), "1");
  writeFileSync(join(second, "b-2.css"), "b{}");
  writeFileSync(join(second, "chung.js"), "1");
  const start = Date.now();
  const later = (days) => start + days * 86_400_000;
  assert.equal(keepAssets(first, store, start), store);
  keepAssets(second, store, later(2));
  assert.deepEqual(readdirSync(store).sort(), ["a-1.css", "b-2.css", "chung.js"]);
  keepAssets(second, store, start + KEEP_MS + 1000);
  assert.deepEqual(readdirSync(store).sort(), ["b-2.css", "chung.js"]);
  // Tệp chép dở từ lần trước (mất điện chẳng hạn) được thay bằng bản đủ.
  writeFileSync(join(store, "b-2.css"), "");
  keepAssets(second, store, later(4));
  assert.equal(readFileSync(join(store, "b-2.css"), "utf8"), "b{}");
});

test("không ghi được kho thì website vẫn chạy bằng bản dựng", () => {
  const source = folder("ban-dung-le");
  writeFileSync(join(source, "a.css"), "a{}");
  const blocked = join(folder("chan"), "tep");
  writeFileSync(blocked, "không phải thư mục");
  assert.equal(keepAssets(source, blocked), null);
  assert.ok(existsSync(join(source, "a.css")));
});
