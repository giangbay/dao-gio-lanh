// Xuất sẵn HTML cho từng trang (trang chủ, blog, từng bài viết, 404) vào ../site để máy chủ phục vụ thẳng.
// Google đọc được ngay nội dung đầy đủ; trình duyệt tải thêm JS để React gắn vào (hydrate).
// Bài viết: web/content/blog/*.md, đầu file có khối --- title/description/date/tag/keywords --- ; draft: true thì bỏ qua,
// ngày (date) ở tương lai thì chưa đăng tới khi build lại sau ngày đó.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';

const here = path.dirname(fileURLToPath(import.meta.url));
const CLIENT = path.join(here, 'dist/client');
const OUT = path.resolve(here, '../site');
const { render, CAFE, SITE_URL, ADDRESS, PHONE_TEL, MIN_PRICE, MAX_PRICE } = await import(path.join(here, 'dist/server/entry-server.js'));

const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const jsonForScript = o => JSON.stringify(o).replace(/</g, '\\u003c');
const todayVN = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

// ---------- đọc bài viết ----------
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
  const words = body.split(/\s+/).length;
  // Bài đã có <h1> là tiêu đề trang: đổi # trong nội dung thành ##
  const html = marked.parse(body.replace(/^# /gm, '## '), { gfm: true })
    .replace(/<a href="(https?:\/\/[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"')
    .replace(/<img /g, '<img loading="lazy" decoding="async" ');
  return {
    slug, title: meta.title, description: meta.description, date: meta.date, updated: meta.updated || '',
    tag: meta.tag || '', keywords: meta.keywords || '', image: meta.image || '', draft: meta.draft === 'true',
    minutes: Math.max(1, Math.round(words / 200)), html,
  };
}
const dir = path.join(here, 'content/blog');
const all = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.md')).map(f => parsePost(path.join(dir, f))) : [];
const seen = new Set();
for (const p of all) { if (seen.has(p.slug)) throw new Error(`Trùng slug: ${p.slug}`); seen.add(p.slug); }
const posts = all.filter(p => !p.draft && p.date <= todayVN).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
const card = ({ slug, title, description, date, tag }) => ({ slug, title, description, date, tag });

// ---------- dữ liệu có cấu trúc cho Google ----------
const cafeLd = () => {
  const s = CAFE.social || {};
  const ld = {
    '@context': 'https://schema.org', '@type': 'CafeOrCoffeeShop', '@id': `${SITE_URL}/#cafe`, name: CAFE.name, description: CAFE.tagline, url: `${SITE_URL}/`,
    image: `${SITE_URL}/og-image.jpg`, telephone: '+84' + PHONE_TEL.slice(1),
    address: { '@type': 'PostalAddress', streetAddress: CAFE.address.street, addressLocality: CAFE.address.district, addressRegion: CAFE.address.city, addressCountry: 'VN' },
    servesCuisine: ['Cà phê', 'Nước ép', 'Sinh tố', 'Trà'], priceRange: `${MIN_PRICE}.000₫ – ${MAX_PRICE}.000₫`,
    hasMenu: { '@type': 'Menu', name: `Menu ${CAFE.name}`, url: `${SITE_URL}/#menu`,
      hasMenuSection: CAFE.menu.map(c => ({ '@type': 'MenuSection', name: c.title, hasMenuItem: c.items.map(([name, k]) => ({ '@type': 'MenuItem', name, offers: { '@type': 'Offer', price: k * 1000, priceCurrency: 'VND' } })) })) },
  };
  const same = [s.facebook, s.tiktok].filter(Boolean);
  if (same.length) ld.sameAs = same;
  return ld;
};
const crumbs = list => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: list.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE_URL + url })) });

function head({ title, description, url, type = 'website', image = '/og-image.jpg', ld = [], extra = '', noindex = false }) {
  const abs = image.startsWith('http') ? image : SITE_URL + image;
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}">`,
    `<meta name="robots" content="${noindex ? 'noindex' : 'index, follow, max-image-preview:large'}">`,
    url ? `<link rel="canonical" href="${SITE_URL}${url}">` : '',
    `<meta property="og:type" content="${type}">`, '<meta property="og:locale" content="vi_VN">',
    `<meta property="og:site_name" content="${esc(CAFE.name)}">`, `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`, url ? `<meta property="og:url" content="${SITE_URL}${url}">` : '',
    `<meta property="og:image" content="${abs}">`, '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<link rel="alternate" type="application/rss+xml" title="Blog Cafe 448" href="/blog/rss.xml">',
    extra,
    ...ld.map(o => `<script type="application/ld+json">${jsonForScript(o)}</script>`),
  ].filter(Boolean).join('\n');
}

// ---------- ghép trang ----------
const template = fs.readFileSync(path.join(CLIENT, 'index.html'), 'utf8');
const cssFile = (template.match(/href="(\/assets\/[^"]+\.css)"/) || [])[1];
// Tải trước 2 font chính (chữ Việt) để chữ không nhảy khi font về
const fontsDir = path.join(CLIENT, 'assets');
const preFonts = fs.readdirSync(fontsDir).filter(f => /^(be-vietnam-pro-vietnamese-(700|900)|mali-vietnamese-500)-normal-.*\.woff2$/.test(f))
  .map(f => `<link rel="preload" href="/assets/${f}" as="font" type="font/woff2" crossorigin>`).join('\n');

function page(file, page, props, h) {
  const html = template
    .replace('<!--HEAD-->', head({ ...h, extra: [preFonts, h.extra].filter(Boolean).join('\n') }))
    .replace('<!--APP-->', render(page, props))
    .replace('<!--DATA-->', `<script id="page-data" type="application/json">${jsonForScript({ page, props })}</script>`);
  const out = path.join(OUT, file);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(CLIENT, OUT, { recursive: true });
fs.rmSync(path.join(OUT, 'index.html'));

const street = CAFE.address.street;
page('index.html', 'home', { latest: posts.slice(0, 3).map(card) }, {
  title: `${CAFE.name} · Cà phê, nước ép, sinh tố ở ${street}, ${CAFE.address.district}`,
  description: `${CAFE.name} ở ${ADDRESS}: cà phê muối, bạc xỉu, nước ép, sinh tố và trà từ ${MIN_PRICE}k. Xem menu và giá, gọi hotline hoặc chỉ đường tới quán.`,
  url: '/', ld: [cafeLd(), { '@context': 'https://schema.org', '@type': 'WebSite', name: CAFE.name, url: `${SITE_URL}/` }],
});
page('blog/index.html', 'blog', { posts: posts.map(card) }, {
  title: `Blog ${CAFE.name} · Đồ uống, menu và góc ngồi ở ${street}`,
  description: `Bài viết của ${CAFE.name} (${ADDRESS}): đồ uống, menu, giá và không gian quán.`,
  url: '/blog', ld: [crumbs([['Trang chủ', '/'], ['Blog', '/blog']])],
});
for (const p of posts) {
  const related = posts.filter(x => x.slug !== p.slug).sort((a, b) => (b.tag === p.tag) - (a.tag === p.tag)).slice(0, 3).map(card);
  page(`blog/${p.slug}/index.html`, 'post', { post: { ...card(p), html: p.html, minutes: p.minutes }, related }, {
    title: `${p.title} · ${CAFE.name}`, description: p.description, url: `/blog/${p.slug}`, type: 'article', image: p.image || '/og-image.jpg',
    extra: [`<meta property="article:published_time" content="${p.date}">`, p.keywords ? `<meta name="keywords" content="${esc(p.keywords)}">` : ''].filter(Boolean).join('\n'),
    ld: [{
      '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.description, datePublished: p.date, dateModified: p.updated || p.date,
      inLanguage: 'vi', mainEntityOfPage: `${SITE_URL}/blog/${p.slug}`, image: SITE_URL + (p.image || '/og-image.jpg'),
      author: { '@type': 'Organization', name: CAFE.name, url: `${SITE_URL}/` }, publisher: { '@id': `${SITE_URL}/#cafe`, '@type': 'CafeOrCoffeeShop', name: CAFE.name },
      ...(p.keywords ? { keywords: p.keywords } : {}),
    }, crumbs([['Trang chủ', '/'], ['Blog', '/blog'], [p.title, `/blog/${p.slug}`]])],
  });
}
page('404.html', '404', {}, { title: `Không tìm thấy trang · ${CAFE.name}`, description: 'Trang này không có hoặc đã chuyển chỗ.', noindex: true });

// ---------- sitemap, robots, RSS ----------
const lastmod = posts.length ? posts[0].date : todayVN;
const urls = [['/', lastmod, '1.0'], ['/blog', lastmod, '0.8'], ...posts.map(p => [`/blog/${p.slug}`, p.updated || p.date, '0.7'])];
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, d, pr]) => `<url><loc>${SITE_URL}${u}</loc><lastmod>${d}</lastmod><priority>${pr}</priority></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /quan-tri\nDisallow: /api/\nSitemap: ${SITE_URL}/sitemap.xml\n`);
fs.writeFileSync(path.join(OUT, 'blog/rss.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Blog ${esc(CAFE.name)}</title><link>${SITE_URL}/blog</link><description>Bài viết của ${esc(CAFE.name)}</description><language>vi</language>\n${posts.slice(0, 20).map(p => `<item><title>${esc(p.title)}</title><link>${SITE_URL}/blog/${p.slug}</link><guid>${SITE_URL}/blog/${p.slug}</guid><pubDate>${new Date(p.date + 'T08:00:00+07:00').toUTCString()}</pubDate><description>${esc(p.description)}</description></item>`).join('\n')}\n</channel></rss>\n`);

console.log(`Đã xuất ${posts.length + 3} trang vào site/ (${posts.length} bài viết${all.length - posts.length ? `, ${all.length - posts.length} bài nháp hoặc hẹn ngày` : ''})${cssFile ? '' : ' — cảnh báo: không thấy file CSS'}`);
