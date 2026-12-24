import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import cafe from "../content/cafe-data.json" with { type: "json" };
import { slugifyMenuName } from "../src/menuSlug.js";
import FOCUS from "../src/data/photoFocus.json" with { type: "json" };
import QUOTES from "../src/data/quotes.json" with { type: "json" };
import { amountText, INGREDIENTS, recipeOf, sourcesOf, tally } from "../src/data/recipes.js";
import DATA from "../src/data/recipes.json" with { type: "json" };

const names = cafe.menu.flatMap(({ items }) => items.map(([name]) => name));

test("mỗi món một công thức: nguyên liệu có thật trong bảng, có các bước, dung tích và calo hợp lý", () => {
  assert.equal(Object.keys(DATA.recipes).length, 32);
  for (const [slug, recipe] of Object.entries(DATA.recipes)) {
    assert.ok(recipe.steps.length >= 2, slug);
    for (const [key, amount] of recipe.parts) assert.ok(INGREDIENTS[key] && amount > 0, `${slug}: ${key}`);
    const { ml, kcal, sugar } = tally(recipe);
    assert.ok(ml >= 50 && ml <= 500, `${slug}: ${ml} ml`);
    assert.ok(kcal >= 0 && kcal <= 400 && sugar <= 45, `${slug}: ${kcal} calo, ${sugar} g đường`);
    for (const { label, url } of sourcesOf(recipe)) assert.ok(label && url.startsWith("https://"), slug);
  }
  assert.deepEqual(names.filter((name) => !DATA.recipes[slugifyMenuName(name)]), [], "món trong menu chưa có công thức");
});

test("đổi cỡ và độ ngọt: lượng, calo đổi theo; không đường thì bỏ hẳn dòng đường", () => {
  const black = recipeOf({ name: "Cà phê đen" });
  const usual = tally(black);
  assert.deepEqual([usual.rows.length, usual.kcal], [3, 39]);
  assert.ok(tally(black, { size: 1.25 }).ml > usual.ml);
  const plain = tally(black, { sweet: 0 });
  assert.deepEqual([plain.rows.map(({ key }) => key), plain.sugar], [["ca-phe", "da"], 0]);
  assert.equal(amountText({ amount: 0.7, unit: "g" }), "0,7 g");
});

test("100 câu nói hay, 10 chủ đề, mỗi chủ đề 10 câu, không câu nào lặp, câu nào cũng ghi người nói", () => {
  const byTopic = Map.groupBy(QUOTES, ({ topic }) => topic);
  assert.deepEqual([QUOTES.length, byTopic.size, new Set(QUOTES.map(({ text }) => text)).size], [100, 10, 100]);
  for (const [topic, quotes] of byTopic) assert.equal(quotes.length, 10, topic);
  assert.ok(QUOTES.every(({ text, by }) => text.length >= 6 && text.length < 170 && by));
});

test("ảnh minh hoạ nào cũng có điểm nhìn, nằm trong khung ảnh", () => {
  const photos = JSON.parse(readFileSync(new URL("../src/data/stockPhotos.json", import.meta.url)));
  const missing = Object.keys(photos).filter((key) => !FOCUS[key]);
  assert.deepEqual(missing.slice(0, 5), [], "chạy lại scripts/find-photo-focus.py");
});
