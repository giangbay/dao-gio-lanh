import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { digestFile, sourceDigest } from "../scripts/source-digest.mjs";

test("bản dựng trong app/build khớp mã nguồn", () => {
  assert.equal(readFileSync(digestFile, "utf8").trim(), sourceDigest(), "Mã nguồn đã đổi: chạy `npm run build` rồi commit cả app/build.");
});
