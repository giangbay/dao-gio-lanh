// Xuất sẵn HTML cho từng trang (trang chủ, blog, từng bài viết, 404) vào ../site để máy chủ phục vụ thẳng,
// và chuẩn bị ../ssr/ (render.mjs, template.html, posts.json) để máy chủ ghép thêm bài đăng từ /quan-tri lúc chạy.
// Bài viết trong repo: content/blog/*.md, đầu file có khối --- title/description/date/tag/keywords/cover --- ;
// draft: true thì bỏ qua; ngày (date) ở tương lai thì chưa đăng tới khi build lại sau ngày đó.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { marked } from 'marked';

const here = path.dirname(fileURLToPath(import.meta.url));
const CLIENT = path.join(here, 'dist/client');
const OUT = path.resolve(here, '../site');
const SSR = path.resolve(here, '../ssr');
const { renderPage, sitemapXml, robotsTxt, rssXml } = await import(pathToFileURL(path.join(SSR, 'render.mjs')).href);
const todayVN = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

function parsePost(file) {
  const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!m) throw new Error(`${path.basename(file)}: thiếu khối --- ở đầu file`);
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([a-zA-Z]+):\s*(.*)$/.exec(line);
    if (kv) meta[kv[1]] = kv[2].replace(/^["']|["']$/g, '').trim();
  }
  const slug = (meta.slug || path.basename(file, '.md')).toLowerCase();
  for (const k of ['title', 'description', 'date']) if (!meta[k]) throw new Error(`${path.basename(file)}: thiếu ${k}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) throw new Error(`${path.basename(file)}: date phải dạng YYYY-MM-DD`);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error(`${path.basename(file)}: slug chỉ gồm a-z, 0-9 và dấu gạch`);
  const body = m[2].trim();
  const html = marked.parse(body.replace(/^# /gm, '## '), { gfm: true })
    .replace(/<a href="(https?:\/\/[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"')
    .replace(/<img /g, '<img loading="lazy" decoding="async" ');
  return {
    slug, title: meta.title, description: meta.description, date: meta.date, updated: meta.updated || '',
    tag: meta.tag || '', keywords: meta.keywords || '', image: meta.cover || '', cover: meta.cover || '', draft: meta.draft === 'true',
    // Quy trình duyệt: status review (chờ Giang duyệt) | scheduled (đã duyệt, đội đã sửa, chờ tới ngày). Không có status: bài cũ, đăng theo ngày.
    status: ['review', 'scheduled'].includes(meta.status) ? meta.status : '', rev: Math.max(1, parseInt(meta.rev, 10) || 1),
    minutes: Math.max(1, Math.round(body.split(/\s+/).length / 200)), html, source: 'repo',
  };
}
const dir = path.join(here, '../../content/blog');
const all = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.md')).map(f => parsePost(path.join(dir, f))) : [];
const seen = new Set();
for (const p of all) { if (seen.has(p.slug)) throw new Error(`Trùng slug: ${p.slug}`); seen.add(p.slug); }
const sortPosts = l => l.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
// Bản xuất sẵn (dự phòng) chỉ có bài cũ không qua quy trình duyệt; bài đã duyệt do máy chủ tự đăng khi đủ điều kiện
const posts = sortPosts(all.filter(p => !p.draft && !p.status && p.date <= todayVN));

// Font tải trước (chữ Việt), để chữ không nhảy khi font về
const assets = fs.readdirSync(path.join(CLIENT, 'assets'));
const preFonts = assets.filter(f => /^(be-vietnam-pro-vietnamese-(700|900)|mali-vietnamese-500)-normal-.*\.woff2$/.test(f))
  .map(f => `<link rel="preload" href="/assets/${f}" as="font" type="font/woff2" crossorigin>`).join('\n');
const template = fs.readFileSync(path.join(CLIENT, 'index.html'), 'utf8');

// Cho máy chủ: mẫu trang, font tải trước, và mọi bài trong repo (cả bài hẹn ngày, máy chủ tự lọc theo ngày)
fs.writeFileSync(path.join(SSR, 'template.html'), template);
fs.writeFileSync(path.join(SSR, 'head.html'), preFonts);
fs.writeFileSync(path.join(SSR, 'posts.json'), JSON.stringify(sortPosts(all.filter(p => !p.draft)).map(({ draft, ...p }) => p)));

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(CLIENT, OUT, { recursive: true });
fs.rmSync(path.join(OUT, 'index.html'));
const write = (file, s) => { const f = path.join(OUT, file); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
write('index.html', renderPage(template, preFonts, '/', posts).html);
write('blog/index.html', renderPage(template, preFonts, '/blog', posts).html);
write('gop-y/index.html', renderPage(template, preFonts, '/gop-y', posts).html);
for (const p of posts) write(`blog/${p.slug}/index.html`, renderPage(template, preFonts, `/blog/${p.slug}`, posts).html);
write('404.html', renderPage(template, preFonts, '/khong-co', posts).html);
write('sitemap.xml', sitemapXml(posts, todayVN));
write('robots.txt', robotsTxt());
write('blog/rss.xml', rssXml(posts));

console.log(`Đã xuất ${posts.length + 3} trang vào site/ (${posts.length} bài viết${all.length - posts.length ? `, ${all.length - posts.length} bài nháp hoặc hẹn ngày` : ''})`);
