// Mã băm của mọi file tạo ra bản dựng, để biết app/build có khớp mã nguồn hay không.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const appRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
export const digestFile = join(appRoot, "build/source.sha256");

export function sourceDigest() {
  const files = [
    ...readdirSync(join(appRoot, "src"), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name)),
    ...["index.html", "styles.css", "cafe.css", "vite.config.js", "package-lock.json", "../cafe-data.json"].map((file) => join(appRoot, file)),
  ].sort();
  const hash = createHash("sha256");
  for (const file of files) hash.update(relative(appRoot, file)).update("\0").update(readFileSync(file)).update("\0");
  return hash.digest("hex");
}
