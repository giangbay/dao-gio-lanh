// Rê chuột phải mượt: đèn sáng dần một lần, và phần đang được rê đứng yên dưới con trỏ (xem src/styles/lights.css).
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { appRoot } from "./helpers.js";

const read = (path) => readFileSync(join(appRoot, path), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const styles = ["styles.css", ...readdirSync(join(appRoot, "src/styles")).filter((name) => name.endsWith(".css")).map((name) => `src/styles/${name}`)];

/** Cắt chuỗi ở ký tự nằm ngoài mọi dấu ngoặc: "a:is(b, c), d" thành ["a:is(b, c)", "d"]. */
function splitOutside(source, isCut) {
  const parts = [""];
  let depth = 0;
  for (const letter of source) {
    if (letter === "(" || letter === "[") depth += 1;
    if (letter === ")" || letter === "]") depth -= 1;
    if (depth === 0 && isCut(letter)) parts.push("");
    else parts[parts.length - 1] += letter;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}

/** Phần tử bị rê chính là phần tử được tô kiểu: ".button:hover", không phải ".button:hover .icon" hay "a:hover::after". */
const stylesHoveredBox = (selector) => {
  const last = splitOutside(selector, (letter) => /[\s>+~]/.test(letter)).at(-1) ?? "";
  return last.includes(":hover") && !last.includes("::");
};
const MOVES = /(?:^|[;\s])(?:(?:translate|rotate):(?!\s*(?:none|0(?:deg)?)\s*(?:;|$))|transform:[^;]*(?:translate|rotate|matrix))/;

test("rê chuột thì khung không nhấc lên hay xoay đi: chuột ở sát mép sẽ tuột ra ngoài, nút bật tắt liên tục", () => {
  const moving = styles.flatMap((path) => [...read(path).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, , body]) => MOVES.test(body))
    .flatMap(([, selectors]) => splitOutside(selectors, (letter) => letter === ",").filter(stylesHoveredBox))
    .map((selector) => `${path}: ${selector}`));
  assert.deepEqual(moving, []);
});

test("đèn chỉ sáng dần, không chớp: không có đường chuyển nào sáng rồi lại tắt", () => {
  for (const path of styles) {
    for (const [curve, stops] of read(path).matchAll(/\blinear\(([^()]+)\)/g)) {
      const values = stops.split(",").map((stop) => Number.parseFloat(stop));
      assert.deepEqual(values, values.toSorted((a, b) => a - b), `${path}: ${curve}`);
    }
  }
  const beats = readFileSync(join(appRoot, "src/utils/lights.js"), "utf8").match(/const SWELL = (\[.*\]);/);
  assert.ok(beats, "nhịp chạm ở màn cảm ứng khai báo trong SWELL");
  const light = JSON.parse(beats[1]);
  const top = light.indexOf(Math.max(...light));
  assert.deepEqual(light.slice(0, top + 1), light.slice(0, top + 1).toSorted((a, b) => a - b), "sáng dần tới đỉnh");
  assert.deepEqual(light.slice(top), light.slice(top).toSorted((a, b) => b - a), "rồi tắt dần, một lần duy nhất");
});
