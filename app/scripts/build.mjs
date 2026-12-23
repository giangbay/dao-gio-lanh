// Dựng giao diện cho trình duyệt (build/client) và bộ dựng HTML cho máy chủ (build/server).
import { writeFileSync } from "node:fs";
import { build } from "vite";
import { appRoot, digestFile, sourceDigest } from "./source-digest.mjs";

const common = { root: appRoot, logLevel: "warn" };
await build({ ...common, build: { outDir: "build/client", emptyOutDir: true } });
await build({ ...common, build: { outDir: "build/server", emptyOutDir: true, ssr: "src/entry-server.jsx", minify: true } });
writeFileSync(digestFile, `${sourceDigest()}\n`);
console.log("Đã dựng xong app/build.");
