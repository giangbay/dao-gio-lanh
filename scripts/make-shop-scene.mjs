/*
 * Ảnh cho khung "Quán lúc này" ở trang quản trị: căn quán cắt lớp (ban ngày, buổi tối), mặt quầy và các nhân vật.
 * Nét vẽ nằm ở scripts/shop-scene-house.js và scripts/shop-scene-people.js. Cần Playwright: node scripts/make-shop-scene.mjs
 * Mỗi nhân vật một tệp cho một dáng, sáu khung hình xếp ngang; khách và nhân viên dùng dáng nào xem src/pages/admin/dashboard/places.js.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { appRoot } from "./source-digest.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const out = join(appRoot, "public/quan-ly");
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route("http://ve.local/**", (route) => {
    const name = new URL(route.request().url()).pathname;
    if (name === "/") return route.fulfill({ contentType: "text/html", body: "<title>Vẽ</title>" });
    if (name.endsWith(".woff2")) return route.fulfill({ contentType: "font/woff2", body: readFileSync(join(appRoot, "node_modules", name)) });
    return route.fulfill({ contentType: "text/javascript", body: readFileSync(join(appRoot, "scripts", name)) });
  });
  await page.goto("http://ve.local/");
  const images = await page.evaluate(async () => {
    const { VIEW, drawBack, drawFront } = await import("/shop-scene-house.js");
    const { GOC, veNguoi } = await import("/shop-scene-people.js");
    for (const set of ["vietnamese", "latin"]) {
      const face = new FontFace("Bricolage Grotesque Variable", `url(/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-${set}-wght-normal.woff2)`, {
        weight: "200 800",
        unicodeRange:
          set === "latin"
            ? "U+0000-00FF"
            : "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB",
      });
      document.fonts.add(await face.load());
    }
    const draw = (width, height, scale, quality, paint) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(width * scale), height: Math.round(height * scale) });
      const context = canvas.getContext("2d");
      context.scale(scale, scale);
      paint(context);
      return canvas.toDataURL("image/webp", quality).split(",")[1];
    };
    const files = {};
    const scene = (name, scale, paint) => {
      files[name] = draw(VIEW.width, VIEW.height, scale, 0.86, (context) => {
        context.translate(-VIEW.x, -VIEW.y);
        paint(context);
      });
    };
    for (const [size, scale] of [
      [800, 800 / VIEW.width],
      [1880, 1880 / VIEW.width],
    ]) {
      scene(`quan-ngay-${size}`, scale, (context) => drawBack(context, { minutes: 600 }));
      scene(`quan-toi-${size}`, scale, (context) => drawBack(context, { minutes: 1200 }));
      scene(`quay-${size}`, scale, drawFront);
    }

    // Khung của một nhân vật: rộng 96, cao 128, chân ở (46, 118).
    const FRAME = { width: 96, height: 128, footX: 46, footY: 118, count: 6, scale: 1.75 };
    const people = (name, look, poses, { hasFace = true, ...more } = {}) => {
      for (const pose of poses) {
        files[`${name}-${pose}`] = draw(FRAME.width * FRAME.count, FRAME.height, FRAME.scale, 0.9, (context) => {
          for (let index = 0; index < FRAME.count; index += 1) {
            context.save();
            context.translate(index * FRAME.width + FRAME.footX, FRAME.footY);
            // Không để khung nào rơi đúng lúc chớp mắt: hình lặp lại nên sẽ thành nháy liên tục.
            veNguoi(context, look, pose, 0.3 + index * (pose === "sip" ? 0.32 : pose === "brew" ? 0.075 : 0.26), { vui: 1, ...more });
            context.restore();
          }
        });
      }
      if (hasFace)
        files[`${name}-mat`] = draw(56, 56, 2, 0.9, (context) => {
          context.translate(26, 122);
          veNguoi(context, look, "stand", 1, { vui: 1, ...more });
        });
    };
    const GUESTS = [
      { da: 0, toc: 0, kieu: 1, ao: 1, phu: 0 },
      { da: 0, toc: 1, kieu: 3, ao: 2, phu: 0, quan: "#4b4038" },
      { da: 1, toc: 0, kieu: 0, ao: 3, phu: 1 },
      { da: 0, toc: 2, kieu: 4, ao: 5, phu: 0, quan: "#6b7a94" },
      { da: 2, toc: 0, kieu: 5, ao: 7, phu: 2 },
      { da: 0, toc: 0, kieu: 2, ao: 6, phu: 0, quan: "#4b4038" },
      { da: 1, toc: 1, kieu: 1, ao: 4, phu: 2 },
      { da: 1, toc: 2, kieu: 3, ao: 0, phu: 1, quan: "#6b7a94" },
    ];
    GUESTS.forEach((look, index) => people(`khach-${index + 1}`, look, ["stand", "sit", "sip", "phone"], { hasFace: false }));
    const STAFF = [
      { da: 0, toc: 0, kieu: 0, ao: 4, phu: 3, mu: "#c8403c" },
      { da: 1, toc: 1, kieu: 3, ao: 4, phu: 3, mu: "#ffc94d" },
      { da: 0, toc: 2, kieu: 1, ao: 4, phu: 3, mu: "#1d4fa3" },
      { da: 2, toc: 0, kieu: 0, ao: 4, phu: 3, mu: "#2f6e57" },
      { da: 0, toc: 1, kieu: 3, ao: 4, phu: 3, mu: "#d9738a" },
      { da: 1, toc: 0, kieu: 1, ao: 4, phu: 3, mu: "#5a4a86" },
    ];
    STAFF.forEach((look, index) => people(`nhan-vien-${index + 1}`, look, ["stand", "brew"], { tapde: "#1d4fa3" }));
    people("chu-quan", GOC, []);
    return files;
  });
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [name, data] of Object.entries(images)) writeFileSync(join(out, `${name}.webp`), Buffer.from(data, "base64"));
} finally {
  await browser.close();
}
