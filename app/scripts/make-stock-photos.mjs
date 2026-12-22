// Tải ảnh minh hoạ từ Unsplash theo src/stockPhotos.json rồi lưu thành WebP ở public/photos/minh-hoa.
// Thêm ảnh: tìm trên unsplash.com, ghi một mục mới (photo, by, link, alt, ratio, widths), rồi chạy npm run stock-photos.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const target = new URL("public/photos/minh-hoa/", root);
const photos = JSON.parse(readFileSync(new URL("src/stockPhotos.json", root)));
const force = process.argv.includes("--force");
mkdirSync(target, { recursive: true });

const jobs = Object.entries(photos).flatMap(([key, { photo, ratio, widths, focus = [0.5, 0.5] }]) => {
  const [across, down] = ratio.split(":").map(Number);
  return widths.map((width) => ({
    file: new URL(`${key}-${width}.webp`, target),
    url: `https://images.unsplash.com/${photo}?${new URLSearchParams({
      w: width, h: Math.round((width * down) / across), fit: "crop", crop: "focalpoint",
      "fp-x": focus[0], "fp-y": focus[1], fm: "webp", q: width > 800 ? 62 : 68,
    })}`,
  }));
}).filter(({ file }) => force || !existsSync(file));

async function download({ file, url }) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  writeFileSync(file, Buffer.from(await response.arrayBuffer()));
}
while (jobs.length) await Promise.all(jobs.splice(0, 12).map(download));
console.log(`Ảnh minh hoạ ở ${fileURLToPath(target)}`);
