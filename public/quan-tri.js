// Trang quản trị Cafe 448: gọi API /api/cms/* của server (xem cms.js).
// Mọi chữ do người dùng nhập đều đưa vào trang bằng textContent, không chèn HTML.
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) el.append(k.nodeType ? k : String(k));
    return el;
  };
  const vnd = n => (Number(n) || 0).toLocaleString('vi-VN') + '₫';
  const num = n => (Number(n) || 0).toLocaleString('vi-VN');
  const when = t => (t ? new Date(t).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
  const dmy = s => (s ? s.split('-').reverse().join('/') : '');

  const LABEL = {
    platform: { web: 'Web / Blog', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube', x: 'X' },
    status: { idea: 'Ý tưởng', draft: 'Nháp', review: 'Chờ duyệt', scheduled: 'Đã hẹn', published: 'Đã đăng' },
    topic: { cafe: 'Cafe 448', music: 'Âm nhạc trong game', dj: 'DJ', cooking: 'Nấu ăn', life: 'Đời sống', game: 'Game', other: 'Khác' },
    pstatus: { active: 'Đang bán', hidden: 'Ẩn', soldout: 'Hết hàng' },
    role: { player: 'Người chơi', vip: 'Khách VIP', staff: 'Nhân viên', dj: 'DJ' },
    lang: { vi: 'Tiếng Việt', en: 'English' },
  };
  const opts = (map, cur) => Object.entries(map).map(([v, t]) => h('option', { value: v, selected: v === cur }, t));

  // ---- Gọi API ----
  async function api(path, body) {
    const r = await fetch('/api/cms/' + path, body === undefined ? { credentials: 'same-origin' }
      : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CMS': '1' }, body: JSON.stringify(body) });
    let data = null; try { data = await r.json(); } catch { /* không phải JSON */ }
    if (r.status === 401 && path !== 'login') { showLogin(); throw new Error('Cần đăng nhập lại.'); }
    if (!r.ok) throw new Error((data && data.error) || `Lỗi ${r.status}`);
    return data;
  }
  let toastT = 0;
  function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }

  // ---- Đăng nhập ----
  function showLogin() { $('app').classList.add('hidden'); $('login').classList.remove('hidden'); $('lUser').focus(); }
  async function doLogin(body) {
    $('loginErr').textContent = '';
    try { const r = await api('login', body); $('lPass').value = ''; $('lKey').value = ''; start(r.user); }
    catch (e) { $('loginErr').textContent = e.message; }
  }
  $('loginForm').addEventListener('submit', e => { e.preventDefault(); doLogin({ user: $('lUser').value, pass: $('lPass').value }); });
  $('keyBtn').addEventListener('click', () => doLogin({ key: $('lKey').value }));
  $('logout').addEventListener('click', async () => { try { await api('logout', {}); } catch { /* bỏ qua */ } showLogin(); });

  // ---- Điều hướng ----
  const TABS = { overview: ['Tổng quan', renderOverview], posts: ['Bài viết', renderPosts], products: ['Sản phẩm', renderProducts], users: ['Người dùng', renderUsers], metrics: ['Số liệu', renderMetrics] };
  let tab = 'overview';
  document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => go(b.dataset.tab)));
  function go(t) {
    if (!TABS[t]) t = 'overview';
    tab = t; location.hash = t;
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
    $('title').textContent = TABS[t][0];
    $('actions').replaceChildren();
    $('view').replaceChildren(h('div', { class: 'empty' }, 'Đang tải…'));
    TABS[t][1]().catch(e => $('view').replaceChildren(h('div', { class: 'empty' }, e.message)));
  }
  function start(user) {
    $('who').textContent = user;
    $('login').classList.add('hidden'); $('app').classList.remove('hidden');
    go(location.hash.slice(1) || 'overview');
  }
  const action = (text, fn, cls = 'btn primary') => $('actions').append(h('button', { class: cls, onclick: fn }, text));

  // ---- Ngăn kéo sửa ----
  let onSave = null, onDelete = null;
  function drawer(title, fields, save, del) {
    $('dTitle').textContent = title;
    $('dBody').replaceChildren(...fields);
    $('dDelete').classList.toggle('hidden', !del);
    onSave = save; onDelete = del;
    $('drawer').classList.remove('hidden');
    const first = $('dBody').querySelector('input, textarea, select'); if (first && matchMedia('(min-width: 761px)').matches) first.focus();
  }
  const closeDrawer = () => $('drawer').classList.add('hidden');
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeDrawer));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
  $('dForm').addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData($('dForm')).entries());
    $('dForm').querySelectorAll('input[type=checkbox]').forEach(c => { data[c.name] = c.checked; });
    try { await onSave(data); closeDrawer(); toast('Đã lưu'); go(tab); } catch (err) { toast(err.message); }
  });
  $('dDelete').addEventListener('click', async () => {
    if (!onDelete || !confirm('Xoá mục này? Không lấy lại được.')) return;
    try { await onDelete(); closeDrawer(); toast('Đã xoá'); go(tab); } catch (err) { toast(err.message); }
  });
  const field = (label, name, value = '', type = 'text', extra = {}) => h('label', {}, label, h('input', { name, value, type, ...extra }));
  const area = (label, name, value = '', extra = {}) => h('label', {}, label, h('textarea', { name, ...extra }, value));
  const select = (label, name, map, cur) => h('label', {}, label, h('select', { name }, opts(map, cur)));
  function limited(label, name, value, max) { // ô có đếm ký tự (tiêu đề SEO, mô tả SEO)
    const input = h('input', { name, value, maxlength: max }), c = h('span', { class: 'counter' });
    const upd = () => { c.textContent = `${input.value.length}/${max}`; c.classList.toggle('over', input.value.length > max * 0.95); };
    input.addEventListener('input', upd); upd();
    return h('label', {}, label, c, input);
  }

  // ---- Tổng quan ----
  async function renderOverview() {
    const o = await api('overview');
    action('🎮 Vào game', () => { location.href = '/'; }, 'btn');
    action('Đăng xuất', () => $('logout').click(), 'btn ghost');
    const kpi = (l, v, s) => h('div', { class: 'kpi' }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v), s ? h('div', { class: 's' }, s) : null);
    const last = o.series[o.series.length - 1], prev = o.series[o.series.length - 2];
    const delta = (a, b) => (b ? `${a >= b ? '▲' : '▼'} ${Math.abs(Math.round((a - b) / Math.max(1, b) * 100))}% so tuần trước` : 'chưa có tuần trước');
    const k = h('div', { class: 'kpis' },
      kpi('Lượt xem tuần gần nhất', last ? num(last.views) : '—', last ? delta(last.views, prev && prev.views) : 'chưa nhập số liệu'),
      kpi('Lượt bấm về web', last ? num(last.clicks) : '—', last ? delta(last.clicks, prev && prev.clicks) : ''),
      kpi('Bài đã đăng', num(o.posts.byStatus.published), `${num(o.posts.byStatus.review)} chờ duyệt · ${num(o.posts.byStatus.draft)} nháp`),
      kpi('Sản phẩm đang bán', num(o.products.active), `${num(o.products.soldout)} hết hàng`),
      kpi('Người chơi', num(o.users.characters), `${num(o.users.accounts)} tài khoản · ${num(o.users.online)} online`),
      kpi('Đơn cafe hôm nay (game)', o.sales ? num(o.sales.today.orders) : '—', o.sales ? vnd(o.sales.today.revenue) : ''),
    );
    const up = h('div', { class: 'card' }, h('h2', {}, 'Sắp đăng'),
      o.upcoming.length ? h('div', { class: 'list' }, o.upcoming.map(p => h('div', { class: 'item', onclick: () => go('posts') },
        h('div', { class: 'grow' }, h('div', { class: 'main-t' }, p.title), h('div', { class: 'sub' }, LABEL.platform[p.platform])),
        h('div', { class: 'end' }, dmy(p.publishAt), h('br'), h('span', { class: 'pill ' + p.status }, LABEL.status[p.status])))))
        : h('div', { class: 'empty' }, 'Chưa có bài nào hẹn ngày đăng.'));
    const ch = h('div', { class: 'card chart' }, h('h2', {}, 'Lượt xem theo tuần (mọi nền tảng)'),
      o.series.length ? lineChart(o.series, [['views', 'Lượt xem', '#19e3ff']]) : h('div', { class: 'empty' }, 'Nhập số liệu ở mục Số liệu để thấy biểu đồ.'),
      o.series.length ? h('h2', { style: 'margin-top:14px' }, 'Lượt bấm về web theo tuần') : null,
      o.series.length ? lineChart(o.series, [['clicks', 'Lượt bấm về web', '#ff2d95']]) : null);
    $('view').replaceChildren(k, h('div', { class: 'grid2' }, ch, up));
  }

  // Biểu đồ đường SVG đơn giản: mỗi dãy một màu, trục y riêng theo dãy lớn nhất
  function lineChart(rows, series) {
    const W = 560, H = 220, L = 44, R = 12, T = 12, B = 28, NS = 'http://www.w3.org/2000/svg';
    const s = (tag, a) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
    const raw = Math.max(1, ...rows.flatMap(r => series.map(([k]) => r[k])));
    const p10 = 10 ** Math.floor(Math.log10(raw)), mant = [1, 2, 2.5, 5, 10].find(m => m * p10 >= raw), max = mant * p10; // làm tròn lên số đẹp
    const steps = mant === 1 || mant === 2 ? 4 : 5; // vạch chia tròn: 0,25 / 0,5 / 1 / 2 lần luỹ thừa 10
    const x = i => L + (rows.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (rows.length - 1)), y = v => T + (H - T - B) * (1 - v / max);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Biểu đồ theo tuần' });
    for (let i = 0; i <= steps; i++) {
      const v = max * i / steps;
      svg.append(s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: 'rgba(255,255,255,.08)' }));
      const t = s('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end', fill: '#b9b0d6', 'font-size': 11 }); t.textContent = v >= 1000 ? +(v / 1000).toFixed(1) + 'k' : Math.round(v); svg.append(t);
    }
    rows.forEach((r, i) => { if (rows.length <= 8 || i % 2 === 0) { const t = s('text', { x: x(i), y: H - 8, 'text-anchor': 'middle', fill: '#b9b0d6', 'font-size': 11 }); t.textContent = dmy(r.week).slice(0, 5); svg.append(t); } });
    for (const [k, , color] of series) {
      svg.append(s('polyline', { points: rows.map((r, i) => `${x(i)},${y(r[k])}`).join(' '), fill: 'none', stroke: color, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
      rows.forEach((r, i) => { const c = s('circle', { cx: x(i), cy: y(r[k]), r: 3.5, fill: color }); const tt = s('title', {}); tt.textContent = `${dmy(r.week)}: ${num(r[k])}`; c.append(tt); svg.append(c); });
    }
    return h('div', {}, svg, h('div', { class: 'legend' }, series.map(([, l, c]) => h('span', {}, h('i', { style: `background:${c}` }), l))));
  }

  // ---- Bài viết ----
  async function renderPosts() {
    const posts = await api('posts');
    action('+ Bài mới', () => editPost({}));
    const q = h('input', { placeholder: 'Tìm tiêu đề…', type: 'search' });
    const fp = h('select', {}, h('option', { value: '' }, 'Mọi nền tảng'), opts(LABEL.platform));
    const fs = h('select', {}, h('option', { value: '' }, 'Mọi trạng thái'), opts(LABEL.status));
    const box = h('div', { class: 'list' });
    const draw = () => {
      const k = q.value.toLowerCase();
      const rows = posts.filter(p => (!k || p.title.toLowerCase().includes(k)) && (!fp.value || p.platform === fp.value) && (!fs.value || p.status === fs.value))
        .sort((a, b) => (b.publishAt || '').localeCompare(a.publishAt || '') || b.updated - a.updated);
      box.replaceChildren(...(rows.length ? rows.map(p => h('div', { class: 'item', onclick: () => editPost(p) },
        h('div', { class: 'grow' }, h('div', { class: 'main-t' }, p.title), h('div', { class: 'sub' }, `${LABEL.platform[p.platform]} · ${LABEL.topic[p.topic] || ''} · ${LABEL.lang[p.lang]}`)),
        h('div', { class: 'end' }, p.publishAt ? dmy(p.publishAt) : when(p.updated), h('br'), h('span', { class: 'pill ' + p.status }, LABEL.status[p.status]))))
        : [h('div', { class: 'empty' }, posts.length ? 'Không có bài khớp bộ lọc.' : 'Chưa có bài nào. Bấm "+ Bài mới", hoặc dán bài đội nội dung đã viết.')]));
    };
    [q, fp, fs].forEach(e => e.addEventListener('input', draw)); draw();
    $('view').replaceChildren(h('div', { class: 'toolbar' }, q, fp, fs), box);
  }
  function editPost(p) {
    drawer(p.id ? 'Sửa bài viết' : 'Bài viết mới', [
      field('Tiêu đề', 'title', p.title || '', 'text', { required: true, maxlength: 200 }),
      h('div', { class: 'row2' }, select('Nền tảng', 'platform', LABEL.platform, p.platform || 'web'), select('Trạng thái', 'status', LABEL.status, p.status || 'draft')),
      h('div', { class: 'row2' }, select('Chủ đề', 'topic', LABEL.topic, p.topic || 'cafe'), select('Ngôn ngữ', 'lang', LABEL.lang, p.lang || 'vi')),
      field('Ngày đăng', 'publishAt', p.publishAt || '', 'date'),
      area('Nội dung (Markdown hoặc chữ thường)', 'body', p.body || '', { rows: 12, maxlength: 60000 }),
      field('Link video / ảnh (nếu có)', 'mediaUrl', p.mediaUrl || '', 'url', { placeholder: 'https://…' }),
      h('h3', { class: 'hint' }, 'SEO'),
      limited('Tiêu đề SEO (≤ 60 ký tự là đẹp)', 'seoTitle', p.seoTitle || '', 70),
      limited('Mô tả SEO (≤ 160 ký tự)', 'seoDesc', p.seoDesc || '', 170),
      field('Từ khoá, cách nhau bằng dấu phẩy', 'keywords', p.keywords || ''),
      field('Đường dẫn (để trống sẽ tự tạo từ tiêu đề)', 'slug', p.slug || ''),
    ], d => api('posts/save', { ...d, id: p.id }), p.id && (() => api('posts/delete', { id: p.id })));
  }

  // ---- Sản phẩm ----
  async function renderProducts() {
    const items = await api('products');
    action('+ Sản phẩm', () => editProduct({}));
    const q = h('input', { placeholder: 'Tìm sản phẩm…', type: 'search' });
    const box = h('div', { class: 'list' });
    const draw = () => {
      const k = q.value.toLowerCase(), rows = items.filter(p => !k || p.name.toLowerCase().includes(k) || p.category.toLowerCase().includes(k));
      box.replaceChildren(...(rows.length ? rows.map(p => h('div', { class: 'item', onclick: () => editProduct(p) },
        h('div', { class: 'grow' }, h('div', { class: 'main-t' }, p.name), h('div', { class: 'sub' }, `${p.category} · còn ${num(p.stock)}${p.gamePrice ? ` · bán trong game ${num(p.gamePrice)} vàng` : ''}`)),
        h('div', { class: 'end' }, vnd(p.price), h('br'), h('span', { class: 'pill ' + p.status }, LABEL.pstatus[p.status]))))
        : [h('div', { class: 'empty' }, items.length ? 'Không có sản phẩm khớp.' : 'Chưa có sản phẩm. Thêm hàng Nga khi bạn có danh sách.')]));
    };
    q.addEventListener('input', draw); draw();
    $('view').replaceChildren(h('div', { class: 'toolbar' }, q), box);
  }
  function editProduct(p) {
    drawer(p.id ? 'Sửa sản phẩm' : 'Sản phẩm mới', [
      field('Tên sản phẩm', 'name', p.name || '', 'text', { required: true, maxlength: 120 }),
      h('div', { class: 'row2' }, field('Danh mục', 'category', p.category || 'Hàng Nga', 'text', { maxlength: 60, list: 'cats' }), select('Trạng thái', 'status', LABEL.pstatus, p.status || 'active')),
      h('datalist', { id: 'cats' }, ['Hàng Nga', 'Đồ uống', 'Bánh', 'Merch Cafe 448', 'Vé sự kiện DJ'].map(c => h('option', { value: c }))),
      h('div', { class: 'row2' }, field('Giá (VND)', 'price', p.price ?? '', 'number', { min: 0, step: 1000, inputmode: 'numeric' }), field('Tồn kho', 'stock', p.stock ?? 0, 'number', { min: 0 })),
      area('Mô tả', 'description', p.description || '', { rows: 5, maxlength: 4000 }),
      field('Link ảnh', 'imageUrl', p.imageUrl || '', 'url', { placeholder: 'https://…' }),
      field('Giá trong game (vàng, 0 = không bán trong game)', 'gamePrice', p.gamePrice ?? 0, 'number', { min: 0 }),
    ], d => api('products/save', { ...d, id: p.id }), p.id && (() => api('products/delete', { id: p.id })));
  }

  // ---- Người dùng ----
  const AV = ['#ff2d95', '#19e3ff', '#ffe14d', '#8b5cff', '#9bff4d'];
  const plain = s => { const d = document.createElement('div'); d.textContent = String(s || '').replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'); return d.textContent.replace(/\s+/g, ' ').trim(); };
  async function renderUsers() {
    const q = h('input', { placeholder: 'Tìm tên nhân vật hoặc tài khoản…', type: 'search' });
    const fr = h('select', {}, h('option', { value: '' }, 'Mọi vai trò'), opts(LABEL.role), h('option', { value: 'banned' }, 'Đã khoá'), h('option', { value: 'online' }, 'Đang online'));
    const box = h('div', { class: 'list' });
    let rows = [], t = 0;
    const load = async () => { rows = await api('users?q=' + encodeURIComponent(q.value.slice(0, 40))); draw(); };
    const draw = () => {
      const r = rows.filter(u => !fr.value || (fr.value === 'banned' ? u.banned : fr.value === 'online' ? u.online : u.role === fr.value));
      box.replaceChildren(...(r.length ? r.map(u => h('div', { class: 'item', onclick: () => editUser(u) },
        h('div', { class: 'avatar', style: `background:${AV[u.name.length % AV.length]}` }, Array.from(u.name)[0] || '?'),
        h('div', { class: 'grow' }, h('div', { class: 'main-t' }, u.name, u.title ? ` · ${u.title}` : ''),
          h('div', { class: 'sub' }, `${u.account ? '@' + u.account : 'khách'} · ${num(u.gold)} vàng · ❤️ ${num(u.likes)} · ${u.online ? 'đang online' : 'vào lần cuối ' + when(u.lastSeen)}`)),
        h('div', { class: 'end' }, u.banned ? h('span', { class: 'pill banned' }, 'Đã khoá') : h('span', { class: 'pill ' + u.role }, LABEL.role[u.role]), u.admin ? h('div', { class: 'sub' }, 'quản trị') : null)))
        : [h('div', { class: 'empty' }, 'Chưa có người chơi nào khớp.')]));
    };
    q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 250); });
    fr.addEventListener('input', draw);
    $('view').replaceChildren(h('div', { class: 'toolbar' }, q, fr), box);
    action('Làm mới', load, 'btn');
    await load();
  }
  function editUser(u) {
    drawer(`Hồ sơ: ${u.name}`, [
      h('p', { class: 'hint' }, `${u.account ? 'Tài khoản @' + u.account : 'Nhân vật khách (chưa đăng ký tài khoản)'} · ❤️ ${num(u.likes)} lượt thích · trạng thái: ${u.status || '—'}`),
      h('div', { class: 'row2' }, select('Vai trò', 'role', LABEL.role, u.role), field('Danh hiệu hiển thị', 'title', u.title, 'text', { maxlength: 40, placeholder: 'VD: Khách quen, DJ khách mời' })),
      field('Vàng trong game', 'gold', u.gold, 'number', { min: 0, max: 10000000 }),
      area('Tiểu sử (người chơi khác xem bằng lệnh /hoso)', 'bio', plain(u.bio), { rows: 5, maxlength: 1200 }),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'banned', checked: u.banned }), 'Khoá nhân vật (không vào game được)'),
      h('p', { class: 'hint' }, 'Người chơi trong game gõ /hoso tên để xem hồ sơ, /thich tên để thả tim. Danh hiệu và vai trò hiện trong hồ sơ.'),
    ], d => api('users/save', { token: u.token, role: d.role, title: d.title, gold: d.gold, banned: d.banned,
      ...(d.bio === plain(u.bio) ? {} : { bio: d.bio ? `<p>${d.bio.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))}</p>` : '' }) }));
  }

  // ---- Số liệu ----
  const monday = (d = new Date()) => { const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
  async function renderMetrics() {
    const rows = await api('metrics');
    action('+ Nhập số liệu tuần', () => editMetric({ week: monday() }));
    const weeks = [...new Set(rows.map(r => r.week))].sort().reverse();
    if (!weeks.length) return $('view').replaceChildren(h('div', { class: 'empty' }, 'Mỗi Chủ nhật, mở từng ứng dụng (TikTok, YouTube, Facebook, X) xem số liệu 7 ngày rồi bấm "+ Nhập số liệu tuần". Mất khoảng 5 phút.'));
    const plats = Object.keys(LABEL.platform);
    const tot = w => { const r = rows.filter(x => x.week === w); return { week: w, views: r.reduce((s, x) => s + x.views, 0), clicks: r.reduce((s, x) => s + x.clicks, 0) }; };
    const byPf = weeks.slice(0, 12).reverse().map(w => Object.fromEntries([['week', w], ...plats.map(pf => [pf, (rows.find(r => r.week === w && r.platform === pf) || {}).views || 0])]));
    const COLORS = { web: '#9bff4d', facebook: '#8b5cff', tiktok: '#ff2d95', youtube: '#ffe14d', x: '#19e3ff' };
    const used = plats.filter(pf => rows.some(r => r.platform === pf));
    const chart = h('div', { class: 'grid2' },
      h('div', { class: 'card chart' }, h('h2', {}, 'Lượt xem theo nền tảng'), lineChart(byPf, used.map(pf => [pf, LABEL.platform[pf], COLORS[pf]]))),
      h('div', { class: 'card chart' }, h('h2', {}, 'Lượt bấm về web (tổng)'), lineChart(weeks.slice(0, 12).reverse().map(tot), [['clicks', 'Lượt bấm về web', '#ff2d95']])));
    const table = h('div', { class: 'card scroll' }, h('h2', {}, 'Chi tiết'), h('table', { class: 't' },
      h('tr', {}, ['Tuần', 'Nền tảng', 'Bài', 'Lượt xem', 'Theo dõi', 'Mới', 'Bấm về web', 'Đơn'].map((t, i) => h('th', { class: i > 1 ? 'n' : '' }, t))),
      weeks.flatMap(w => plats.map(pf => rows.find(r => r.week === w && r.platform === pf)).filter(Boolean).map(r => h('tr', { style: 'cursor:pointer', onclick: () => editMetric(r) },
        h('td', {}, dmy(r.week)), h('td', {}, LABEL.platform[r.platform]), h('td', { class: 'n' }, num(r.posts)), h('td', { class: 'n' }, num(r.views)),
        h('td', { class: 'n' }, num(r.followers)), h('td', { class: 'n' }, (r.newFollowers > 0 ? '+' : '') + num(r.newFollowers)), h('td', { class: 'n' }, num(r.clicks)), h('td', { class: 'n' }, num(r.orders)))))));
    $('view').replaceChildren(chart, h('div', { style: 'height:12px' }), table);
  }
  function editMetric(m) {
    drawer('Số liệu tuần', [
      h('div', { class: 'row2' }, field('Tuần bắt đầu (Thứ Hai)', 'week', m.week || monday(), 'date', { required: true }), select('Nền tảng', 'platform', LABEL.platform, m.platform || 'tiktok')),
      h('div', { class: 'row2' }, field('Số bài/video đã đăng', 'posts', m.posts ?? 0, 'number', { min: 0 }), field('Lượt xem', 'views', m.views ?? 0, 'number', { min: 0 })),
      h('div', { class: 'row2' }, field('Tổng người theo dõi', 'followers', m.followers ?? 0, 'number', { min: 0 }), field('Người theo dõi mới', 'newFollowers', m.newFollowers ?? 0, 'number')),
      h('div', { class: 'row2' }, field('Lượt bấm link về web', 'clicks', m.clicks ?? 0, 'number', { min: 0 }), field('Đơn / đặt bàn từ nền tảng này', 'orders', m.orders ?? 0, 'number', { min: 0 })),
      field('Ghi chú', 'note', m.note || '', 'text', { maxlength: 500 }),
    ], d => api('metrics/save', d), m.id && (() => api('metrics/delete', { id: m.id })));
  }

  // ---- Khởi động ----
  window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (t !== tab && TABS[t] && !$('app').classList.contains('hidden')) go(t); });
  fetch('/api/cms/me', { credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null)).then(r => (r ? start(r.user) : showLogin())).catch(showLogin);
})();
