// Website quán Cafe 448 (trang chủ /): server ghép menu thật (hằng CAFE trong server.js) vào public/cafe.html
// lúc đọc file, nên trang có sẵn menu ngay khi tải (tốt cho Google, Zalo, Facebook) mà không cần gọi API.
// Bài viết và sản phẩm do trang /quan-tri quản lý được cafe.js tải thêm từ /api/public/posts và /api/public/products.
'use strict';

const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function renderMenu(cafe) {
  return cafe.menu.map(cat => `
      <section class="menu-group" id="menu-${esc(cat.id)}" aria-labelledby="mh-${esc(cat.id)}">
        <h3 id="mh-${esc(cat.id)}"><span class="menu-ico" aria-hidden="true">${esc(cat.icon)}</span>${esc(cat.title)} <small lang="en">${esc(cat.sub)}</small></h3>
        <ul>${cat.items.map(([name, k, en]) => `
          <li><span class="mi-name">${esc(name)}<small lang="en">${esc(en)}</small></span><span class="mi-dots" aria-hidden="true"></span><span class="mi-price">${esc(k)}k</span></li>`).join('')}
        </ul>
      </section>`).join('');
}

function renderChips(cafe) {
  return cafe.menu.map(cat => `<a class="chip" href="#menu-${esc(cat.id)}">${esc(cat.icon)} ${esc(cat.title)}</a>`).join('');
}

// Dữ liệu có cấu trúc cho Google (quán cà phê, địa chỉ, điện thoại, menu). Chỉ dùng thông tin có trong hằng CAFE.
function renderLd(cafe, base) {
  const prices = cafe.menu.flatMap(c => c.items.map(i => i[1]));
  const phone = (cafe.hours.match(/0\d[\d ]{7,12}\d/) || [''])[0].replace(/\s/g, '');
  const ld = {
    '@context': 'https://schema.org', '@type': 'CafeOrCoffeeShop', name: cafe.name, description: cafe.tagline,
    address: { '@type': 'PostalAddress', streetAddress: '448 Tây Sơn', addressLocality: 'Đống Đa', addressRegion: 'Hà Nội', addressCountry: 'VN' },
    servesCuisine: ['Cà phê', 'Nước ép', 'Sinh tố', 'Trà'],
    priceRange: `${Math.min(...prices)}.000₫ – ${Math.max(...prices)}.000₫`,
    hasMenu: {
      '@type': 'Menu', name: `Menu ${cafe.name}`,
      hasMenuSection: cafe.menu.map(c => ({ '@type': 'MenuSection', name: c.title, hasMenuItem: c.items.map(([name, k]) => ({ '@type': 'MenuItem', name, offers: { '@type': 'Offer', price: k * 1000, priceCurrency: 'VND' } })) })),
    },
  };
  if (phone) ld.telephone = '+84' + phone.slice(1);
  if (base) ld.url = base + '/';
  return JSON.stringify(ld).replace(/</g, '\\u003c');
}

function renderCafePage(html, cafe, base) {
  const phone = (cafe.hours.match(/0\d[\d ]{7,12}\d/) || [''])[0];
  let out = html
    .replace('<!--MENU-->', renderMenu(cafe))
    .replace('<!--MENU_CHIPS-->', renderChips(cafe))
    .replace('<!--LD-->', `<script type="application/ld+json">${renderLd(cafe, base)}</script>`)
    .replace(/<!--TOPPING-->/g, esc(cafe.topping))
    .replace(/<!--PHONE-->/g, esc(phone))
    .replace(/<!--PHONE_TEL-->/g, esc(phone.replace(/\s/g, '')));
  if (base) {
    out = out.replace('</head>', `<link rel="canonical" href="${base}/">\n<meta property="og:url" content="${base}/">\n</head>`);
  }
  return out;
}

module.exports = { renderCafePage, renderMenu };
