// Bộ hình vẽ cho mạng xã hội: khung nào cũng dựng được, và hình cũ không được đăng lại.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { CLIPS } from "../scripts/social-art/clips.js";
import { distance, findRepeat, picturesOf } from "../scripts/social-art/ledger.js";
import { pageOf, TEMPLATES } from "../scripts/social-art/templates.js";

const FOLDER = resolve(import.meta.dirname, "../content/gbp/mau-hinh");
const samples = readdirSync(FOLDER).filter((name) => name.endsWith(".json")).map((name) => JSON.parse(readFileSync(resolve(FOLDER, name), "utf8")));
const entry = (more) => ({ ngay: "2026-12-30", buoi: "sang", kenh: "facebook", y: "một câu vui", van: "f".repeat(64), ...more });

test("mẫu có đủ mọi khung, dựng ra hình có nhân vật và không sót chỗ trống", () => {
  const used = new Set(samples.flatMap((post) => post.hinh ?? []).filter(({ anh }) => !anh).map(({ khung }) => khung));
  assert.deepEqual([...used].sort(), Object.keys(TEMPLATES).sort());
  for (const post of samples) {
    for (const { hinh, size, clip, photo } of picturesOf(post)) {
      if (clip) { assert.match(CLIPS[clip.ten].frame(3, clip), /<svg/); continue; }
      if (photo) { assert.ok(existsSync(resolve(FOLDER, "../../..", photo.anh)), photo.anh); continue; }
      const html = pageOf(hinh, size);
      assert.match(html, /448/);
      assert.doesNotMatch(html, /undefined|NaN|VAR_/, `${post.dang}: ${hinh.khung}`);
    }
  }
});

test("chữ trong tệp được làm sạch, không chèn được mã vào hình", () => {
  const html = pageOf({ khung: "motCau", chu: '<script>alert(1)</script> "xin chào"', canh: [] });
  assert.doesNotMatch(html, /<script>/);
});

test("nền tối thì chữ tự sang trắng, nền sáng thì chữ đậm; vẫn đặt riêng được bằng mau", () => {
  const two = (more) => pageOf({ khung: "haiKhung", khungHinh: [{ nen: "men", chu: "A", canh: [], ...more }, { nen: "vang", chu: "B", canh: [] }] });
  assert.match(two(), /color:#fff;font-size[^>]*>A/);
  assert.match(two(), /color:#14213d;font-size[^>]*>B/);
  assert.match(two({ mau: "vang" }), /color:#ffc[0-9a-f]{3};font-size[^>]*>A/);
});

test("hoạt hoạ nào cũng dựng được ở mọi thời điểm", () => {
  for (const { seconds, frame } of Object.values(CLIPS)) for (let t = 0; t <= seconds; t += 0.25) assert.doesNotMatch(frame(t), /undefined|NaN/);
});

test("phim đổi được chữ: thứ trong tuần, giờ chuông, câu chốt", () => {
  const friday = CLIPS.thuHai.frame(2, { thu: "Thứ Sáu", so: "8" });
  assert.match(friday, /Thứ Sáu\./);
  assert.doesNotMatch(friday, /Thứ Hai/);
  assert.match(CLIPS.dayMuon.frame(5.5, { gio: ["5:00", "9:30"] }), /9:30/);
  assert.match(CLIPS.canhPhin.frame(7.5, { loi: "Câu khác." }), /Câu khác\./);
});

test("ảnh thật của quán: cắt kiểu nào cũng nhận ra, cách nhau ít nhất 30 ngày", () => {
  const photo = (more) => entry({ anh: "quay-pha-che.jpg", y: "ảnh quầy pha chế", ...more });
  assert.match(findRepeat(photo({ ngay: "2027-01-10", van: "0".repeat(64) }), [photo()]), /dùng lại ảnh quay-pha-che/);
  assert.equal(findRepeat(photo({ ngay: "2027-02-10", van: "0".repeat(64) }), [photo()]), "");
  assert.match(findRepeat(photo({ ngay: "2027-02-10" }), [photo()]), /giống hệt/);
  assert.equal(picturesOf({ hinh: [{ anh: "public/photos/quay-pha-che.jpg", kho: "ngang" }] })[0].size, "ngang");
});

test("hình cũ bị chặn: trùng câu trong 120 ngày, hoặc nhìn gần như giống hệt", () => {
  const ledger = [entry()];
  assert.equal(findRepeat(entry(), ledger), "", "dựng lại chính bài đó thì được");
  assert.match(findRepeat(entry({ ngay: "2027-01-20", van: "0".repeat(64) }), ledger), /đúng câu chữ/);
  assert.equal(findRepeat(entry({ ngay: "2027-08-20", van: "0".repeat(64) }), ledger), "");
  assert.match(findRepeat(entry({ ngay: "2027-08-20", y: "câu khác", van: `${"f".repeat(63)}e` }), ledger), /giống hệt/);
  assert.match(findRepeat(entry({ kenh: "google", y: "câu khác" }), ledger), /giống hệt/, "hai kênh cũng không dùng chung hình");
  assert.equal(distance("0f", "00"), 4);
});

test("sổ hình đã dùng luôn đọc được", () => {
  for (const { ngay, van } of JSON.parse(readFileSync(resolve(FOLDER, "../so-hinh.json"), "utf8"))) {
    assert.match(ngay, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(van, /^[0-9a-f]{64}$/);
  }
});
