// Vẽ biểu tượng ứng dụng quản lý từ biển số nhà 448. Cần Playwright: node scripts/make-icons.mjs
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const out = fileURLToPath(new URL("../public/icons/", import.meta.url));
mkdirSync(out, { recursive: true });
const font = 'font-family="Arial Black, Arial, Helvetica, sans-serif" font-weight="900" text-anchor="middle"';
const plate = (scale) => `<g transform="translate(256 256) scale(${scale})"><rect x="-200" y="-124" width="400" height="248" rx="46" fill="#1d4fa3"/><rect x="-178" y="-102" width="356" height="204" rx="30" fill="none" stroke="#fff" stroke-width="13"/><text y="52" font-size="146" ${font} fill="#fff">448</text></g>`;
const svg = (background, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${background}${plate(scale)}</svg>`;
const icons = [
  ["448-192", 192, svg('<rect width="512" height="512" rx="112" fill="#ffc94d"/>', 1.04)],
  ["448-512", 512, svg('<rect width="512" height="512" rx="112" fill="#ffc94d"/>', 1.04)],
  ["448-512-kin", 512, svg('<rect width="512" height="512" fill="#ffc94d"/>', 0.86)],
  ["448-180", 180, svg('<rect width="512" height="512" fill="#ffc94d"/>', 1.04)],
  // Android chỉ lấy phần có màu làm hình bóng trên thanh trạng thái.
  ["448-dau", 96, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><text x="256" y="332" font-size="230" ${font} fill="#fff" textLength="470">448</text></svg>`],
];
const browser = await chromium.launch();
for (const [name, size, markup] of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${markup}`);
  await page.screenshot({ path: `${out}${name}.png`, omitBackground: true });
  await page.close();
}
await browser.close();
console.log("Đã vẽ", icons.length, "biểu tượng.");
