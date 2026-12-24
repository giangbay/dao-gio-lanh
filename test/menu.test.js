import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { appRoot, startApp } from "./helpers.js";

const cafe = JSON.parse(readFileSync(`${appRoot}/content/cafe-data.json`, "utf8"));
const expected = cafe.menu.flatMap((group) => group.items.map(([name, price]) => [name, price * 1000]));
let app;
before(async () => { app = await startApp({ keep: true }); });
after(() => app.stop({ drop: true }));

const byName = (items, name) => items.find((item) => item.name === name);
const payload = (item, changes = {}) => ({
  name: item.name, category: item.category, englishName: item.englishName, description: item.description,
  introduction: item.introduction, price: item.price, bestSeller: item.bestSeller, status: item.status,
  galleryImages: item.galleryImages, ...changes,
});

test("menu có đúng món và giá trong cafe-data.json", async () => {
  const { status, data } = await app.api("/api/menu");
  assert.equal(status, 200);
  assert.equal(expected.length, 32);
  assert.deepEqual(data.map((item) => [item.name, item.price]), expected);
  assert.equal(byName(data, "Cà phê muối").englishName, "Salt coffee");
  assert.equal(byName(data, "Cà phê muối").category, "coffee");
  assert.equal(byName(data, "Hướng dương").price, 20000);
  assert.ok(data.every((item) => item.status === "active" && !item.bestSeller));
  assert.ok(data.every((item) => item.image.startsWith("/photos/minh-hoa/") && item.imageAlt.startsWith("Ảnh minh hoạ")));
});

test("không có dữ liệu mẫu nào của f4corp", async () => {
  for (const table of ["orders", "order_items", "comments", "posts", "menu_reviews", "cms_items"]) {
    const [{ count }] = await app.query(`SELECT COUNT(*) AS count FROM ${table}`);
    assert.equal(Number(count), 0, table);
  }
  assert.deepEqual((await app.query("SELECT email, role FROM users")).map((row) => ({ ...row })), [
    { email: "admin@example.test", role: "admin" },
  ]);
  const { data: locations } = await app.api("/api/locations");
  assert.equal(locations.length, 1);
  assert.equal(locations[0].name, "Cafe 448");
  assert.doesNotMatch(JSON.stringify(locations), /wifi|ngoài trời/i);
});

test("admin lưu được món không có ảnh, không có phần giới thiệu", async () => {
  const cookie = await app.admin();
  const created = await app.api("/api/admin/menu", {
    method: "POST", cookie,
    body: { name: "Nước ép cà rốt", category: "juice", price: 35000, galleryImages: [] },
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.image, "/photos/minh-hoa/menu-nuoc-ep-800.webp");
  assert.equal(created.data.introduction, "");
  const badImage = await app.api("/api/admin/menu", {
    method: "POST", cookie,
    body: { name: "Món lỗi", category: "juice", price: 35000, galleryImages: [{ url: "javascript:alert(1)", alt: "ảnh" }] },
  });
  assert.equal(badImage.status, 400);
  const photos = (count) => Array.from({ length: count }, (_, index) => ({ url: `/uploads/2026-12/anh-${index}.webp`, alt: `ảnh ${index + 1}` }));
  const tooMany = await app.api("/api/admin/menu", {
    method: "POST", cookie, body: { name: "Món nhiều ảnh", category: "juice", price: 35000, galleryImages: photos(6) },
  });
  assert.equal(tooMany.status, 400);
  assert.match(tooMany.data.error, /tối đa 5 hình ảnh/);
  const badCategory = await app.api("/api/admin/menu", { method: "POST", cookie, body: { name: "Món lỗi", category: "milk", price: 1 } });
  assert.equal(badCategory.status, 400);
});

test("ẩn món thì khách không thấy, admin vẫn thấy; hết món thì khách thấy trạng thái", async () => {
  const cookie = await app.admin();
  const all = (await app.api("/api/admin/menu", { cookie })).data;
  const hidden = byName(all, "Nước dừa");
  const soldout = byName(all, "Sinh tố bơ");
  assert.equal((await app.api(`/api/admin/menu/${hidden.id}`, { method: "PUT", cookie, body: payload(hidden, { status: "hidden" }) })).status, 200);
  assert.equal((await app.api(`/api/admin/menu/${soldout.id}`, { method: "PUT", cookie, body: payload(soldout, { status: "soldout" }) })).status, 200);
  const publicMenu = (await app.api("/api/menu")).data;
  assert.equal(byName(publicMenu, "Nước dừa"), undefined);
  assert.equal(byName(publicMenu, "Sinh tố bơ").status, "soldout");
  assert.equal(byName((await app.api("/api/admin/menu", { cookie })).data, "Nước dừa").status, "hidden");
  assert.equal((await app.api("/api/admin/menu")).status, 401);
});

test("khởi động lại không ghi đè giá, tên hay món quán đã sửa", async () => {
  const cookie = await app.admin();
  const coffee = byName((await app.api("/api/admin/menu", { cookie })).data, "Cà phê đen");
  const renamed = await app.api(`/api/admin/menu/${coffee.id}`, {
    method: "PUT", cookie, body: payload(coffee, { name: "Cà phê đen đá", price: 24000 }),
  });
  assert.equal(renamed.status, 200);
  await app.stop({ drop: false });
  app = await startApp({ database: app.database, dataDir: app.dataDir, keep: true });
  const menu = (await app.api("/api/menu")).data;
  assert.equal(byName(menu, "Cà phê đen đá").price, 24000);
  assert.equal(byName(menu, "Cà phê đen"), undefined);
  assert.equal(byName(menu, "Nước dừa"), undefined);
});

test("bỏ hết ảnh thật thì món trở về đúng ảnh minh hoạ của mình, không phải ảnh chung của nhóm", async () => {
  const cookie = await app.admin();
  const item = (await app.api("/api/menu")).data.find(({ name }) => name === "Sinh tố xoài");
  const save = async (galleryImages) => (await app.api(`/api/admin/menu/${item.id}`, { method: "PUT", cookie, body: { ...item, galleryImages } })).data;
  assert.equal((await save([{ url: "/uploads/2026-12/anh-that.webp", alt: "Ảnh thật" }])).image, "/uploads/2026-12/anh-that.webp");
  assert.equal((await save([])).image, "/photos/minh-hoa/sinh-to-xoai-800.webp");
});
