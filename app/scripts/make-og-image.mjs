// Ảnh hiện khi chia sẻ website lên Facebook, Zalo (public/og-image.jpg). Cần Playwright: node scripts/make-og-image.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = new URL("../", import.meta.url);
const inline = (path, type) => `data:${type};base64,${readFileSync(new URL(path, root)).toString("base64")}`;
const font = (family, file) => ["latin", "latin-ext", "vietnamese"].map((subset, index) =>
  `@font-face{font-family:${family};font-weight:200 900;src:url(${inline(`node_modules/@fontsource-variable/${file}/files/${file}-${subset}-wght-normal.woff2`, "font/woff2")});unicode-range:${["U+0-FF", "U+100-1EF", "U+102-103,U+110-111,U+128-129,U+168-169,U+1A0-1B0,U+300-309,U+323,U+1EA0-1EF9"][index]}}`).join("");
const html = `<style>${font("D", "bricolage-grotesque")}${font("S", "hanken-grotesk")}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;background:#fff;color:#15233f;font-family:S}
img{position:absolute;right:0;top:0;width:640px;height:630px;object-fit:cover;object-position:50% 42%;border-radius:56px 0 0 56px}
b{position:absolute;left:470px;top:56px;padding:22px 46px 27px;border-radius:28px;background:radial-gradient(120% 90% at 25% 0,#3f77d4,transparent 62%),#1d4fa3;box-shadow:inset 0 0 0 7px #1d4fa3,inset 0 0 0 14px #fff,0 20px 44px #0e1d3c66;color:#fff;font:800 124px/1 D;transform:rotate(-5deg)}
div{position:absolute;left:70px;bottom:74px;width:460px}h1{font:760 84px/1.02 D;letter-spacing:-.04em}p{margin-top:20px;color:#55627b;font:500 31px/1.4 S}strong{display:block;margin-top:14px;font:680 28px/1.4 S}</style>
<img src="${inline("public/photos/web/tang-2-1200.webp", "image/webp")}"><b>448</b>
<div><h1>Cafe 448</h1><p>Cà phê, nước ép, sinh tố và trà</p><strong>448 Tây Sơn, Đống Đa, Hà Nội</strong></div>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: new URL("public/og-image.jpg", root).pathname, type: "jpeg", quality: 86 });
await browser.close();
