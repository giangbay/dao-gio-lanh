// Nhập dữ liệu của website cũ (SQLite game.db) khi chuyển sang bản mới.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { startApp } from "./helpers.js";

const digest = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
function openLegacy(directory) {
  const db = new DatabaseSync(join(directory, "game.db"));
  db.exec("CREATE TABLE IF NOT EXISTS cms (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (kind, id))");
  db.exec("CREATE TABLE IF NOT EXISTS saves (token TEXT PRIMARY KEY, data TEXT)");
  return { db, put: (kind, id, data, updated) => db.prepare("INSERT OR REPLACE INTO cms VALUES (?, ?, ?, ?)").run(kind, id, JSON.stringify(data), updated) };
}
const post = { title: "Bài cũ", slug: "bai-cu-tu-quan-tri", platform: "web", topic: "drink", status: "published", publishAt: "2026-12-01", format: "html", body: "<p>Chào</p>", created: 1 };

test("nhập bài, duyệt, số liệu, sản phẩm; file gốc không đổi; chạy lại không nhân đôi", async () => {
  const dataDir = mkdtempSync(join(tmpdir(), "cu-"));
  const legacy = openLegacy(dataDir);
  legacy.put("post", "p1", post, 1000);
  legacy.put("metric", "2026-12-14_facebook", { week: "2026-12-14", platform: "facebook", views: 5 }, 1000);
  legacy.put("review", "bai-nao-do", { slug: "bai-nao-do", decision: "approved", rev: 1, approvedOn: "2026-12-20", comments: [] }, 1000);
  // Website cũ không tự đăng bài "đã hẹn", nên bài quá hẹn không được bất ngờ hiện ra sau khi chuyển.
  legacy.put("post", "p-qua-hen", { ...post, title: "Quá hẹn", slug: "qua-hen", status: "scheduled", publishAt: "2026-12-01" }, 1000);
  legacy.put("product", "sp2", { name: "Bạc xỉu", price: 1000, status: "active" }, 1000); // trùng tên món đang bán
  legacy.put("product", "sp1", { name: "Búp bê", category: "Hàng Nga", price: 120000, status: "active", description: "Đồ gỗ" }, 1000);
  legacy.db.close();
  const before = digest(join(dataDir, "game.db"));

  let app = await startApp({ dataDir, keep: true });
  try {
    assert.equal((await app.api("/api/blog/bai-cu-tu-quan-tri")).status, 200);
    assert.equal((await app.api("/api/blog/qua-hen")).status, 404);
    const cookie = await app.admin();
    assert.equal((await app.api("/api/admin/cms/metrics", { cookie })).data[0].views, 5);
    const product = (await app.api("/api/admin/menu", { cookie })).data.find((item) => item.name === "Búp bê");
    assert.equal(product.status, "hidden");
    assert.equal(digest(join(dataDir, "game.db")), before);

    // Admin sửa bài ở bản mới, rồi quay về bản cũ viết thêm bài, rồi lại chuyển sang bản mới.
    const saved = await app.api("/api/admin/cms/posts", { method: "POST", cookie, body: { ...post, id: "p1", title: "Đã sửa ở bản mới" } });
    assert.equal(saved.status, 200);
    await app.stop({ drop: false });
    const again = openLegacy(dataDir);
    again.put("post", "p2", { ...post, title: "Viết khi quay về bản cũ", slug: "viet-khi-quay-ve" }, Date.now());
    again.db.close();
    app = await startApp({ dataDir, database: app.database, keep: true });
    assert.equal((await app.api("/api/blog/viet-khi-quay-ve")).status, 200);
    assert.equal((await app.api("/api/blog/bai-cu-tu-quan-tri")).data.post.title, "Đã sửa ở bản mới");
    const products = (await app.api("/api/admin/menu", { cookie: await app.admin() })).data.filter((item) => item.name === "Búp bê");
    assert.equal(products.length, 1);
  } finally {
    await app.stop({ drop: true });
    rmSync(dataDir, { recursive: true, force: true });
  }
});

test("dữ liệu cũ hỏng thì dừng khởi động, không chạy với dữ liệu thiếu", async () => {
  const dataDir = mkdtempSync(join(tmpdir(), "hong-"));
  writeFileSync(join(dataDir, "game.db"), "không phải sqlite".repeat(100));
  await assert.rejects(startApp({ dataDir }), /game\.db/);
  rmSync(dataDir, { recursive: true, force: true });
});
