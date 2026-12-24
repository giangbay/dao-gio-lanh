// Tải ảnh minh hoạ theo src/data/stockPhotos.json rồi lưu thành WebP ở public/photos/minh-hoa.
// Ảnh Unsplash ghi mã ở "photo" và được cắt sẵn từ xa. Ảnh nguồn khác (Burst, freestocks, Foodiesfeed…) ghi địa chỉ
// ảnh gốc ở "file", tên nguồn ở "source", và cần ImageMagick để cắt.
// Thêm ảnh: chỉ lấy ở nơi cho dùng thương mại, không lấy ảnh do AI tạo, và không dùng lại ảnh đã có ở trang khác.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const target = new URL("public/photos/minh-hoa/", root);
const photos = JSON.parse(readFileSync(new URL("src/data/stockPhotos.json", root)));
const force = process.argv.includes("--force");
const quality = (width) => (width > 800 ? 62 : 68);
mkdirSync(target, { recursive: true });

const plans = Object.entries(photos).map(([key, { photo, file, ratio, widths, flip, zoom = 1, focus = [0.5, 0.5] }]) => {
  const [across, down] = ratio.split(":").map(Number);
  const sizes = widths
    .map((width) => ({ width, height: Math.round((width * down) / across), out: fileURLToPath(new URL(`${key}-${width}.webp`, target)) }))
    .filter(({ out }) => force || !existsSync(out));
  return { key, photo, file, flip, zoom, focus, sizes };
}).filter(({ sizes }) => sizes.length > 0);

async function download(url) {
  const response = await fetch(url, { headers: { "User-Agent": "photo-search-script/1.0" } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

/** Cắt đúng tỉ lệ quanh điểm chính của ảnh, rồi thu nhỏ. zoom lớn hơn 1 thì chỉ lấy một phần ảnh, để chủ thể to ra. */
async function crop({ file, flip, zoom, focus, sizes }, folder) {
  const original = join(folder, "goc");
  writeFileSync(original, await download(file));
  const [wide, tall] = execFileSync("identify", ["-format", "%w %h", `${original}[0]`]).toString().split(" ").map(Number);
  for (const { width, height, out } of sizes) {
    const scale = Math.min(wide / width, tall / height) / zoom;
    const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
    const [x, y] = [Math.round((wide - w) * focus[0]), Math.round((tall - h) * focus[1])];
    execFileSync("convert", [`${original}[0]`, "-crop", `${w}x${h}+${x}+${y}`, "+repage", ...(flip ? ["-flop"] : []), "-resize", `${width}x${height}!`, "-strip", "-quality", quality(width), "-define", "webp:method=6", out]);
  }
}

async function make(plan) {
  if (plan.photo) {
    for (const { width, height, out } of plan.sizes) {
      writeFileSync(out, await download(`https://images.unsplash.com/${plan.photo}?${new URLSearchParams({
        w: width, h: height, fit: "crop", crop: "focalpoint", "fp-x": plan.focus[0], "fp-y": plan.focus[1], fm: "webp", q: quality(width),
      })}`));
    }
    return;
  }
  const folder = mkdtempSync(join(tmpdir(), "anh-"));
  try {
    await crop(plan, folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
while (plans.length) await Promise.all(plans.splice(0, 4).map(make));
console.log(`Ảnh minh hoạ ở ${fileURLToPath(target)}`);
