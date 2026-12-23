// Phần <head> (title, mô tả, canonical, Open Graph, dữ liệu có cấu trúc), sitemap và RSS.
// Dùng chung cho lúc build (prerender.mjs) và lúc máy chủ ghép thêm bài từ /quan-tri (server.js qua ssr/render.mjs).
import { CAFE, SITE_URL, ADDRESS, PHONE_TEL, MIN_PRICE, MAX_PRICE, MAPS_URL } from './data.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export const jsonForScript = o => JSON.stringify(o).replace(/</g, '\\u003c');
const abs = u => (!u ? `${SITE_URL}/og-image.jpg` : /^https?:\/\//.test(u) ? u : SITE_URL + u);

export const cafeLd = () => {
  const s = CAFE.social || {};
  const ld = {
    '@context': 'https://schema.org', '@type': 'CafeOrCoffeeShop', '@id': `${SITE_URL}/#cafe`, name: CAFE.name, description: CAFE.tagline, url: `${SITE_URL}/`,
    image: [`${SITE_URL}/og-image.jpg`, ...(CAFE.photos || []).map(p => p.url)], telephone: '+84' + PHONE_TEL.slice(1),
    address: { '@type': 'PostalAddress', streetAddress: CAFE.address.street, addressLocality: CAFE.address.district, addressRegion: CAFE.address.city, addressCountry: 'VN' },
    servesCuisine: ['Cà phê', 'Nước ép', 'Sinh tố', 'Trà'], priceRange: `${MIN_PRICE}.000₫ – ${MAX_PRICE}.000₫`,
    hasMenu: { '@type': 'Menu', name: `Menu ${CAFE.name}`, url: `${SITE_URL}/#menu`,
      hasMenuSection: CAFE.menu.map(c => ({ '@type': 'MenuSection', name: c.title, hasMenuItem: c.items.map(([name, k]) => ({ '@type': 'MenuItem', name, offers: { '@type': 'Offer', price: k * 1000, priceCurrency: 'VND' } })) })) },
  };
  ld.hasMap = MAPS_URL;
  if (CAFE.hoursSpec) ld.openingHoursSpecification = [{ '@type': 'OpeningHoursSpecification',
    dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], opens: CAFE.hoursSpec.opens, closes: CAFE.hoursSpec.closes }];
  const same = [s.facebook, s.tiktok, CAFE.mapsCid ? MAPS_URL : ''].filter(Boolean);
  if (same.length) ld.sameAs = same;
  return ld;
};
const crumbs = list => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: list.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE_URL + url })) });

export function headHtml({ title, description, url, type = 'website', image, ld = [], extra = '', noindex = false }) {
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}">`,
    `<meta name="robots" content="${noindex ? 'noindex' : 'index, follow, max-image-preview:large'}">`,
    url ? `<link rel="canonical" href="${SITE_URL}${url}">` : '',
    `<meta property="og:type" content="${type}">`, '<meta property="og:locale" content="vi_VN">',
    `<meta property="og:site_name" content="${esc(CAFE.name)}">`, `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`, url ? `<meta property="og:url" content="${SITE_URL}${url}">` : '',
    `<meta property="og:image" content="${esc(abs(image))}">`, image ? '' : '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<link rel="alternate" type="application/rss+xml" title="Blog Cafe 448" href="/blog/rss.xml">',
    extra,
    ...ld.map(o => `<script type="application/ld+json">${jsonForScript(o)}</script>`),
  ].filter(Boolean).join('\n');
}

export const card = ({ slug, title, description, date, tag, cover }) => ({ slug, title, description, date, tag, cover: cover || '' });

// Trang nào, dữ liệu gì, phần <head> nào. posts: mọi bài đã đăng, mới nhất trước.
export function route(path, posts) {
  const street = CAFE.address.street;
  if (path === '/') return { page: 'home', props: { latest: posts.slice(0, 3).map(card) }, head: {
    title: `${CAFE.name} · Cà phê, nước ép, sinh tố ở ${street}, ${CAFE.address.district}`,
    description: `${CAFE.name} ở ${ADDRESS}: cà phê muối, bạc xỉu, nước ép, sinh tố và trà từ ${MIN_PRICE}k. Xem menu và giá, gọi hotline hoặc chỉ đường tới quán.`,
    url: '/', ld: [cafeLd(), { '@context': 'https://schema.org', '@type': 'WebSite', name: CAFE.name, url: `${SITE_URL}/` }],
  } };
  if (path === '/blog') return { page: 'blog', props: { posts: posts.map(card) }, head: {
    title: `Blog ${CAFE.name} · Đồ uống, menu và góc ngồi ở ${street}`,
    description: `Bài viết của ${CAFE.name} (${ADDRESS}): đồ uống, menu, giá và không gian quán.`,
    url: '/blog', ld: [crumbs([['Trang chủ', '/'], ['Blog', '/blog']])],
  } };
  if (path === '/gop-y') return { page: 'feedback', props: {}, head: {
    title: `Góp ý cho ${CAFE.name} · ${street}`,
    description: `Gửi góp ý cho ${CAFE.name} (${ADDRESS}): đồ uống, phục vụ, không gian. Có thể gửi kèm ảnh.`,
    url: '/gop-y', noindex: true,
  } };
  const m = /^\/blog\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(path);
  const p = m && posts.find(x => x.slug === m[1]);
  if (p) {
    const related = posts.filter(x => x.slug !== p.slug).sort((a, b) => (b.tag === p.tag) - (a.tag === p.tag)).slice(0, 3).map(card);
    return { page: 'post', props: { post: { ...card(p), html: p.html, minutes: p.minutes }, related }, head: {
      title: `${p.seoTitle || p.title} · ${CAFE.name}`, description: p.description, url: `/blog/${p.slug}`, type: 'article', image: p.image || '',
      extra: [`<meta property="article:published_time" content="${p.date}">`, p.keywords ? `<meta name="keywords" content="${esc(p.keywords)}">` : ''].filter(Boolean).join('\n'),
      ld: [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.description, datePublished: p.date, dateModified: p.updated || p.date,
        inLanguage: 'vi', mainEntityOfPage: `${SITE_URL}/blog/${p.slug}`, image: abs(p.image),
        author: { '@type': 'Organization', name: CAFE.name, url: `${SITE_URL}/` }, publisher: { '@id': `${SITE_URL}/#cafe`, '@type': 'CafeOrCoffeeShop', name: CAFE.name },
        ...(p.keywords ? { keywords: p.keywords } : {}),
      }, crumbs([['Trang chủ', '/'], ['Blog', '/blog'], [p.title, `/blog/${p.slug}`]])],
    } };
  }
  return { page: '404', status: 404, props: {}, head: { title: `Không tìm thấy trang · ${CAFE.name}`, description: 'Trang này không có hoặc đã chuyển chỗ.', noindex: true } };
}

export function sitemapXml(posts, today) {
  const last = posts.length ? posts[0].date : today;
  const urls = [['/', last, '1.0'], ['/blog', last, '0.8'], ...posts.map(p => [`/blog/${p.slug}`, p.updated || p.date, '0.7'])];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, d, pr]) => `<url><loc>${SITE_URL}${u}</loc><lastmod>${d}</lastmod><priority>${pr}</priority></url>`).join('\n')}\n</urlset>\n`;
}
export const robotsTxt = () => `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /quan-tri\nDisallow: /object\nDisallow: /api/\nSitemap: ${SITE_URL}/sitemap.xml\n`;
export function rssXml(posts) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Blog ${esc(CAFE.name)}</title><link>${SITE_URL}/blog</link><description>Bài viết của ${esc(CAFE.name)}</description><language>vi</language>\n${posts.slice(0, 20).map(p => `<item><title>${esc(p.title)}</title><link>${SITE_URL}/blog/${p.slug}</link><guid>${SITE_URL}/blog/${p.slug}</guid><pubDate>${new Date(p.date + 'T08:00:00+07:00').toUTCString()}</pubDate><description>${esc(p.description)}</description></item>`).join('\n')}\n</channel></rss>\n`;
}
