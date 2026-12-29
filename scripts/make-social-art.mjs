// Dựng ảnh và hoạt hoạ cho bài mạng xã hội từ một tệp JSON, và chặn hình trùng.
//
//   node scripts/make-social-art.mjs content/gbp/mau-hinh/do-vui-bac-xiu.json --ra /tmp/anh          dựng thử
//   node scripts/make-social-art.mjs content/gbp/mau-hinh/do-vui-bac-xiu.json --ra /tmp/anh --ghi    dựng và ghi vào sổ hình đã dùng
//
// Tệp JSON: { "ngay": "2026-12-30", "buoi": "sang", "kenh": "facebook", "dang": "meme",
//             "hinh": [{ "kho": "doc", "khung": "motCau", … }] }  hoặc  { …, "phim": { "ten": "thuHai" } }
// Ảnh thật của quán: "hinh": [{ "anh": "public/photos/quay-pha-che.jpg", "kho": "doc", "cat": [585, 745, 492, 615] }]  (cat: trái, trên, rộng, cao; bỏ trống thì lấy giữa ảnh)
// Khung hình ở scripts/social-art/templates.js, nhân vật ở src/social-art/characters.js, hoạt hoạ ở clips.js.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { CLIPS } from "./social-art/clips.js";
import { findRepeat, picturesOf } from "./social-art/ledger.js";
import { openStudio } from "./social-art/render.js";

const ROOT = resolve(import.meta.dirname, "..");
const LEDGER = resolve(ROOT, "content/gbp/so-hinh.json");
const FPS = 24;
const [file, ...flags] = process.argv.slice(2);
if (!file) { console.error("Thiếu tệp JSON. Xem đầu tệp scripts/make-social-art.mjs."); process.exit(1); }
const after = (flag) => (flags.includes(flag) ? flags[flags.indexOf(flag) + 1] : "");
const out = resolve(after("--ra") || "/tmp/anh-mxh");
const post = JSON.parse(readFileSync(resolve(file), "utf8"));
const ledger = JSON.parse(readFileSync(LEDGER, "utf8"));
const name = basename(file, ".json");
mkdirSync(out, { recursive: true });

const studio = await openStudio();
const fresh = [];
try {
  for (const picture of picturesOf(post)) {
    const target = resolve(out, `${name}${picture.index ? `-${picture.index + 1}` : ""}.${picture.clip ? "mp4" : "jpg"}`);
    if (picture.clip) await film(picture, target);
    else if (picture.photo) writeFileSync(target, await studio.photo(readFileSync(resolve(ROOT, picture.photo.anh)), picture.photo.cat, picture.size));
    else writeFileSync(target, await studio.shoot(picture.hinh, picture.size));
    const print = await studio.fingerprint();
    const entry = { ngay: post.ngay, buoi: post.buoi, kenh: post.kenh, dang: post.dang, y: picture.idea, ...(picture.photo ? { anh: basename(picture.photo.anh) } : {}), van: print };
    const repeat = findRepeat(entry, [...ledger, ...fresh]);
    if (repeat) { console.error(`TRÙNG: ${basename(target)} ${repeat}. Đổi câu, nhân vật hoặc khung rồi dựng lại.`); process.exitCode = 2; }
    fresh.push(entry);
    console.log(target);
  }
} finally {
  await studio.close();
}
if (flags.includes("--ghi") && !process.exitCode) {
  const same = (entry) => entry.ngay === post.ngay && entry.buoi === post.buoi && entry.kenh === post.kenh;
  const kept = [...ledger.filter((entry) => !same(entry)), ...fresh].sort((a, b) => a.ngay.localeCompare(b.ngay));
  writeFileSync(LEDGER, `[\n${kept.map((entry) => `  ${JSON.stringify(entry)}`).join(",\n")}\n]\n`);
}

async function film({ clip }, target) {
  const { seconds, frame } = CLIPS[clip.ten];
  const encoder = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart", target], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((yes, no) => encoder.on("close", (code) => (code ? no(new Error(`ffmpeg lỗi ${code}`)) : yes())));
  await studio.draw(frame(0, clip), "doc");
  for (let index = 0; index < seconds * FPS; index += 1) {
    await studio.page.evaluate((svg) => { document.body.innerHTML = svg; }, frame(index / FPS, clip));
    encoder.stdin.write(await studio.page.screenshot({ type: "jpeg", quality: 92 }));
  }
  encoder.stdin.end();
  await done;
}
