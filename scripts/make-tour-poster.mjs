// Ảnh tĩnh của mục "Tham quan quán 3D", chụp từ chính mô hình trong src/tour. Cần Playwright: node scripts/make-tour-poster.mjs
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "vite";
import { appRoot } from "./source-digest.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const SIZE = { width: 1600, height: 800 };
const server = await createServer({ root: appRoot, logLevel: "error", server: { port: 0, host: "127.0.0.1" } });
await server.listen();
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: SIZE });
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  await page.route(`${origin}/chup-anh`, (route) => route.fulfill({
    contentType: "text/html",
    body: `<style>body{margin:0}#khung{width:${SIZE.width}px;height:${SIZE.height}px}canvas{width:100%;height:100%}</style><div id="khung"></div>
<script type="module">
import "/src/styles/index.js";
import { startTour } from "/src/tour/tour.js";
const nothing = () => {};
await startTour({ container: document.getElementById("khung"), label: "", onLost: nothing, onSay: nothing, onFurniture: nothing, onChange: nothing, onWalk: nothing, onRobotAt: nothing });
document.title = "xong";
</script>`,
  }));
  await page.goto(`${origin}/chup-anh`);
  await page.waitForFunction(() => document.title === "xong", null, { timeout: 60_000 });
  const shot = (await page.screenshot({ type: "png", timeout: 60_000 })).toString("base64");
  // Playwright không xuất webp, nên để trình duyệt nén lại.
  const webp = await page.evaluate(async ({ shot, SIZE }) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${shot}`;
    await picture.decode();
    const canvas = Object.assign(document.createElement("canvas"), SIZE);
    canvas.getContext("2d").drawImage(picture, 0, 0);
    return canvas.toDataURL("image/webp", 0.84).split(",")[1];
  }, { shot, SIZE });
  writeFileSync(new URL("../public/minh-hoa/tham-quan-3d.webp", import.meta.url), Buffer.from(webp, "base64"));
} finally {
  await browser.close();
  await server.close();
}
