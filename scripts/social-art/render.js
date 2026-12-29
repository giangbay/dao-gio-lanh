// Mở trình duyệt, dựng khung hình với phông chữ của website rồi chụp thành ảnh.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { CSS, pageOf, SIZES } from "./templates.js";

const ROOT = resolve(import.meta.dirname, "../..");
const require = createRequire(import.meta.url);
function findPlaywright() {
  try { return require("playwright"); } catch { return require(resolve(execSync("npm root -g").toString().trim(), "playwright")); }
}
const font = (path) => `url(data:font/woff2;base64,${readFileSync(resolve(ROOT, "node_modules", path)).toString("base64")}) format("woff2")`;
const RANGE = { vietnamese: "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB", latin: "U+0000-00FF,U+2013-2026" };
const FONTS = [
  ...["vietnamese", "latin"].map((set) => `@font-face{font-family:"Bricolage Grotesque Variable";font-weight:200 800;src:${font(`@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-${set}-wght-normal.woff2`)};unicode-range:${RANGE[set]}}`),
  ...["vietnamese", "latin"].flatMap((set) => [600, 700].map((weight) => `@font-face{font-family:"Be Vietnam Pro";font-weight:${weight};src:${font(`@fontsource/be-vietnam-pro/files/be-vietnam-pro-${set}-${weight}-normal.woff2`)};unicode-range:${RANGE[set]}}`)),
].join("");

export async function openStudio() {
  const browser = await findPlaywright().chromium.launch();
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>${FONTS}${CSS}</style></head><body><span style="font-family:'Bricolage Grotesque Variable'">ệđ</span><span style="font-weight:700">ệđ</span></body></html>`);
  await page.evaluate(() => Promise.all([...document.fonts].map((face) => face.load())));
  return {
    page,
    close: () => browser.close(),
    async draw(html, size = "doc") {
      const [width, height] = SIZES[size];
      await page.setViewportSize({ width, height });
      await page.evaluate(([inside, w, h]) => { document.body.style.setProperty("--w", `${w}px`); document.body.style.setProperty("--h", `${h}px`); document.body.innerHTML = inside; }, [html, width, height]);
    },
    /** Dấu vân của khung hình đang hiện: thu về 17 x 16 ô xám rồi so từng ô với ô bên phải. */
    async fingerprint() {
      const shot = (await page.screenshot({ type: "jpeg", quality: 80 })).toString("base64");
      return page.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/jpeg;base64,${data}`;
        await image.decode();
        const canvas = Object.assign(document.createElement("canvas"), { width: 17, height: 16 });
        const context = canvas.getContext("2d", { willReadFrequently: true });
        context.imageSmoothingQuality = "high";
        context.drawImage(image, 0, 0, 17, 16);
        const { data: pixels } = context.getImageData(0, 0, 17, 16);
        const grey = (x, y) => { const at = (y * 17 + x) * 4; return pixels[at] * 0.3 + pixels[at + 1] * 0.59 + pixels[at + 2] * 0.11; };
        let bits = "";
        for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) bits += grey(x, y) > grey(x + 1, y) + 1 ? "1" : "0";
        return bits.match(/.{4}/g).map((four) => parseInt(four, 2).toString(16)).join("");
      }, shot);
    },
    /** Ảnh thật, cắt theo `box` (trái, trên, rộng, cao) rồi phủ kín khổ hình, không thêm gì lên ảnh. */
    async photo(file, box, size = "doc") {
      await this.draw(`<canvas style="display:block"></canvas>`, size);
      await page.evaluate(async ([data, crop, w, h]) => {
        const image = new Image();
        image.src = `data:image/*;base64,${data}`;
        await image.decode();
        const [x, y, wide, tall] = crop ?? [0, 0, image.naturalWidth, image.naturalHeight];
        const scale = Math.max(w / wide, h / tall);
        const canvas = Object.assign(document.querySelector("canvas"), { width: w, height: h });
        const context = canvas.getContext("2d");
        context.imageSmoothingQuality = "high";
        context.drawImage(image, x + (wide - w / scale) / 2, y + (tall - h / scale) / 2, w / scale, h / scale, 0, 0, w, h);
      }, [file.toString("base64"), box, ...SIZES[size]]);
      return page.screenshot({ type: "jpeg", quality: 92 });
    },
    async shoot(hinh, size = "doc", options = {}) {
      await this.draw(pageOf(hinh, size), size);
      return page.screenshot({ type: "jpeg", quality: 90, ...options });
    },
  };
}
