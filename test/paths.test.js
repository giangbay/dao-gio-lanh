// Công cụ và hướng dẫn chỉ nhắc tới tệp có thật: đội nội dung và đội web làm theo các đường dẫn này mỗi ngày.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { appRoot } from "./helpers.js";

// Tệp tuỳ chọn hoặc được tạo ra lúc chạy.
const OPTIONAL = new Set(["src/data/photoFocus.fixed.json"]);

test("đường dẫn nhắc tới trong scripts/ và tài liệu đều còn", () => {
  const files = [...readdirSync(join(appRoot, "scripts")).map((name) => `scripts/${name}`), "README.md", "docs/giao-dien.md", "docs/so-do-trang.md"];
  for (const file of files) {
    for (const [, path] of readFileSync(join(appRoot, file), "utf8").matchAll(/(?<![\w/.@-])((?:src|server|scripts|content|public|test|deploy|docs)\/[\w./-]+\.(?:jsx?|mjs|css|json|py|sh|md))\b/g)) {
      assert.ok(OPTIONAL.has(path) || existsSync(join(appRoot, path)), `${file} nhắc tới ${path}, tệp này không có`);
    }
  }
});
