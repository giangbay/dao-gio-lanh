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
    topic: { cafe: 'Quán', drink: 'Đồ uống', menu: 'Menu', space: 'Không gian', event: 'Sự kiện', cooking: 'Công thức', life: 'Đời sống', other: 'Khác' },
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
    try { const r = await api('login', body); $('lPass').value = ''; $('lKey').value = ''; const me = await api('me'); start(me.user, me.gameOn); }
    catch (e) { $('loginErr').textContent = e.message; }
  }
  $('loginForm').addEventListener('submit', e => { e.preventDefault(); doLogin({ user: $('lUser').value, pass: $('lPass').value }); });
  $('keyBtn').addEventListener('click', () => doLogin({ key: $('lKey').value }));
  $('logout').addEventListener('click', async () => { try { await api('logout', {}); } catch { /* bỏ qua */ } showLogin(); });

  // ---- Điều hướng ----
  const TABS = { overview: ['Tổng quan', renderOverview], ops: ['Lịch trình & kết nối', renderOps], posts: ['Bài viết', renderPosts], feedback: ['Góp ý của khách', renderFeedback], products: ['Sản phẩm', renderProducts], users: ['Người dùng', renderUsers], metrics: ['Số liệu', renderMetrics] };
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
  let gameOn = false;
  function start(user, game) {
    gameOn = !!game;
    document.querySelector('.tab[data-tab="users"]').classList.toggle('hidden', !gameOn); // người dùng = nhân vật trong game
    if (!gameOn) delete TABS.users;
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
    action('☕ Xem website', () => { window.open('/', '_blank', 'noopener'); }, 'btn');
    action('Đăng xuất', () => $('logout').click(), 'btn ghost');
    const kpi = (l, v, s) => h('div', { class: 'kpi' }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v), s ? h('div', { class: 's' }, s) : null);
    const last = o.series[o.series.length - 1], prev = o.series[o.series.length - 2];
    const delta = (a, b) => (b ? `${a >= b ? '▲' : '▼'} ${Math.abs(Math.round((a - b) / Math.max(1, b) * 100))}% so tuần trước` : 'chưa có tuần trước');
    const k = h('div', { class: 'kpis' },
      kpi('Lượt xem tuần gần nhất', last ? num(last.views) : '—', last ? delta(last.views, prev && prev.views) : 'chưa nhập số liệu'),
      kpi('Lượt bấm về web', last ? num(last.clicks) : '—', last ? delta(last.clicks, prev && prev.clicks) : ''),
      kpi('Bài đã đăng trên blog', num(o.blog ? o.blog.cms + o.blog.repo : o.posts.byStatus.published), o.blog ? `${num(o.blog.pending.length)} chờ bạn duyệt · ${num(o.posts.byStatus.draft)} nháp của bạn` : ''),
      kpi('Sản phẩm đang bán', num(o.products.active), `${num(o.products.soldout)} hết hàng`),
      kpi('Chờ bạn duyệt', num(o.blog ? o.blog.pending.length : 0), o.blog && o.blog.pending.length ? `hạn gần nhất ${dmy(o.blog.pending[0].deadline)}` : 'không có bài chờ'),
      o.gameOn ? kpi('Người chơi', num(o.users.characters), `${num(o.users.accounts)} tài khoản · ${num(o.users.online)} online`) : null,
      o.gameOn && o.sales ? kpi('Đơn cafe hôm nay (game)', num(o.sales.today.orders), vnd(o.sales.today.revenue)) : null,
    );
    const b = o.blog || { pending: [], working: [], upcoming: [] };
    const otherUp = o.upcoming.filter(p => p.platform !== 'web'); // bài hẹn ngày trên Facebook, TikTok...
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    const up = h('div', { class: 'card' },
      h('h2', {}, `Chờ bạn duyệt (${b.pending.length})`),
      h('p', { class: 'hint' }, 'Bài blog của đội phải được duyệt trước ngày đăng ít nhất 1 tuần. Duyệt kèm góp ý: đội sửa xong mới lên lịch.'),
      b.pending.length ? h('div', { class: 'list' }, b.pending.map(p => h('div', { class: 'item', onclick: () => openReview(p.slug) },
        h('div', { class: 'grow' }, h('div', { class: 'main-t' }, p.title), h('div', { class: 'sub' }, `Đội nội dung · bản ${p.rev} · dự kiến đăng ${dmy(p.date)}`)),
        h('div', { class: 'end' }, 'Hạn duyệt', h('br'), h('span', { class: 'pill ' + (p.deadline < today ? 'soldout' : 'scheduled') }, dmy(p.deadline))))))
        : h('div', { class: 'empty' }, 'Không có bài nào chờ duyệt.'),
      b.working.length ? h('h2', { style: 'margin-top:16px' }, 'Đội đang sửa') : null,
      b.working.length ? h('div', { class: 'list' }, b.working.map(p => h('div', { class: 'item', onclick: () => openReview(p.slug) },
        h('div', { class: 'grow' }, h('div', { class: 'main-t' }, p.title), h('div', { class: 'sub' }, p.state === 'approved' ? 'Đã duyệt, đội đang sửa theo góp ý rồi lên lịch' : 'Bạn đã yêu cầu sửa')),
        h('div', { class: 'end' }, dmy(p.date))))) : null,
      h('h2', { style: 'margin-top:16px' }, 'Sắp đăng'),
      (b.upcoming.length || otherUp.length) ? h('div', { class: 'list' },
        b.upcoming.map(p => h('div', { class: 'item', onclick: () => (p.source === 'repo' ? openReview(p.slug) : go('posts')) },
          h('div', { class: 'grow' }, h('div', { class: 'main-t' }, p.title), h('div', { class: 'sub' }, p.source === 'repo' ? 'Blog · đội nội dung · đã duyệt' : 'Blog · bài của bạn')),
          h('div', { class: 'end' }, dmy(p.date), h('br'), h('span', { class: 'pill scheduled' }, 'Đã lên lịch')))),
        otherUp.map(p => h('div', { class: 'item', onclick: () => go('posts') },
          h('div', { class: 'grow' }, h('div', { class: 'main-t' }, p.title), h('div', { class: 'sub' }, LABEL.platform[p.platform])),
          h('div', { class: 'end' }, dmy(p.publishAt), h('br'), h('span', { class: 'pill ' + p.status }, LABEL.status[p.status])))))
        : h('div', { class: 'empty' }, 'Chưa có bài nào lên lịch.'));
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
  const RSTATE = { pending: ['review', 'Chờ duyệt'], changes: ['soldout', 'Chờ đội sửa'], approved: ['review', 'Đã duyệt · đội đang sửa'], scheduled: ['scheduled', 'Đã lên lịch'], published: ['published', 'Đã đăng'], auto: ['published', 'Tự đăng (chưa duyệt)'] };
  async function renderPosts() {
    const [posts, team] = await Promise.all([api('posts'), api('review').catch(() => [])]);
    action('+ Bài mới', () => editPost({ platform: 'web', topic: 'drink', lang: 'vi', status: 'draft' }));
    const q = h('input', { placeholder: 'Tìm tiêu đề…', type: 'search' });
    const fp = h('select', {}, h('option', { value: '' }, 'Mọi nền tảng'), opts(LABEL.platform));
    const fs = h('select', {}, h('option', { value: '' }, 'Mọi trạng thái'), opts(LABEL.status));
    const src = h('select', {}, opts({ all: 'Mọi người viết', team: 'Đội nội dung', me: 'Bài của tôi' }, team.some(t => t.state === 'pending') ? 'team' : 'all'));
    const box = h('div', { class: 'list' });
    const draw = () => {
      const k = q.value.toLowerCase();
      const teamRows = src.value === 'me' || (fp.value && fp.value !== 'web') ? [] : team.filter(t => (!k || t.title.toLowerCase().includes(k)) && (!fs.value || (RSTATE[t.state] || [])[0] === fs.value || (fs.value === 'scheduled' && t.state === 'scheduled')))
        .sort((a, b) => (a.state === 'pending' ? 0 : 1) - (b.state === 'pending' ? 0 : 1) || b.date.localeCompare(a.date));
      const teamEls = teamRows.map(t => h('div', { class: 'item', onclick: () => openReview(t.slug) },
        h('div', { class: 'thumb' }, '🧑‍💻'),
        h('div', { class: 'grow' }, h('div', { class: 'main-t' }, t.title), h('div', { class: 'sub' }, `Đội nội dung · ${t.tag || 'Blog'}${t.comments.length ? ` · ${t.comments.length} góp ý` : ''}${t.state === 'pending' ? ` · hạn duyệt ${dmy(t.deadline)}` : ''}`)),
        h('div', { class: 'end' }, dmy(t.publishOn || t.date), h('br'), h('span', { class: 'pill ' + RSTATE[t.state][0] }, RSTATE[t.state][1]))));
      const rows = src.value === 'team' ? [] : posts.filter(p => (!k || p.title.toLowerCase().includes(k)) && (!fp.value || p.platform === fp.value) && (!fs.value || p.status === fs.value))
        .sort((a, b) => (b.publishAt || '').localeCompare(a.publishAt || '') || b.updated - a.updated);
      box.replaceChildren(...(rows.length ? rows.map(p => h('div', { class: 'item', onclick: () => editPost(p) },
        p.mediaUrl ? h('img', { class: 'thumb', src: p.mediaUrl, alt: '' }) : h('div', { class: 'thumb' }, '📝'),
        h('div', { class: 'grow' }, h('div', { class: 'main-t' }, p.title), h('div', { class: 'sub' }, `${LABEL.platform[p.platform]} · ${LABEL.topic[p.topic] || 'Khác'} · ${LABEL.lang[p.lang]}${p.status === 'published' && p.platform === 'web' ? ' · /blog/' + p.slug : ''}`)),
        h('div', { class: 'end' }, p.publishAt ? dmy(p.publishAt) : when(p.updated), h('br'), h('span', { class: 'pill ' + p.status }, LABEL.status[p.status]))))
        : []));
      box.prepend(...teamEls);
      if (!box.children.length) box.append(h('div', { class: 'empty' }, 'Không có bài khớp bộ lọc.'));
    };
    [q, fp, fs, src].forEach(e => e.addEventListener('input', draw)); draw();
    $('view').replaceChildren(h('div', { class: 'toolbar' }, q, src, fp, fs), box);
  }
  function editPost(p) {
    if (window.PostEditor) return compose(p);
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
        h('div', { class: 'grow' }, h('div', { class: 'main-t' }, p.name), h('div', { class: 'sub' }, `${p.category} · còn ${num(p.stock)}${gameOn && p.gamePrice ? ` · bán trong game ${num(p.gamePrice)} vàng` : ''}`)),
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
      gameOn ? field('Giá trong game (vàng, 0 = không bán trong game)', 'gamePrice', p.gamePrice ?? 0, 'number', { min: 0 }) : h('input', { type: 'hidden', name: 'gamePrice', value: p.gamePrice ?? 0 }),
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

  // ---- Tải ảnh, video lên (có phần trăm) ----
  function uploadFile(file, onProgress) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', '/api/cms/upload');
      x.withCredentials = true;
      x.setRequestHeader('Content-Type', file.type);
      x.setRequestHeader('X-CMS', '1');
      x.upload.onprogress = e => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      x.onload = () => { let d = null; try { d = JSON.parse(x.responseText); } catch { /* bỏ qua */ } if (x.status === 401) showLogin(); x.status === 200 && d ? resolve(d) : reject(new Error((d && d.error) || `Lỗi ${x.status}`)); };
      x.onerror = () => reject(new Error('Mất kết nối khi tải lên.'));
      x.send(file);
    });
  }

  // ---- Trang soạn bài (toàn màn hình) ----
  function compose(p) {
    const old = document.getElementById('composer'); if (old) old.remove();
    let dirty = false, saving = false, ed = null;
    const bodyHtml = p.format === 'html' ? p.body || '' : p.bodyHtml || '';
    const title = h('textarea', { class: 'c-title', rows: 1, maxlength: 200, placeholder: 'Tiêu đề bài viết', 'aria-label': 'Tiêu đề' });
    title.value = p.title || '';
    const fit = () => { title.style.height = 'auto'; title.style.height = title.scrollHeight + 'px'; };
    const host = h('div', { class: 'c-editor' });
    // cột cài đặt
    const status = h('select', { name: 'status' }, opts(LABEL.status, p.status || 'draft'));
    const publishAt = h('input', { type: 'date', value: p.publishAt || '' });
    const platform = h('select', {}, opts(LABEL.platform, p.platform || 'web'));
    const topic = h('select', {}, opts(LABEL.topic, LABEL.topic[p.topic] ? p.topic : 'other'));
    const lang = h('select', {}, opts(LABEL.lang, p.lang || 'vi'));
    const seoTitle = h('input', { maxlength: 70, value: p.seoTitle || '', placeholder: 'Để trống: dùng tiêu đề bài' });
    const seoDesc = h('textarea', { maxlength: 170, rows: 3, placeholder: 'Để trống: lấy đoạn đầu bài' }); seoDesc.value = p.seoDesc || '';
    const keywords = h('input', { value: p.keywords || '', placeholder: 'cà phê muối tây sơn, quán cafe đống đa' });
    const slug = h('input', { value: p.slug || '', placeholder: 'tu-tao-tu-tieu-de' });
    let cover = p.mediaUrl || '';
    const coverBox = h('div', { class: 'c-cover' });
    const counter = (input, max) => { const c = h('span', { class: 'counter' }); const u = () => { c.textContent = `${input.value.length}/${max}`; c.classList.toggle('over', input.value.length > max * 0.92); }; input.addEventListener('input', u); u(); return c; };
    const slugOf = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
    // xem trước trên Google
    const gT = h('div', { class: 'g-t' }), gU = h('div', { class: 'g-u' }), gD = h('div', { class: 'g-d' });
    const preview = () => {
      gT.textContent = (seoTitle.value || title.value || 'Tiêu đề bài viết') + ' · Cafe 448';
      gU.textContent = 'cafe448.com › blog › ' + (slug.value || slugOf(title.value) || '…');
      const text = (ed ? [...host.querySelector('.pe-content').children].map(e => e.textContent).join(' ') : '').replace(/\s+/g, ' ').trim();
      gD.textContent = seoDesc.value || (text.length > 160 ? text.slice(0, 157) + '…' : text) || 'Mô tả sẽ lấy từ đoạn đầu bài.';
    };
    function drawCover() {
      const pickBtn = h('button', { type: 'button', class: 'btn small' }, cover ? 'Đổi ảnh bìa' : '+ Ảnh bìa');
      pickBtn.onclick = () => { const i = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/avif' }); i.onchange = async () => {
        const f = i.files[0]; if (!f) return;
        pickBtn.disabled = true; pickBtn.textContent = 'Đang tải…';
        try { const file = await window.PostEditor.prepareImage(f); const r = await uploadFile(file, q => { pickBtn.textContent = `Đang tải… ${Math.round(q * 100)}%`; }); cover = r.url; dirty = true; drawCover(); }
        catch (e) { toast(e.message); drawCover(); }
      }; i.click(); };
      coverBox.replaceChildren(cover ? h('img', { src: cover, alt: 'Ảnh bìa' }) : h('div', { class: 'c-cover-empty' }, 'Chưa có ảnh bìa. Bài không có ảnh sẽ dùng hình minh hoạ theo chủ đề.'),
        h('div', { class: 'c-cover-act' }, pickBtn, cover ? h('button', { type: 'button', class: 'btn ghost small', onclick: () => { cover = ''; dirty = true; drawCover(); } }, 'Bỏ ảnh') : null));
    }
    drawCover();
    const lab = (t, el, extra) => h('label', {}, h('span', { class: 'c-lab' }, t, extra || null), el);
    const side = h('aside', { class: 'c-side' },
      h('section', {}, h('h3', {}, 'Đăng bài'), lab('Trạng thái', status), lab('Ngày đăng', publishAt), h('div', { class: 'row2' }, lab('Nền tảng', platform), lab('Chủ đề', topic)), lab('Ngôn ngữ', lang)),
      h('section', {}, h('h3', {}, 'Ảnh bìa'), coverBox),
      h('section', {}, h('h3', {}, 'Trên Google'), h('div', { class: 'gprev' }, gU, gT, gD),
        lab('Tiêu đề SEO', seoTitle, counter(seoTitle, 70)), lab('Mô tả SEO', seoDesc, counter(seoDesc, 170)), lab('Từ khoá', keywords), lab('Đường dẫn', slug)),
      p.id ? h('section', {}, h('button', { type: 'button', class: 'btn danger small', onclick: del }, 'Xoá bài này')) : null);
    const pill = h('span', { class: 'pill ' + (p.status || 'draft') }, LABEL.status[p.status || 'draft']);
    const saved = h('span', { class: 'c-saved' }, p.id ? 'Đã lưu ' + when(p.updated) : 'Chưa lưu');
    const viewBtn = h('a', { class: 'btn ghost small', target: '_blank', rel: 'noopener' }, 'Xem trên web ↗');
    const showView = () => { const live = p.id && p.status === 'published' && p.platform === 'web'; viewBtn.classList.toggle('hidden', !live); viewBtn.href = '/blog/' + (p.slug || ''); };
    const head = h('header', { class: 'c-head' },
      h('button', { type: 'button', class: 'btn ghost small', onclick: close }, '← Bài viết'), pill, saved, h('span', { class: 'grow' }), viewBtn,
      h('button', { type: 'button', class: 'btn small', onclick: () => save() }, 'Lưu'),
      h('button', { type: 'button', class: 'btn primary small', onclick: () => { status.value = 'published'; if (!publishAt.value) publishAt.value = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); save(true); } }, p.status === 'published' ? 'Cập nhật bài' : 'Đăng bài'));
    const wrap = h('div', { id: 'composer', class: 'composer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Soạn bài viết' },
      head, h('div', { class: 'c-grid' }, h('main', { class: 'c-main' }, title, host), side));
    document.body.append(wrap); document.body.classList.add('noscroll');
    ed = window.PostEditor.create(host, { html: bodyHtml || (p.format !== 'html' && p.body ? p.body.split(/\n{2,}/).map(t => `<p>${t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</p>`).join('') : ''),
      upload: uploadFile, listMedia: () => api('media'), onChange: () => { dirty = true; preview(); } });
    [title, seoTitle, seoDesc, slug, keywords, publishAt].forEach(i => i.addEventListener('input', () => { dirty = true; preview(); }));
    [status, platform, topic, lang].forEach(i => i.addEventListener('change', () => { dirty = true; }));
    title.addEventListener('input', fit); setTimeout(fit, 0); preview(); showView();
    if (!p.id) title.focus();
    async function save(publish) {
      if (saving) return; if (!title.value.trim()) { toast('Bài cần có tiêu đề.'); title.focus(); return; }
      saving = true; saved.textContent = 'Đang lưu…';
      try {
        const r = await api('posts/save', { id: p.id, title: title.value.trim(), body: ed.getHTML(), format: 'html', status: status.value, publishAt: publishAt.value, platform: platform.value,
          topic: topic.value, lang: lang.value, seoTitle: seoTitle.value, seoDesc: seoDesc.value, keywords: keywords.value, slug: slug.value, mediaUrl: cover });
        Object.assign(p, r); dirty = false; slug.value = r.slug;
        pill.className = 'pill ' + r.status; pill.textContent = LABEL.status[r.status]; saved.textContent = 'Đã lưu ' + when(r.updated); showView(); preview();
        toast(publish && r.platform === 'web' ? 'Đã đăng: cafe448.com/blog/' + r.slug : 'Đã lưu');
      } catch (e) { saved.textContent = 'Chưa lưu'; toast(e.message); }
      finally { saving = false; }
    }
    async function del() { if (!confirm('Xoá bài này? Không lấy lại được.')) return; try { await api('posts/delete', { id: p.id }); dirty = false; close(); toast('Đã xoá'); } catch (e) { toast(e.message); } }
    function close() {
      if (dirty && !confirm('Bài có thay đổi chưa lưu. Đóng mà không lưu?')) return;
      ed.destroy(); wrap.remove(); document.body.classList.remove('noscroll'); document.removeEventListener('keydown', keys); go('posts');
    }
    function keys(e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } if (e.key === 'Escape' && !document.querySelector('dialog[open]')) close(); }
    document.addEventListener('keydown', keys);
  }

  // ---- Duyệt bài của đội nội dung ----
  async function openReview(slug) {
    const list = await api('review');
    const t = list.find(x => x.slug === slug);
    if (!t) return toast('Không tìm thấy bài.');
    const old = document.getElementById('composer'); if (old) old.remove();
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    const art = h('div', { class: 'pe-content rv-article' });
    art.innerHTML = t.html; // máy chủ đã lọc HTML (content.clean)
    const KIND = { comment: 'Góp ý', changes: 'Yêu cầu sửa', approve: 'Duyệt' };
    const thread = h('div', { class: 'rv-thread' }, t.comments.length ? t.comments.slice().reverse().map(c => h('div', { class: 'rv-c ' + c.kind },
      h('div', { class: 'rv-h' }, h('b', {}, KIND[c.kind] || c.kind), ` · bản ${c.rev} · ${when(c.at)}`), c.text ? h('div', { class: 'rv-t' }, c.text) : null))
      : h('div', { class: 'empty' }, 'Chưa có góp ý.'));
    const note = h('textarea', { rows: 6, maxlength: 4000, placeholder: 'Góp ý cho đội: đoạn nào cần sửa, thêm, bỏ…' });
    const send = async action => {
      if (action !== 'approve' && !note.value.trim()) { toast('Hãy ghi góp ý trước.'); note.focus(); return; }
      try { await api('review/decide', { slug, action, text: note.value.trim() }); toast(action === 'approve' ? (note.value.trim() ? 'Đã duyệt. Đội sẽ sửa theo góp ý rồi lên lịch.' : 'Đã duyệt. Đội sẽ lên lịch đăng.') : action === 'changes' ? 'Đã gửi yêu cầu sửa.' : 'Đã gửi góp ý.'); close(); openReview(slug); }
      catch (e) { toast(e.message); }
    };
    const canDecide = t.state !== 'published' || t.comments.length >= 0;
    const st = RSTATE[t.state];
    const info = h('section', {}, h('h3', {}, 'Thông tin bài'),
      h('div', { class: 'rv-info' },
        h('div', {}, h('span', {}, 'Ngày đăng'), h('b', {}, dmy(t.publishOn || t.date))),
        t.deadline ? h('div', {}, h('span', {}, 'Hạn duyệt'), h('b', { class: t.state === 'pending' && t.deadline < today ? 'late' : '' }, dmy(t.deadline))) : null,
        t.approvedOn ? h('div', {}, h('span', {}, 'Ngày duyệt'), h('b', {}, dmy(t.approvedOn))) : null,
        h('div', {}, h('span', {}, 'Bản'), h('b', {}, String(t.rev))),
        h('div', {}, h('span', {}, 'Chủ đề'), h('b', {}, t.tag || '—')),
        h('div', {}, h('span', {}, 'Dài'), h('b', {}, `${t.minutes || 1} phút đọc`))),
      h('p', { class: 'hint' }, h('b', {}, 'Mô tả trên Google: '), t.description),
      t.keywords ? h('p', { class: 'hint' }, h('b', {}, 'Từ khoá: '), t.keywords) : null,
      t.live ? h('a', { class: 'btn small', href: '/blog/' + t.slug, target: '_blank', rel: 'noopener' }, 'Xem trên web ↗') : null);
    const decideBox = h('section', {}, h('h3', {}, 'Góp ý & duyệt'), note,
      h('div', { class: 'rv-act' },
        h('button', { type: 'button', class: 'btn small', onclick: () => send('comment') }, 'Gửi góp ý'),
        h('button', { type: 'button', class: 'btn danger small', onclick: () => send('changes') }, 'Yêu cầu sửa'),
        t.state !== 'published' ? h('button', { type: 'button', class: 'btn primary small', onclick: () => send('approve') }, 'Duyệt') : null),
      h('p', { class: 'hint' }, 'Duyệt kèm góp ý: đội sửa theo góp ý rồi mới lên lịch. Bài lên web sớm nhất 7 ngày sau ngày duyệt.'));
    const side = h('aside', { class: 'c-side' }, info, canDecide ? decideBox : null, h('section', {}, h('h3', {}, `Lịch sử góp ý (${t.comments.length})`), thread));
    const head = h('header', { class: 'c-head' }, h('button', { type: 'button', class: 'btn ghost small', onclick: close }, '← Quay lại'),
      h('span', { class: 'pill ' + st[0] }, st[1]), h('span', { class: 'c-saved' }, 'Bài của đội nội dung · chỉ đọc'), h('span', { class: 'grow' }));
    const wrap = h('div', { id: 'composer', class: 'composer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Duyệt bài' }, head,
      h('div', { class: 'c-grid' }, h('main', { class: 'c-main' }, h('h1', { class: 'c-title rv-title' }, t.title), h('div', { class: 'c-editor' }, h('div', { class: 'pe' }, h('div', { class: 'pe-body' }, art)))), side));
    document.body.append(wrap); document.body.classList.add('noscroll');
    function keys(e) { if (e.key === 'Escape') close(); }
    function close() { wrap.remove(); document.body.classList.remove('noscroll'); document.removeEventListener('keydown', keys); go(tab); }
    document.addEventListener('keydown', keys);
  }

  // ---- Lịch trình & kết nối ----
  async function renderOps() {
    const o = await api('ops');
    action('🧭 Mở Whiteboard kế hoạch', () => window.open(o.whiteboard || 'about:blank', '_blank', 'noopener'), 'btn');
    action('Làm mới', () => go('ops'), 'btn ghost');
    const ST = { ok: ['ok', 'Xong'], run: ['run', 'Đang chạy'], doing: ['run', 'Đang làm'], next: ['next', 'Sắp tới'], wait: ['wait', 'Chờ Giang'], no: ['no', 'Chưa có'] };
    const st = (k, text) => h('span', { class: 'st ' + ((ST[k] || ST.next)[0]) }, text || (ST[k] || ST.next)[1]);
    const kpi = (l, v, s2) => h('div', { class: 'kpi' }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v), s2 ? h('div', { class: 's' }, s2) : null);
    const conns = o.connections || [];
    const k = h('div', { class: 'kpis' },
      kpi('cafe448.com', o.site && o.site.ok ? 'Hoạt động' : 'Lỗi', o.site ? `bản ${o.site.commit || '?'} · chạy từ ${when(o.site.startedAt)}` : ''),
      kpi('Bài blog đã đăng', num(o.posts ? o.posts.published : 0), o.posts && o.posts.scheduled ? `${num(o.posts.scheduled)} bài hẹn ngày` : 'đội nội dung đăng T2 · T4 · T6'),
      o.lighthouse ? kpi('Lighthouse (điện thoại)', `${o.lighthouse.performance} · ${o.lighthouse.seo}`, 'tốc độ · SEO') : null,
      kpi('Kết nối', `${conns.filter(c => c.status === 'ok').length}/${conns.length}`, (conns.find(c => c.status === 'wait') || {}).note || ''));
    const plan = h('div', { class: 'card' }, h('h2', {}, o.planTitle || 'Kế hoạch'), h('div', { class: 'tl' },
      (o.plan || []).map(w => h('div', { class: 'wk' }, h('h3', {}, w.title), h('ul', {}, w.items.map(it => h('li', {}, h('span', {}, it.text), st(it.status, it.label))))))));
    const teams = h('div', { class: 'card' }, h('h2', {}, 'Đội tự động'),
      h('table', { class: 't' }, h('tr', {}, h('th', {}, 'Đội'), h('th', {}, 'Lịch'), h('th', {}, 'Lần chạy gần nhất')),
        (o.teams || []).map(t => h('tr', {}, h('td', {}, `${t.icon || ''} ${t.name}`, h('div', { class: 'sub' }, t.desc || '')), h('td', {}, t.schedule),
          h('td', {}, st(t.lastRun ? 'ok' : 'next', t.lastRun ? when(t.lastRun) : 'chưa chạy'), t.lastResult ? h('div', { class: 'sub' }, t.lastResult) : null)))),
      h('h2', { style: 'margin-top:16px' }, 'Báo cáo gần nhất'),
      h('div', { class: 'list' }, (o.reports || []).slice(0, 8).map(r => h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'main-t' }, r.text),
        h('div', { class: 'sub' }, `${r.who} · ${r.at ? when(Date.parse(r.at)) : ''}${r.commit ? ' · commit ' + r.commit : ''}`))))));
    const cn = h('div', { class: 'card' }, h('h2', {}, 'Kết nối'),
      h('table', { class: 't' }, h('tr', {}, h('th', {}, 'Dịch vụ'), h('th', {}, 'Trạng thái'), h('th', {}, '')),
        conns.map(c => h('tr', {}, h('td', {}, c.name, c.desc ? h('div', { class: 'sub' }, c.desc) : null), h('td', {}, st(c.status, c.label)),
          h('td', {}, c.href ? h('a', { class: 'btn small', href: c.href, target: '_blank', rel: 'noopener' }, c.action || 'Mở') : h('span', { class: 'sub' }, c.note || ''))))),
      o.updated ? h('p', { class: 'hint' }, 'Cập nhật bởi các đội lúc ' + when(Date.parse(o.updated))) : null);
    $('view').replaceChildren(k, h('div', { style: 'height:14px' }), plan, h('div', { class: 'grid2', style: 'margin-top:14px' }, teams, cn));
  }

  // ---- Góp ý của khách (/gop-y) ----
  async function renderFeedback() {
    const d = await api('feedback');
    action('Làm mới', () => go('feedback'), 'btn ghost');
    const items = d.items || [];
    const head = h('div', { class: 'card' }, h('h2', {}, 'Góp ý từ trang cafe448.com/gop-y'),
      h('p', { class: 'hint' }, d.mailReady ? `Mỗi góp ý mới được gửi mail tới ${d.to}.` : `Chưa bật gửi mail tới ${d.to || 'toidencafe@gmail.com'}: máy chủ chưa có GMAIL_USER và GMAIL_APP_PASSWORD. Góp ý vẫn được lưu ở đây.`));
    const rows = items.length ? items.map(it => h('div', { class: 'card', style: 'margin-top:12px' + (it.read ? '' : ';border-left:4px solid #c93a25') },
      h('div', { style: 'display:flex;gap:10px;align-items:baseline;flex-wrap:wrap' },
        h('b', {}, it.name), h('a', { href: 'tel:' + it.phone }, it.phone.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3')),
        h('span', { class: 'sub' }, when(it.at)), h('span', { class: 'pill ' + (it.mailed ? 'published' : 'review') }, it.mailed ? 'Đã gửi mail' : 'Chưa gửi mail'),
        it.read ? null : h('button', { class: 'btn small', onclick: async () => { await api('feedback/read', { id: it.id }); go('feedback'); } }, 'Đánh dấu đã đọc')),
      !it.mailed && it.mailError ? h('div', { class: 'sub', style: 'color:#a92f1d' }, 'Lỗi gửi mail: ' + it.mailError) : null,
      h('p', { style: 'white-space:pre-wrap;margin:10px 0' }, it.message),
      (it.images || []).length ? h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, it.images.map(n => h('a', { href: `/api/cms/feedback/file/${it.id}/${n}`, target: '_blank', rel: 'noopener' },
        h('img', { src: `/api/cms/feedback/file/${it.id}/${n}`, alt: 'Ảnh khách gửi', style: 'width:160px;height:120px;object-fit:cover;border-radius:10px' })))) : null))
      : [h('div', { class: 'empty', style: 'margin-top:12px' }, 'Chưa có góp ý nào.')];
    $('view').replaceChildren(head, ...rows);
  }

  // ---- Khởi động ----
  window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (t !== tab && TABS[t] && !$('app').classList.contains('hidden')) go(t); });
  fetch('/api/cms/me', { credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null)).then(r => (r ? start(r.user, r.gameOn) : showLogin())).catch(showLogin);
})();
