'use strict';
// Website Cafe 448: tải bài viết và sản phẩm do trang /quan-tri quản lý, và chỉ tải hoạt cảnh game
// (art.js + hero.js) khi người xem kéo gần tới mục Trò chơi, để trang chủ mở nhanh trên điện thoại.
(() => {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const vnd = n => Number(n).toLocaleString('vi-VN') + '₫';
  // Nội dung bài viết lưu dạng Markdown thô: bỏ ký hiệu, giữ chữ, không bao giờ chèn làm HTML
  const plain = md => String(md || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^#{1,6}\s*/gm, '').replace(/[*_`>~]/g, '').trim();
  const paras = t => t.split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  const dateVi = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? `${+m[3]}/${+m[2]}/${m[1]}` : ''; };

  async function getJson(url) {
    try { const r = await fetch(url, { headers: { Accept: 'application/json' } }); return r.ok ? await r.json() : null; } catch { return null; }
  }

  async function loadPosts() {
    const list = await getJson('/api/public/posts');
    if (!Array.isArray(list) || !list.length) return;
    const today = new Date().toISOString().slice(0, 10);
    const posts = list.filter(p => !p.publishAt || p.publishAt <= today).sort((a, b) => (b.publishAt || '').localeCompare(a.publishAt || '')).slice(0, 6);
    if (!posts.length) return;
    $('postList').innerHTML = posts.map(p => {
      const text = plain(p.body), short = text.length > 220 ? text.slice(0, 220).replace(/\s+\S*$/, '') + '…' : text;
      const d = dateVi(p.publishAt);
      return `<article class="post"><h3>${esc(p.title)}</h3>${d ? `<time datetime="${esc(p.publishAt)}">${d}</time>` : ''}
        ${text.length > 220 ? `<p class="short">${esc(short)}</p><details><summary>Đọc tiếp</summary><div class="full">${paras(text)}</div></details>` : paras(text)}</article>`;
    }).join('');
    // mở "Đọc tiếp" thì ẩn đoạn tóm tắt
    $('postList').querySelectorAll('details').forEach(d => d.addEventListener('toggle', () => { const s = d.previousElementSibling; if (s) s.hidden = d.open; }));
    $('tin-tuc').classList.remove('hidden');
    document.querySelector('[data-nav-posts]').classList.remove('hidden');
  }

  async function loadProducts() {
    const list = await getJson('/api/public/products');
    if (!Array.isArray(list) || !list.length) return;
    $('prodList').innerHTML = list.slice(0, 24).map(p => `<article class="prod">
        <div class="cat">${esc(p.category)}</div><h3>${esc(p.name)}</h3>
        ${p.description ? `<p>${esc(p.description.slice(0, 180))}</p>` : ''}
        <div class="price">${p.price ? vnd(p.price) : 'Hỏi giá tại quán'}${p.status === 'soldout' ? ' <span class="out">· Tạm hết</span>' : ''}</div>
      </article>`).join('');
    $('san-pham').classList.remove('hidden');
  }

  // Hoạt cảnh game: tải script khi mục Trò chơi sắp hiện
  function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  let artLoading = false;
  function loadArt() {
    if (artLoading) return; artLoading = true;
    loadScript('art.js').then(() => loadScript('hero.js')).then(() => { if (window.startHeroArt) window.startHeroArt(); }).catch(() => {});
  }
  const game = $('tro-choi');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); loadArt(); } }, { rootMargin: '400px 0px' });
    io.observe(game);
  } else loadArt();

  loadPosts();
  loadProducts();
})();
