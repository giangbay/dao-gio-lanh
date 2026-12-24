// Bài của đội nội dung: các file .md trong content/blog. Đẩy file mới lên GitHub là web có bài, không cần build.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";
import { CONTENT_DIR } from "../lib/paths.js";
import { markdownToHtml } from "./html.js";
import { isDate } from "./text.js";

const BLOG_DIR = resolve(process.env.BLOG_DIR ?? resolve(CONTENT_DIR, "blog"));
const cache = new Map(); // file -> { signature, post }
const warned = new Set();

function parsePost(file) {
  const raw = readFileSync(resolve(BLOG_DIR, file), "utf8").replace(/^\uFEFF/, "");
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!match) throw new Error("thiếu khối --- ở đầu file");
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const pair = /^([a-zA-Z]+):\s*(.*)$/.exec(line);
    if (pair) meta[pair[1]] = pair[2].replace(/^["']|["']$/g, "").trim();
  }
  const slug = (meta.slug || basename(file, ".md")).toLowerCase();
  for (const name of ["title", "description", "date"]) if (!meta[name]) throw new Error(`thiếu ${name}`);
  if (!isDate(meta.date)) throw new Error("date phải dạng YYYY-MM-DD");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("slug chỉ gồm a-z, 0-9 và dấu gạch");
  const body = match[2].trim();
  return {
    slug,
    title: meta.title,
    description: meta.description,
    date: meta.date,
    updated: meta.updated || "",
    tag: meta.tag || "",
    keywords: meta.keywords || "",
    cover: meta.cover || "",
    // Các món bài này nói tới (tên món trong đường dẫn), để hiện ở cột "Đọc về món này".
    items: (meta.mon || "").split(",").map((name) => name.trim()).filter(Boolean),
    // Câu trích ở lề bài đọc, chép đúng một câu có trong bài.
    quote: meta.trich || "",
    draft: meta.draft === "true",
    // Mã bài trong Lịch nội dung (dòng "ma: C448-009"). Có mã thì ngày đăng và việc duyệt theo lịch, không theo tệp này.
    plan: /^C448-\d{3,5}$/.test(meta.ma ?? "") ? meta.ma : "",
    // review: chờ duyệt; scheduled: đã duyệt, đội đã sửa, chờ tới ngày. Không có status: bài cũ, đăng theo ngày.
    status: ["review", "scheduled"].includes(meta.status) ? meta.status : "",
    rev: Math.max(1, Number.parseInt(meta.rev, 10) || 1),
    minutes: Math.max(1, Math.round(body.split(/\s+/).length / 200)),
    html: markdownToHtml(body),
  };
}

function warnOnce(file, message) {
  const key = `${file}: ${message}`;
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`Bỏ qua bài viết hỏng ${key}`);
}

/** Mọi bài hợp lệ, mới nhất trước. File hỏng hoặc trùng đường dẫn bị bỏ qua và ghi cảnh báo. */
export function repoPosts() {
  let files = [];
  try {
    files = readdirSync(BLOG_DIR).filter((file) => file.endsWith(".md")).sort();
  } catch {
    return [];
  }
  const posts = new Map();
  for (const file of files) {
    try {
      const { mtimeMs, size } = statSync(resolve(BLOG_DIR, file));
      const signature = `${mtimeMs}:${size}`;
      if (cache.get(file)?.signature !== signature) cache.set(file, { signature, post: parsePost(file) });
      const { post } = cache.get(file);
      if (post.draft) continue;
      if (posts.has(post.slug)) throw new Error(`trùng đường dẫn ${post.slug}`);
      posts.set(post.slug, post);
    } catch (error) {
      warnOnce(file, error.message);
    }
  }
  return [...posts.values()].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}
