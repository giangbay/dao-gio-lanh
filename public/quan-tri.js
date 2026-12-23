// Trang quản trị Cafe 448 (/quan-tri): tổng quan, lịch trình & kết nối, bài viết (bảng, kanban kéo thả, bài của đội
// nội dung chờ duyệt, trình soạn bài toàn màn hình có ảnh/video), góp ý của khách, sản phẩm, người dùng (khi bật game), số liệu.
// Dữ liệu lấy từ API /api/cms/* (cms.js). Dùng chung quan-tri-core.js (QT).
'use strict';
(() => {
  const { $, h, icon, api, qs, toast, confirmBox, countUp, num, compact, vnd, dmy, dm, ago, localDay, LABEL, PLAT, platTag, badge, chart, destroyCharts, sparkline, fade, barFade, alpha, riseAnim, ui, uploadFile, topicName } = QT;
  let gameOn = false; // máy chủ chạy với GAME=1 thì mới có người chơi, doanh thu trong game

  const STATUS_COLOR = { idea: '#8b5cf6', draft: '#9ca3af', review: '#f59e0b', scheduled: '#3b82f6', published: '#2f9e77' };
  const brand = () => QT.css('--brand') || '#e0a43a';
  const debounce = (fn, ms) => { let t = 0; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  const opts = (map, cur, counts) => Object.entries(map).map(([v, t]) => h('option', { value: v, selected: v === cur }, counts ? `${t} (${counts[v] || 0})` : t));
  const field = (label, input, extra) => h('div', { class: 'mb-3' }, h('label', { class: 'form-label', for: input.id }, label), input, extra || null);
  const initials = s => (String(s || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2) || '?').toUpperCase();
  const hue = s => { let x = 0; for (const c of String(s)) x = (x * 31 + c.codePointAt(0)) % 360; return x; };
  // Tô sáng chữ khớp từ khoá tìm kiếm (không dùng innerHTML)
  function mark(text, q) {
    text = String(text || '');
    const words = (q || '').trim().split(/\s+/).filter(w => w.length > 1);
    if (!words.length) return text;
    const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
    const ft = fold(text), out = []; let i = 0;
    const hits = [];
    for (const w of words.map(fold)) { let k = ft.indexOf(w); while (k >= 0) { hits.push([k, k + w.length]); k = ft.indexOf(w, k + w.length); } }
    hits.sort((a, b) => a[0] - b[0]);
    for (const [a, b] of hits) { if (a < i) continue; out.push(text.slice(i, a), h('mark', {}, text.slice(a, b))); i = b; }
    out.push(text.slice(i));
    return out;
  }

  // ---- Điều hướng ----
  const TABS = {
    overview: { title: 'Tổng quan', crumb: 'Cafe 448 · tuần này', render: renderOverview },
    ops: { title: 'Lịch trình & kết nối', crumb: 'Kế hoạch, đội tự động, tài khoản đã nối', render: renderOps },
    posts: { title: 'Bài viết', crumb: 'Nội dung · blog và mạng xã hội', render: renderPosts, add: () => editPost(null) },
    feedback: { title: 'Góp ý của khách', crumb: 'Từ trang cafe448.com/gop-y', render: renderFeedback },
    products: { title: 'Sản phẩm', crumb: 'Cửa hàng · hàng Nga và đồ của quán', render: renderProducts, add: () => editProduct(null) },
    users: { title: 'Người dùng', crumb: 'Người chơi và hồ sơ trong game', render: renderUsers },
    metrics: { title: 'Số liệu', crumb: 'Mạng xã hội · nhập mỗi tuần', render: renderMetrics, add: () => $('mWeek') && $('mWeek').focus() },
  };
  let tab = 'overview', seq = 0;
  const view = $('view');
  function go(t, keepScroll) {
    if (!TABS[t]) t = 'overview';
    tab = t; seq++;
    clearSel();
    if (location.hash.slice(1) !== t) history.replaceState(null, '', '#' + t);
    document.querySelectorAll('#nav .nav-link[data-tab]').forEach(a => { a.classList.toggle('active', a.dataset.tab === t); a.setAttribute('aria-current', a.dataset.tab === t ? 'page' : 'false'); });
    $('title').textContent = TABS[t].title; $('crumb').textContent = TABS[t].crumb;
    document.title = TABS[t].title + ' · Quản trị Cafe 448';
    $('actions').replaceChildren();
    if (TABS[t].add) $('actions').append(h('button', { class: 'btn btn-brand', type: 'button', onclick: TABS[t].add, title: 'Phím tắt: N' }, icon('plus-lg', 'me-1'), h('span', { class: 'd-none d-sm-inline' }, t === 'metrics' ? 'Nhập số liệu' : 'Thêm mới')));
    destroyCharts();
    if (!keepScroll) window.scrollTo({ top: 0 });
    view.replaceChildren(skeleton());
    const my = seq;
    TABS[t].render(view, () => my === seq).catch(e => { if (my === seq) view.replaceChildren(h('div', { class: 'empty' }, icon('wifi-off'), e.message)); });
    const off = bootstrap.Offcanvas.getInstance($('side')); if (off) off.hide();
  }
  addEventListener('hashchange', () => { const t = location.hash.slice(1); if (t !== tab) go(t); });
  function skeleton() {
    return h('div', { class: 'row g-3' },
      [0, 1, 2, 3].map(() => h('div', { class: 'col-6 col-xl-3' }, h('div', { class: 'skel', style: { height: '130px' } }))),
      h('div', { class: 'col-lg-7' }, h('div', { class: 'skel', style: { height: '340px' } })),
      h('div', { class: 'col-lg-5' }, h('div', { class: 'skel', style: { height: '340px' } })));
  }
  const card = (title, sub, body, extra) => h('div', { class: 'card h-100' }, h('div', { class: 'card-body' },
    h('div', { class: 'd-flex align-items-start gap-2 mb-3' }, h('div', { class: 'me-auto' }, h('h2', { class: 'card-title' }, title), sub ? h('div', { class: 'card-sub' }, sub) : null), extra || null), body));
  const emptyBox = (ic, text, btn) => h('div', { class: 'empty' }, icon(ic), h('div', {}, text), btn || null);

  // ---- Chọn nhiều + thanh thao tác hàng loạt ----
  const sel = new Set(); let bulkCfg = null;
  function clearSel() { sel.clear(); syncSel(); }
  function syncSel() {
    $('bulkN').textContent = sel.size;
    $('bulkbar').classList.toggle('show', sel.size > 0 && !!bulkCfg);
    document.querySelectorAll('[data-sel]').forEach(cb => { cb.checked = sel.has(cb.dataset.sel); const tr = cb.closest('tr, .pcard'); if (tr) tr.classList.toggle('sel', cb.checked); });
    const all = $('selAll'); if (all) { const boxes = [...document.querySelectorAll('[data-sel]')]; const n = boxes.filter(b => b.checked).length; all.checked = n && n === boxes.length; all.indeterminate = n > 0 && n < boxes.length; }
  }
  function setBulk(kind, fields, reload) {
    bulkCfg = { kind, reload };
    const acts = [];
    for (const [f, map] of Object.entries(fields)) {
      const s = h('select', { class: 'form-select form-select-sm', 'aria-label': 'Đổi ' + f }, h('option', { value: '' }, f === 'status' ? 'Đổi trạng thái…' : 'Đổi ' + f + '…'), opts(map));
      s.addEventListener('change', async () => {
        if (!s.value) return;
        try { const r = await api(kind + '/bulk', { ids: [...sel], action: 'set', field: f, value: s.value }); toast(`Đã cập nhật ${r.changed} mục`); clearSel(); reload(); }
        catch (e) { toast(e.message, 'err'); }
        s.value = '';
      });
      acts.push(s);
    }
    acts.push(h('button', { class: 'btn btn-sm btn-danger', type: 'button', onclick: async () => {
      if (!await confirmBox(`Xoá ${sel.size} mục?`, 'Các mục đã chọn sẽ bị xoá khỏi database và không khôi phục được.', 'Xoá')) return;
      try { const r = await api(kind + '/bulk', { ids: [...sel], action: 'delete' }); toast(`Đã xoá ${r.changed} mục`); clearSel(); reload(); } catch (e) { toast(e.message, 'err'); }
    } }, icon('trash3', 'me-1'), 'Xoá'));
    $('bulkActions').replaceChildren(...acts);
  }
  $('bulkClear').addEventListener('click', clearSel);
  const selBox = id => h('input', { class: 'form-check-input', type: 'checkbox', 'data-sel': id, 'aria-label': 'Chọn', onclick: e => e.stopPropagation(), onchange: e => { if (e.target.checked) sel.add(id); else sel.delete(id); syncSel(); } });

  // ---- Phân trang + sắp xếp + bộ lọc dạng chip ----
  function pager(r, onPage) {
    const pages = Math.max(1, Math.ceil(r.total / r.per)), from = r.total ? (r.page - 1) * r.per + 1 : 0, to = Math.min(r.total, r.page * r.per);
    const btn = (p, label, dis, on) => h('li', { class: `page-item${dis ? ' disabled' : ''}${on ? ' active' : ''}` }, h('button', { class: 'page-link', type: 'button', disabled: dis, onclick: () => onPage(p), 'aria-label': typeof label === 'string' ? label : 'Trang ' + p }, label));
    const nums = [...new Set([1, r.page - 1, r.page, r.page + 1, pages])].filter(p => p >= 1 && p <= pages).sort((a, b) => a - b);
    const items = []; let last = 0;
    for (const p of nums) { if (p - last > 1) items.push(h('li', { class: 'page-item disabled' }, h('span', { class: 'page-link' }, '…'))); items.push(btn(p, String(p), false, p === r.page)); last = p; }
    return h('div', { class: 'd-flex flex-wrap align-items-center gap-2 px-3 py-3 border-top' },
      h('span', { class: 'small text-body-secondary me-auto' }, `${num(from)}–${num(to)} trong ${num(r.total)}`),
      h('ul', { class: 'pagination pagination-sm mb-0' }, btn(r.page - 1, icon('chevron-left'), r.page <= 1), items, btn(r.page + 1, icon('chevron-right'), r.page >= pages)));
  }
  function sortTh(label, key, st, reload, cls = '') {
    const on = st.sort === key;
    return h('th', { class: `sortable ${on ? 'on' : ''} ${cls}`, scope: 'col', 'aria-sort': on ? (st.dir === 'asc' ? 'ascending' : 'descending') : 'none', tabindex: '0',
      onclick: () => { if (on) st.dir = st.dir === 'asc' ? 'desc' : 'asc'; else { st.sort = key; st.dir = key === 'title' || key === 'name' ? 'asc' : 'desc'; } st.page = 1; reload(); },
      onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.target.click(); } } },
    label, icon(on ? (st.dir === 'asc' ? 'sort-up' : 'sort-down') : 'arrow-down-up'));
  }
  function chips(map, counts, cur, onPick, allLabel = 'Tất cả') {
    const total = Object.values(counts || {}).reduce((a, b) => a + b, 0);
    return h('div', { class: 'chips', role: 'group' },
      h('button', { type: 'button', class: `chip${!cur ? ' on' : ''}`, 'aria-pressed': String(!cur), onclick: () => onPick('') }, allLabel, h('span', { class: 'n' }, num(total))),
      Object.entries(map).map(([k, t]) => h('button', { type: 'button', class: `chip${cur === k ? ' on' : ''}`, 'aria-pressed': String(cur === k), onclick: () => onPick(cur === k ? '' : k) }, t, h('span', { class: 'n' }, num((counts || {})[k] || 0)))));
  }
  function searchBox(st, reload, ph) {
    const inp = h('input', { id: 'q', class: 'form-control ps-5', type: 'search', placeholder: ph, value: st.q, 'aria-label': ph, autocomplete: 'off' });
    inp.addEventListener('input', debounce(() => { st.q = inp.value.trim(); st.page = 1; reload(true); }, 260));
    return h('div', { class: 'position-relative flex-grow-1', style: { minWidth: '200px', maxWidth: '420px' } }, h('span', { class: 'position-absolute top-50 translate-middle-y ms-3 text-body-secondary' }, icon('search')), inp,
      h('kbd', { class: 'position-absolute top-50 end-0 translate-middle-y me-2 d-none d-md-inline small bg-body-secondary text-body-secondary border-0' }, '/'));
  }

  // ================= TỔNG QUAN =================
  async function renderOverview(v, alive) {
    const d = await api('overview');
    if (!alive()) return;
    setCounts(d);
    const s = d.series, last = s[s.length - 1], prev = s[s.length - 2];
    const deltaEl = (a, b) => { if (!b) return h('span', { class: 'delta text-body-secondary' }, 'chưa có tuần trước'); const p = b ? Math.round((a - b) / b * 100) : 0; return h('span', { class: `delta ${p >= 0 ? 'up' : 'down'}` }, icon(p >= 0 ? 'arrow-up-right' : 'arrow-down-right'), ` ${Math.abs(p)}% so với tuần trước`); };
    const sales = d.sales || { today: { revenue: 0, orders: 0 }, week: [] };
    const blog = d.blog || { pending: [], working: [], upcoming: [] };
    const kpi = (cls, ic, label, value, fmt, sub, spark, color) => {
      const val = h('div', { class: 'value' }, '0'), cv = spark ? h('canvas', { 'aria-hidden': 'true' }) : null;
      const el = h('div', { class: 'col-6 col-xl-3' }, h('div', { class: `card kpi lift h-100 ${cls}` }, h('div', { class: 'card-body' }, h('div', { class: 'label' }, h('span', { class: 'ico' }, icon(ic)), label), val, h('div', { class: 'mt-1' }, sub)), cv ? h('div', { class: 'spark' }, cv) : null));
      requestAnimationFrame(() => { countUp(val, value, fmt, ui.chartAnimation ? Math.max(500, ui.animationMs) : 0); if (cv && spark.length > 1 && spark.some(Boolean)) sparkline(cv, spark, color); });
      return el;
    };
    const viewsNow = d.goals.views.done;
    const kpis = h('div', { class: 'row g-3 stagger' },
      kpi('hero', 'eye', 'Lượt xem tuần này', viewsNow, compact, last && last.week === d.week.from ? deltaEl(last.views, prev && prev.views) : h('span', { class: 'delta', style: { color: '#d6c3ad' } }, 'Chưa nhập số liệu tuần này'), s.map(x => x.views), brand()),
      kpi('', 'send-check', 'Bài đã đăng', d.posts.byStatus.published, num, h('span', { class: 'delta text-body-secondary' }, `${d.posts.byStatus.review} chờ duyệt · ${d.posts.byStatus.scheduled} đã hẹn`), s.map(x => x.posts), '#2f9e77'),
      gameOn ? kpi('', 'people', 'Nhân vật trong game', d.users.characters, num, h('span', { class: 'delta text-body-secondary' }, h('span', { class: 'status-pill open py-0 px-2 me-1' }, h('span', { class: 'pulse' }), `${d.users.online} online`), `${d.users.accounts} tài khoản`), null)
        : kpi('', 'patch-check', 'Bài chờ bạn duyệt', blog.pending.length, num, h('span', { class: 'delta text-body-secondary' }, blog.pending.length ? `hạn gần nhất ${dmy(blog.pending[0].deadline)}` : 'không có bài chờ'), null),
      gameOn ? kpi('', 'cup-hot', 'Doanh thu game hôm nay', sales.today.revenue, vnd, h('span', { class: 'delta text-body-secondary' }, `${sales.today.orders} đơn · 7 ngày ${vnd(sales.week.reduce((a, x) => a + x.revenue, 0))}`), sales.week.map(x => x.revenue), '#c8553d')
        : kpi('', 'chat-heart', 'Góp ý chưa đọc', d.feedbackUnread || 0, num, h('span', { class: 'delta text-body-secondary' }, 'từ trang /gop-y'), null));
    const link = (i, fn) => { const c = kpis.children[i].firstChild; c.classList.add('cursor-pointer'); c.onclick = fn; };
    if (gameOn) link(2, () => go('users'));
    else { link(2, () => { ps.mode = 'team'; go('posts'); }); link(3, () => go('feedback')); }

    // Vòng mục tiêu tuần
    const ring = (label, g, fmt = num) => {
      const R = 46, C = 2 * Math.PI * R, tgt = Math.max(1, g.target || 0), pDone = Math.min(1, g.done / tgt), pPlan = Math.min(1, (g.done + (g.planned || 0)) / tgt);
      const svgNS = 'http://www.w3.org/2000/svg', mk = (cls, off) => { const c = document.createElementNS(svgNS, 'circle'); c.setAttribute('cx', 56); c.setAttribute('cy', 56); c.setAttribute('r', R); c.setAttribute('fill', 'none'); c.setAttribute('stroke-width', 10); c.setAttribute('class', cls); c.style.strokeDasharray = C; c.style.strokeDashoffset = off; return c; };
      const svg = document.createElementNS(svgNS, 'svg'); svg.setAttribute('viewBox', '0 0 112 112'); svg.setAttribute('width', 112); svg.setAttribute('height', 112);
      const plan = mk('bar plan', C), done = mk('bar', C); svg.append(mk('track', 0), plan, done);
      requestAnimationFrame(() => requestAnimationFrame(() => { plan.style.strokeDashoffset = C * (1 - pPlan); done.style.strokeDashoffset = C * (1 - pDone); }));
      const pct = Math.round(g.done / tgt * 100);
      return h('div', { class: 'd-flex align-items-center gap-3' }, h('div', { class: 'ring', role: 'img', 'aria-label': `${label}: ${g.done}/${g.target}` }, svg, h('div', { class: 'mid' }, h('div', {}, h('b', {}, `${pct}%`), h('br'), h('small', {}, `${fmt(g.done)}/${fmt(g.target)}`)))),
        h('div', {}, h('div', { class: 'fw-bold' }, label), h('div', { class: 'small text-body-secondary' }, g.planned !== undefined ? `${g.done} đã đăng · ${g.planned} đang chuẩn bị` : 'theo số liệu đã nhập'), g.done >= g.target && g.target > 0 ? h('span', { class: 'badge text-bg-success mt-1' }, icon('trophy', 'me-1'), 'Đạt mục tiêu') : null));
    };
    const goals = card('Mục tiêu tuần', `${dmy(d.week.from)} – ${dmy(d.week.to)}`, h('div', { class: 'd-grid gap-3' }, ring('Bài viết và ảnh', d.goals.articles), ring('Video', d.goals.videos), ring('Lượt xem', d.goals.views, compact)),
      h('a', { class: 'btn btn-sm btn-soft', href: '/quan-tri/object', title: 'Đổi mục tiêu' }, icon('sliders')));

    // Biểu đồ lượt xem
    const cvMain = h('canvas', { 'aria-label': 'Biểu đồ lượt xem và lượt nhấp theo tuần', role: 'img' });
    const mainCard = card('Lượt xem và lượt nhấp', '12 tuần gần nhất, cộng mọi nền tảng', s.length ? h('div', { class: 'chart-box' }, cvMain) : emptyBox('graph-up', 'Chưa có số liệu tuần nào.', h('a', { class: 'btn btn-brand btn-sm mt-2', href: '#metrics' }, 'Nhập số liệu tuần đầu tiên')));

    const cvStatus = h('canvas', { role: 'img', 'aria-label': 'Bài viết theo trạng thái' }), cvSales = h('canvas', { role: 'img', 'aria-label': 'Doanh thu 7 ngày trong game' }), cvPlat = h('canvas', { role: 'img', 'aria-label': 'Bài viết theo nền tảng' });

    // Lịch đăng (heatmap 12 tuần)
    const heatMap = new Map(d.heat.days), cells = [], today = d.today;
    for (let i = 0; i < 84; i++) {
      const day = new Date(Date.parse(d.heat.from + 'T00:00:00Z') + i * 86400000).toISOString().slice(0, 10), n = heatMap.get(day) || 0;
      cells.push(h('i', { style: { '--i': i }, 'data-l': String(Math.min(3, n)), class: day === today ? 'today' : '', title: `${dmy(day)}: ${n} bài`, 'data-bs-toggle': 'tooltip' }));
    }
    const heat = card('Lịch đăng bài', '12 tuần · mỗi ô là một ngày, đậm hơn là nhiều bài hơn', h('div', {},
      h('div', { class: 'heat-wrap' }, h('div', { class: 'heat-days' }, ['T2', '', 'T4', '', 'T6', '', 'CN'].map(t => h('span', {}, t))), h('div', { class: 'heat' }, cells)),
      h('div', { class: 'legend-dots mt-2 justify-content-end' }, 'Ít', [0, 1, 2, 3].map(l => h('i', { 'data-l': l, style: { background: ['var(--soft)', 'color-mix(in srgb, var(--brand) 35%, var(--soft))', 'color-mix(in srgb, var(--brand) 65%, var(--soft))', 'var(--brand)'][l] } })), 'Nhiều')));

    // Sắp đăng: bài của bạn (mọi kênh) + bài blog của đội đã duyệt và lên lịch
    const ups = [...d.upcoming.map(p => ({ date: p.publishAt, title: p.title, tags: [platTag(p.platform), badge(p.status)], open: () => editPost(p.id) })),
      ...blog.upcoming.filter(p => p.source === 'repo').map(p => ({ date: p.date, title: p.title, tags: [platTag('web'), h('span', { class: 'small text-body-secondary' }, 'đội nội dung'), badge('scheduled')], open: () => openReview(p.slug) }))]
      .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
    const upcoming = card('Sắp đăng', 'Bài có ngày đăng từ hôm nay', ups.length ? h('div', { class: 'list-group list-group-flush stagger' }, ups.map((p, i) => h('button', { type: 'button', class: 'list-group-item list-group-item-action d-flex gap-3 align-items-center px-0 bg-transparent', style: { '--i': i }, onclick: p.open },
      h('div', { class: 'text-center rounded-3 px-2 py-1', style: { background: 'var(--soft)', minWidth: '52px' } }, h('div', { class: 'fw-bold fs-5 lh-1' }, p.date.slice(8, 10)), h('small', { class: 'text-body-secondary' }, 'Th ' + Number(p.date.slice(5, 7)))),
      h('div', { class: 'flex-grow-1', style: { minWidth: 0 } }, h('div', { class: 'fw-semibold text-truncate' }, p.title), h('div', { class: 'd-flex gap-2 align-items-center mt-1 flex-wrap' }, p.tags))))) : emptyBox('calendar-check', 'Chưa có bài nào được hẹn ngày.'));

    // Bài blog của đội nội dung: chờ bạn duyệt và đang sửa theo góp ý
    const late = p => p.deadline && p.deadline < d.today;
    const rvItem = (p, i, sub, end) => h('button', { type: 'button', class: 'list-group-item list-group-item-action d-flex gap-3 align-items-center px-0 bg-transparent', style: { '--i': i }, onclick: () => openReview(p.slug) },
      h('div', { class: 'flex-grow-1', style: { minWidth: 0 } }, h('div', { class: 'fw-semibold lh-sm clamp2' }, p.title), h('div', { class: 'small text-body-secondary mt-1' }, sub)), end);
    const reviewCard = card('Duyệt bài của đội', 'Duyệt trước ngày đăng ít nhất 1 tuần', blog.pending.length || blog.working.length ? h('div', {},
      blog.pending.length ? h('div', { class: 'list-group list-group-flush stagger' }, blog.pending.map((p, i) => rvItem(p, i, `bản ${p.rev} · đăng ${dm(p.date)}`,
        h('span', { class: `badge-st ${late(p) ? 'st-soldout' : 'st-review'} text-nowrap`, title: 'Hạn duyệt' }, icon('hourglass-split', 'me-1'), dmy(p.deadline))))) : null,
      blog.working.length ? h('div', { class: 'fw-bold small text-body-secondary mt-3 mb-1' }, 'Đội đang sửa') : null,
      blog.working.length ? h('div', { class: 'list-group list-group-flush' }, blog.working.map((p, i) => rvItem(p, i, p.state === 'approved' ? 'Đã duyệt, đội sửa theo góp ý rồi lên lịch' : 'Bạn đã yêu cầu sửa',
        h('span', { class: 'small text-body-secondary text-nowrap' }, dmy(p.date))))) : null)
      : emptyBox('patch-check', 'Không có bài nào chờ duyệt.'), h('button', { class: 'btn btn-sm btn-soft', type: 'button', title: 'Mọi bài của đội', onclick: () => { ps.mode = 'team'; go('posts'); } }, icon('arrow-right')));

    const actIcon = { create: 'plus-lg', update: 'pencil', delete: 'trash3', bulk: 'stack', objects: 'sliders', login: 'person-check', upload: 'cloud-arrow-up', approve: 'patch-check', changes: 'arrow-repeat', comment: 'chat-left-text' };
    const activity = card('Hoạt động gần đây', 'Ai sửa gì trong trang quản trị', d.activity.length ? h('ul', { class: 'timeline stagger' }, d.activity.map((a, i) => h('li', { style: { '--i': i } }, h('span', { class: `dot ${a.action}` }, icon(actIcon[a.action] || 'dot')), h('div', {}, a.summary || a.action), h('time', {}, `${a.who} · ${ago(a.at)}`)))) : emptyBox('clock-history', 'Chưa có hoạt động.'));

    const topicTotal = Math.max(1, d.topics.reduce((a, t) => a + t.n, 0));
    const topics = card('Chủ đề', 'Tỷ lệ bài theo chủ đề', d.topics.length ? h('div', { class: 'd-grid gap-2' }, d.topics.sort((a, b) => b.n - a.n).map(t => {
      const bar = h('div', { class: 'progress-bar', style: { width: '0%', background: brand(), transition: 'width 1s cubic-bezier(.2,.8,.2,1)' } });
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = (t.n / topicTotal * 100) + '%'; }));
      return h('div', {}, h('div', { class: 'd-flex justify-content-between small mb-1' }, h('span', {}, topicName(t.topic)), h('b', {}, `${t.n} bài`)), h('div', { class: 'progress', style: { height: '8px', background: 'var(--soft)' }, role: 'progressbar', 'aria-valuenow': t.n, 'aria-valuemin': 0, 'aria-valuemax': topicTotal }, bar));
    })) : emptyBox('tags', 'Chưa có bài viết.'));
    const low = d.lowStock.length ? h('div', { class: 'mt-4' }, h('div', { class: 'fw-bold mb-2' }, icon('exclamation-triangle', 'text-warning me-1'), 'Sắp hết hàng'),
      h('div', { class: 'd-flex flex-wrap gap-2' }, d.lowStock.map(p => h('button', { type: 'button', class: 'chip', onclick: () => editProduct(p.id) }, p.name, h('span', { class: 'badge text-bg-warning' }, `còn ${p.stock}`))))) : null;
    topics.querySelector('.card-body').append(low || '');

    v.replaceChildren(h('div', { class: 'd-grid gap-3' }, kpis,
      h('div', { class: 'row g-3' }, h('div', { class: 'col-lg-4' }, goals), h('div', { class: 'col-lg-8' }, mainCard)),
      h('div', { class: 'row g-3' },
        h('div', { class: 'col-md-6 col-xl-4' }, card('Phễu bài viết', 'Theo trạng thái', h('div', { class: 'chart-box sm' }, cvStatus))),
        h('div', { class: 'col-md-6 col-xl-4' }, gameOn ? card('Doanh thu Cafe 448 trong game', '7 ngày gần nhất', sales.week.some(x => x.revenue) ? h('div', { class: 'chart-box sm' }, cvSales) : emptyBox('cup-hot', 'Chưa có đơn nào trong 7 ngày. Khách gọi món trong game là số liệu hiện ở đây.')) : reviewCard),
        h('div', { class: 'col-xl-4' }, card('Nền tảng', 'Số bài trên từng kênh', h('div', { class: 'chart-box sm' }, cvPlat)))),
      h('div', { class: 'row g-3' }, h('div', { class: 'col-xl-8' }, heat), h('div', { class: 'col-xl-4' }, upcoming)),
      gameOn ? h('div', { class: 'row g-3' }, h('div', { class: 'col-lg-6 col-xl-4' }, activity), h('div', { class: 'col-lg-6 col-xl-4' }, topics), h('div', { class: 'col-xl-4' }, reviewCard))
        : h('div', { class: 'row g-3' }, h('div', { class: 'col-lg-6' }, activity), h('div', { class: 'col-lg-6' }, topics))));
    v.querySelectorAll('[data-bs-toggle=tooltip]').forEach(el => new bootstrap.Tooltip(el, { container: 'body' }));

    // Vẽ biểu đồ sau khi khung đã có kích thước
    requestAnimationFrame(() => {
      if (!alive()) return;
      if (s.length) chart(cvMain, {
        type: 'line',
        data: { labels: s.map(x => dm(x.week)), datasets: [
          { label: 'Lượt xem', data: s.map(x => x.views), borderColor: brand(), backgroundColor: fade(brand()), fill: true, yAxisID: 'y' },
          { label: 'Lượt nhấp', data: s.map(x => x.clicks), borderColor: '#13c2c2', backgroundColor: fade('#13c2c2'), fill: true, yAxisID: 'y1', borderDash: [6, 4] },
        ] },
        options: { animations: riseAnim(), plugins: { legend: { position: 'top', align: 'end' }, tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${num(c.parsed.y)}` } } },
          scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { callback: compact }, grid: { drawTicks: false } }, y1: { beginAtZero: true, position: 'right', grid: { display: false }, ticks: { callback: compact } } } },
      });
      const st = Object.entries(d.posts.byStatus).filter(([, n]) => n);
      if (st.length) chart(cvStatus, {
        type: 'doughnut',
        data: { labels: st.map(([k]) => LABEL.status[k]), datasets: [{ data: st.map(([, n]) => n), backgroundColor: st.map(([k]) => STATUS_COLOR[k]), borderWidth: 0, hoverOffset: 10, spacing: 3, borderRadius: 6 }] },
        options: { cutout: '72%', animation: { animateRotate: true, animateScale: true }, plugins: { legend: { position: 'right' }, centerText: { value: num(d.posts.total), label: 'bài viết' } }, interaction: { mode: 'nearest' } },
      }); else cvStatus.parentNode.replaceWith(emptyBox('pie-chart', 'Chưa có bài viết.'));
      if (gameOn && sales.week.some(x => x.revenue)) chart(cvSales, {
        type: 'bar',
        data: { labels: sales.week.map(x => x.day), datasets: [{ label: 'Doanh thu', data: sales.week.map(x => x.revenue), backgroundColor: barFade('#c8553d'), maxBarThickness: 34 }] },
        options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${vnd(c.parsed.y)} · ${sales.week[c.dataIndex].orders} đơn` } } },
          animations: { y: { from: ctx => (ctx.chart.scales.y ? ctx.chart.scales.y.getPixelForValue(0) : 0) } },
          animation: { delay: c => (c.type === 'data' && c.mode === 'default' ? c.dataIndex * 70 : 0) },
          scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { callback: compact } } } },
      });
      const pl = d.platforms.sort((a, b) => b.n - a.n);
      if (pl.length) chart(cvPlat, {
        type: 'bar',
        data: { labels: pl.map(p => LABEL.platform[p.platform] || p.platform), datasets: [{ label: 'Bài', data: pl.map(p => p.n), backgroundColor: pl.map(p => (PLAT[p.platform] || {}).color || '#888'), maxBarThickness: 22 }] },
        options: { indexAxis: 'y', plugins: { legend: { display: false } }, animation: { delay: c => (c.type === 'data' && c.mode === 'default' ? c.dataIndex * 90 : 0) },
          scales: { x: { beginAtZero: true, ticks: { precision: 0 } }, y: { grid: { display: false } } } },
      }); else cvPlat.parentNode.replaceWith(emptyBox('broadcast', 'Chưa có bài viết.'));
    });
  }
  function setCounts(d) {
    $('cPosts').textContent = d.posts.total || '';
    $('cPending').textContent = d.blog && d.blog.pending.length ? d.blog.pending.length : '';
    $('cFeedback').textContent = d.feedbackUnread || '';
    $('cProducts').textContent = Object.values(d.products || {}).reduce((a, x) => a + x.n, 0) || '';
    $('cUsers').textContent = gameOn ? d.users.characters || '' : '';
  }

  // ================= BÀI VIẾT =================
  const ps = { q: '', status: '', platform: '', media: '', topic: '', sort: 'updated', dir: 'desc', page: 1, mode: 'table', rstate: '' };
  // Trạng thái bài của đội nội dung (xem reviewState trong cms.js): [lớp màu, nhãn]
  const RSTATE = { pending: ['st-review', 'Chờ duyệt'], changes: ['st-soldout', 'Chờ đội sửa'], approved: ['st-idea', 'Đã duyệt · đội đang sửa'], scheduled: ['st-scheduled', 'Đã lên lịch'], published: ['st-published', 'Đã đăng'], auto: ['st-published', 'Tự đăng (chưa duyệt)'] };
  const rbadge = st => h('span', { class: 'badge-st ' + (RSTATE[st] || RSTATE.pending)[0] }, (RSTATE[st] || [0, st])[1]);
  async function renderPosts(v, alive) {
    const reload = () => go('posts', true);
    setBulk('posts', { status: LABEL.status, platform: LABEL.platform, media: LABEL.media }, () => load(false));
    const head = h('div', { class: 'd-flex flex-wrap gap-2 align-items-center mb-3' });
    const filters = h('div', { class: 'd-flex flex-wrap gap-2 align-items-center mb-3' });
    const body = h('div', {});
    v.replaceChildren(head, filters, body);
    const modeBtn = (m, ic, label) => h('button', { type: 'button', class: `btn btn-soft${ps.mode === m ? ' active' : ''}`, 'aria-pressed': String(ps.mode === m), title: label, onclick: () => { ps.mode = m; reload(); } }, icon(ic), h('span', { class: 'd-none d-md-inline ms-1' }, label));
    const teamBtn = modeBtn('team', 'people', 'Bài của đội'), pend = h('span', { class: 'badge rounded-pill text-bg-warning ms-1 d-none' });
    teamBtn.append(pend);
    head.append(searchBox(ps, () => load(true), ps.mode === 'team' ? 'Tìm bài của đội…' : 'Tìm tiêu đề, từ khoá, nội dung… (không cần dấu)'), h('div', { class: 'btn-group ms-auto', role: 'group', 'aria-label': 'Kiểu xem' }, modeBtn('table', 'table', 'Bảng'), modeBtn('kanban', 'kanban', 'Kanban'), teamBtn));
    let team = null;
    const loadTeam = async () => { team = await api('review'); const n = team.filter(t => t.state === 'pending').length; pend.textContent = n; pend.classList.toggle('d-none', !n); return team; };
    if (ps.mode !== 'team') loadTeam().catch(() => {});
    async function load(focusKeep) {
      if (ps.mode === 'team') {
        bulkCfg = null; syncSel();
        const rows = await loadTeam();
        if (!alive()) return;
        const counts = {}; for (const t of rows) counts[t.state] = (counts[t.state] || 0) + 1;
        filters.replaceChildren(chips(Object.fromEntries(Object.entries(RSTATE).map(([k, v]) => [k, v[1]])), counts, ps.rstate, k => { ps.rstate = k; load(); }),
          h('span', { class: 'small text-body-secondary ms-md-auto' }, icon('info-circle', 'me-1'), 'Bài đội viết trong repo. Duyệt trước ngày đăng ít nhất 1 tuần.'));
        body.replaceChildren(teamTable(rows));
        return;
      }
      const kan = ps.mode === 'kanban';
      const q = { q: ps.q, status: kan ? '' : ps.status, platform: ps.platform, media: ps.media, topic: ps.topic, sort: kan ? 'publishAt' : ps.sort, dir: kan ? 'asc' : ps.dir, page: kan ? 1 : ps.page, per: kan ? 200 : '' };
      const r = await api('posts?' + qs(q));
      if (!alive()) return;
      const f = r.facets;
      const sel2 = (key, map) => { const s = h('select', { class: 'form-select form-select-sm w-auto', 'aria-label': key }, h('option', { value: '' }, { platform: 'Mọi nền tảng', media: 'Mọi loại bài', topic: 'Mọi chủ đề' }[key]), opts(map, ps[key], f[key])); s.addEventListener('change', () => { ps[key] = s.value; ps.page = 1; load(); }); return s; };
      filters.replaceChildren(kan ? h('span', { class: 'small text-body-secondary' }, icon('hand-index', 'me-1'), 'Kéo thẻ sang cột khác để đổi trạng thái') : chips(LABEL.status, f.status, ps.status, k => { ps.status = k; ps.page = 1; load(); }),
        h('div', { class: 'd-flex gap-2 ms-md-auto flex-wrap' }, sel2('platform', LABEL.platform), sel2('media', LABEL.media), sel2('topic', { ...LABEL.topic, ...Object.fromEntries(Object.keys(f.topic || {}).filter(k => !LABEL.topic[k]).map(k => [k, topicName(k)])) })));
      if (kan) body.replaceChildren(kanban(r.rows, () => load()));
      else body.replaceChildren(postTable(r, () => load()));
      syncSel();
      if (focusKeep && $('q')) { /* ô tìm không bị dựng lại nên vẫn giữ con trỏ */ }
    }
    await load();
  }
  // Bảng bài của đội nội dung: lọc theo trạng thái duyệt, tìm theo tiêu đề (không dấu)
  function teamTable(rows) {
    const fold = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
    const k = fold(ps.q), list = rows.filter(t => (!ps.rstate || t.state === ps.rstate) && (!k || fold(t.title + ' ' + t.description).includes(k)))
      .sort((a, b) => (a.state === 'pending' ? 0 : 1) - (b.state === 'pending' ? 0 : 1) || (a.state === 'pending' ? a.deadline.localeCompare(b.deadline) : b.date.localeCompare(a.date)));
    if (!list.length) return h('div', { class: 'card' }, emptyBox('people', rows.length ? 'Không có bài nào khớp bộ lọc.' : 'Đội nội dung chưa có bài nào.'));
    const today = localDay();
    const table = h('table', { class: 'table table-hover align-middle' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Tiêu đề'), h('th', {}, 'Trạng thái'), h('th', { class: 'd-none d-sm-table-cell' }, 'Ngày đăng'), h('th', { class: 'd-none d-md-table-cell' }, 'Hạn duyệt'), h('th', { class: 'd-none d-lg-table-cell text-end' }, 'Góp ý'))),
      h('tbody', { class: 'stagger' }, list.map((t, i) => h('tr', { style: { '--i': i }, class: 'cursor-pointer', onclick: () => openReview(t.slug) },
        h('td', { style: { maxWidth: '0', width: '50%' } }, h('a', { class: 'row-title', href: '#posts', onclick: e => { e.preventDefault(); e.stopPropagation(); openReview(t.slug); } }, mark(t.title, ps.q)),
          h('div', { class: 'row-sub' }, `${t.tag || 'Blog'} · bản ${t.rev} · ${t.minutes || 1} phút đọc`)),
        h('td', { class: 'text-nowrap' }, rbadge(t.state)),
        h('td', { class: 'd-none d-sm-table-cell small text-nowrap' }, dmy(t.publishOn || t.date)),
        h('td', { class: 'd-none d-md-table-cell small text-nowrap' }, t.deadline && t.state === 'pending' ? h('span', { class: t.deadline < today ? 'text-danger fw-semibold' : '' }, dmy(t.deadline)) : h('span', { class: 'text-body-secondary' }, '—')),
        h('td', { class: 'd-none d-lg-table-cell text-end small' }, t.comments.length ? h('span', {}, icon('chat-left-text', 'me-1'), t.comments.length) : h('span', { class: 'text-body-secondary' }, '—'))))));
    return h('div', { class: 'card overflow-hidden' }, h('div', { class: 'table-wrap' }, table));
  }
  function postTable(r, reload) {
    if (!r.rows.length) return h('div', { class: 'card' }, emptyBox('journal-x', ps.q ? `Không có bài nào khớp "${ps.q}".` : 'Chưa có bài viết nào.', h('button', { class: 'btn btn-brand btn-sm mt-2', type: 'button', onclick: () => editPost(null) }, icon('plus-lg', 'me-1'), 'Viết bài đầu tiên')));
    const all = h('input', { id: 'selAll', class: 'form-check-input', type: 'checkbox', 'aria-label': 'Chọn tất cả', onchange: e => { r.rows.forEach(p => (e.target.checked ? sel.add(p.id) : sel.delete(p.id))); syncSel(); } });
    const statusDrop = p => h('div', { class: 'dropdown' },
      h('button', { class: `badge-st st-${p.status} dropdown-toggle`, type: 'button', 'data-bs-toggle': 'dropdown', 'data-bs-popper-config': '{"strategy":"fixed"}', 'aria-expanded': 'false', onclick: e => e.stopPropagation() }, LABEL.status[p.status]),
      h('ul', { class: 'dropdown-menu shadow' }, Object.entries(LABEL.status).map(([k, t]) => h('li', {}, h('button', { class: `dropdown-item d-flex align-items-center gap-2${k === p.status ? ' active' : ''}`, type: 'button', onclick: async e => {
        e.stopPropagation();
        try { await api('posts/bulk', { ids: [p.id], action: 'set', field: 'status', value: k }); toast(`"${p.title}" → ${t}`); reload(); } catch (er) { toast(er.message, 'err'); }
      } }, h('span', { style: { width: '8px', height: '8px', borderRadius: '50%', background: STATUS_COLOR[k] } }), t)))));
    const st = ps, rl = () => go('posts', true);
    const table = h('table', { class: 'table table-hover align-middle' },
      h('thead', {}, h('tr', {}, h('th', { style: { width: '36px' } }, all), sortTh('Tiêu đề', 'title', st, rl), h('th', { class: 'd-none d-md-table-cell' }, 'Nền tảng'), h('th', { class: 'd-none d-lg-table-cell' }, 'Loại'),
        sortTh('Trạng thái', 'status', st, rl), sortTh('Ngày đăng', 'publishAt', st, rl, 'd-none d-sm-table-cell'), sortTh('Cập nhật', 'updated', st, rl, 'd-none d-xl-table-cell'))),
      h('tbody', { class: 'stagger' }, r.rows.map((p, i) => h('tr', { style: { '--i': i }, 'data-id': p.id, onclick: () => editPost(p.id), class: 'cursor-pointer' },
        h('td', {}, selBox(p.id)),
        h('td', { style: { maxWidth: '0', width: '50%' } }, h('a', { class: 'row-title', href: '#posts', onclick: e => { e.preventDefault(); e.stopPropagation(); editPost(p.id); } }, mark(p.title, ps.q)),
          h('div', { class: 'row-sub' }, mark(p.excerpt || '/' + p.slug, ps.q))),
        h('td', { class: 'd-none d-md-table-cell text-nowrap' }, platTag(p.platform)),
        h('td', { class: 'd-none d-lg-table-cell small text-nowrap' }, icon(p.media === 'video' ? 'camera-reels' : p.media === 'image' ? 'image' : 'file-text', 'me-1 text-body-secondary'), LABEL.media[p.media]),
        h('td', { class: 'text-nowrap' }, statusDrop(p)),
        h('td', { class: 'd-none d-sm-table-cell small text-nowrap' }, p.publishAt ? dmy(p.publishAt) : h('span', { class: 'text-body-secondary' }, '—')),
        h('td', { class: 'd-none d-xl-table-cell small text-body-secondary text-nowrap' }, ago(p.updated))))));
    return h('div', { class: 'card overflow-hidden' }, h('div', { class: 'table-wrap' }, table), pager(r, p => { ps.page = p; go('posts', true); }));
  }
  function kanban(rows, reload) {
    let dragId = null;
    const cols = Object.entries(LABEL.status).map(([k, t]) => {
      const list = rows.filter(p => p.status === k);
      const count = h('span', { class: 'badge rounded-pill', style: { background: STATUS_COLOR[k] } }, list.length);
      const col = h('section', { class: 'kcol', 'data-status': k, 'aria-label': t },
        h('header', {}, h('span', { class: 'd-flex align-items-center gap-2' }, h('span', { style: { width: '10px', height: '10px', borderRadius: '50%', background: STATUS_COLOR[k] } }), t), count),
        list.map((p, i) => kcard(p, i)));
      col.addEventListener('dragover', e => { e.preventDefault(); col.classList.add('over'); });
      col.addEventListener('dragleave', e => { if (!col.contains(e.relatedTarget)) col.classList.remove('over'); });
      col.addEventListener('drop', async e => {
        e.preventDefault(); col.classList.remove('over');
        const id = dragId || e.dataTransfer.getData('text/plain'), card = document.querySelector(`.kcard[data-id="${CSS.escape(id)}"]`);
        if (!card || card.parentNode === col) return;
        const from = card.parentNode; col.append(card); recount();
        try { await api('posts/bulk', { ids: [id], action: 'set', field: 'status', value: k }); toast(`Đã chuyển sang "${t}"`); }
        catch (er) { from.append(card); recount(); toast(er.message, 'err'); }
      });
      col._count = count;
      return col;
    });
    function kcard(p, i) {
      const c = h('article', { class: 'kcard', draggable: 'true', 'data-id': p.id, style: { '--i': i }, tabindex: '0', 'aria-label': p.title, onclick: () => editPost(p.id), onkeydown: e => { if (e.key === 'Enter') editPost(p.id); } },
        h('b', {}, p.title), h('div', { class: 'd-flex flex-wrap gap-2 align-items-center small' }, platTag(p.platform), p.publishAt ? h('span', { class: 'text-body-secondary' }, icon('calendar3', 'me-1'), dmy(p.publishAt)) : null,
          p.media === 'video' ? h('span', { class: 'badge text-bg-dark' }, icon('camera-reels', 'me-1'), 'Video') : null));
      c.addEventListener('dragstart', e => { dragId = p.id; e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move'; requestAnimationFrame(() => c.classList.add('dragging')); });
      c.addEventListener('dragend', () => { c.classList.remove('dragging'); dragId = null; });
      return c;
    }
    function recount() { for (const col of cols) col._count.textContent = col.querySelectorAll('.kcard').length; }
    return h('div', { class: 'kanban' }, cols);
  }

  // ---- Ngăn kéo sửa (dùng chung) ----
  const ed = { off: null, dirty: false, saving: false, onSave: null, onDelete: null, force: false };
  function openEditor(crumb, title, fields, onSave, onDelete) {
    $('edCrumb').textContent = crumb; $('edTitle').textContent = title;
    $('edBody').replaceChildren(...fields);
    ed.onSave = onSave; ed.onDelete = onDelete; ed.dirty = false; ed.force = false;
    $('edDelete').classList.toggle('d-none', !onDelete);
    if (!ed.off) ed.off = new bootstrap.Offcanvas($('editor'));
    ed.off.show();
    setTimeout(() => { const f = $('edBody').querySelector('input:not([type=hidden]), textarea, select'); if (f && matchMedia('(min-width: 768px)').matches) f.focus(); }, 300);
  }
  $('edBody').addEventListener('input', () => { ed.dirty = true; });
  $('editor').addEventListener('hide.bs.offcanvas', async e => {
    if (!ed.dirty || ed.force) return;
    e.preventDefault();
    if (await confirmBox('Bỏ thay đổi?', 'Bạn đã sửa nhưng chưa lưu. Đóng lại sẽ mất các thay đổi này.', 'Bỏ thay đổi')) { ed.force = true; ed.off.hide(); }
  });
  $('edForm').addEventListener('submit', async e => {
    e.preventDefault(); if (ed.saving || !ed.onSave) return;
    const btn = $('edSave'); ed.saving = true; btn.disabled = true; btn.replaceChildren(h('span', { class: 'spinner-border spinner-border-sm me-2' }), 'Đang lưu');
    try { await ed.onSave(); ed.force = true; ed.off.hide(); }
    catch (er) { toast(er.message, 'err'); }
    finally { ed.saving = false; btn.disabled = false; btn.replaceChildren(icon('check2', 'me-1'), 'Lưu'); }
  });
  $('edForm').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('edForm').requestSubmit(); } });
  $('edDelete').addEventListener('click', async () => {
    if (!ed.onDelete) return;
    if (!await confirmBox('Xoá mục này?', 'Mục sẽ bị xoá khỏi database và không khôi phục được.', 'Xoá')) return;
    try { await ed.onDelete(); ed.force = true; ed.off.hide(); } catch (er) { toast(er.message, 'err'); }
  });
  const inp = (id, value, a = {}) => h('input', { id, class: 'form-control', value: value ?? '', ...a });
  const sel1 = (id, map, cur) => h('select', { id, class: 'form-select' }, opts(map, cur));
  function counter(input, max, warn) {
    const c = h('div', { class: 'counter text-end mt-1' });
    const up = () => { const n = input.value.length; c.textContent = `${n}/${max}`; c.className = 'counter text-end mt-1' + (n > max ? ' over' : n > warn ? ' warn' : ''); };
    input.addEventListener('input', up); up(); return c;
  }
  const flashRow = id => setTimeout(() => { const tr = document.querySelector(`tr[data-id="${CSS.escape(id)}"]`); if (tr) tr.classList.add('flash'); }, 350);

  async function editPost(id) {
    const p = id ? await api('posts/get?id=' + encodeURIComponent(id)).catch(e => { toast(e.message, 'err'); return null; }) : { status: 'draft', platform: 'web', media: 'article', topic: 'drink', lang: 'vi', publishAt: localDay() };
    if (!p) return;
    if (window.PostEditor) return compose(p); // trình soạn bài toàn màn hình (ảnh, video, YouTube)
    // Dự phòng khi không tải được trình soạn thảo: ngăn kéo với ô Markdown
    const title = inp('fTitle', p.title, { maxlength: 200, required: true, placeholder: 'Ví dụ: Cà phê muối ở 448 Tây Sơn có gì đặc biệt?' });
    const slug = inp('fSlug', p.slug, { maxlength: 120, placeholder: 'tu-dong-theo-tieu-de' });
    let slugTouched = !!p.slug;
    const slugify = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
    slug.addEventListener('input', () => { slugTouched = true; });
    const body = h('textarea', { id: 'fBody', class: 'form-control', rows: 10, maxlength: 60000, placeholder: 'Nội dung (Markdown). Kịch bản video, caption hay bài blog đều được.' }); body.value = p.body || '';
    const words = h('div', { class: 'counter mt-1' });
    const seoT = inp('fSeoT', p.seoTitle, { maxlength: 70 }), seoD = h('textarea', { id: 'fSeoD', class: 'form-control', rows: 2, maxlength: 170 }); seoD.value = p.seoDesc || '';
    const kw = inp('fKw', p.keywords, { maxlength: 300, placeholder: 'cafe 448, cà phê muối, tây sơn' });
    const media = inp('fMedia', p.mediaUrl, { type: 'url', maxlength: 500, placeholder: 'https://… link video hoặc ảnh' });
    const date = inp('fDate', p.publishAt, { type: 'date' });
    const plat = sel1('fPlat', LABEL.platform, p.platform), fmt = sel1('fFmt', LABEL.media, p.media), lang = sel1('fLang', LABEL.lang, p.lang), topic = sel1('fTopic', LABEL.topic, p.topic), status = sel1('fStatus', LABEL.status, p.status);
    const serpT = h('div', { class: 't' }), serpU = h('div', { class: 'u' }), serpD = h('div', { class: 'd' });
    const refresh = () => {
      if (!slugTouched) slug.value = slugify(title.value);
      const wc = (body.value.trim().match(/\S+/g) || []).length; words.textContent = `${num(wc)} chữ · khoảng ${Math.max(1, Math.round(wc / 220))} phút đọc`;
      serpT.textContent = seoT.value || title.value || 'Tiêu đề hiện trên Google'; serpU.textContent = `cafe448 › blog › ${slug.value || '…'}`;
      serpD.textContent = seoD.value || (body.value.replace(/[#*_>`-]/g, '').trim().slice(0, 160)) || 'Mô tả ngắn hiện dưới tiêu đề trên Google.';
    };
    [title, slug, body, seoT, seoD].forEach(x => x.addEventListener('input', refresh)); refresh();
    const row = (...cols) => h('div', { class: 'row g-2' }, cols.map(c => h('div', { class: 'col-sm' }, c)));
    openEditor(id ? 'Sửa bài viết' : 'Bài viết mới', id ? p.title : 'Bài viết mới', [
      field('Tiêu đề', title, counter(title, 200, 90)),
      field('Đường dẫn', h('div', { class: 'input-group' }, h('span', { class: 'input-group-text' }, '/blog/'), slug)),
      row(field('Nền tảng', plat), field('Loại bài', fmt), field('Ngôn ngữ', lang)),
      row(field('Chủ đề', topic), field('Trạng thái', status), field('Ngày đăng', date)),
      field('Nội dung', body, words),
      field('Link video hoặc ảnh', media),
      h('div', { class: 'card mt-2' }, h('div', { class: 'card-body' },
        h('div', { class: 'd-flex align-items-center gap-2 mb-3' }, icon('google', 'text-body-secondary'), h('b', {}, 'SEO và xem trước trên Google')),
        h('div', { class: 'serp mb-3' }, serpU, serpT, serpD),
        field('Tiêu đề SEO', seoT, counter(seoT, 70, 60)), field('Mô tả SEO', seoD, counter(seoD, 170, 155)), field('Từ khoá', kw))),
    ], async () => {
      const out = await api('posts/save', { id: id || undefined, title: title.value, slug: slug.value, body: body.value, seoTitle: seoT.value, seoDesc: seoD.value, keywords: kw.value, mediaUrl: media.value, publishAt: date.value, platform: plat.value, media: fmt.value, format: p.format === 'html' ? 'html' : 'md', lang: lang.value, topic: topic.value, status: status.value });
      toast(id ? 'Đã lưu bài viết' : 'Đã tạo bài viết mới'); afterSave(out.id);
    }, id ? async () => { await api('posts/delete', { id }); toast('Đã xoá bài viết'); afterSave(); } : null);
  }
  function afterSave(id) { go(tab, true); if (id) flashRow(id); }

  // ================= SẢN PHẨM =================
  const pr = { q: '', status: '', category: '', low: false, sort: 'updated', dir: 'desc', page: 1 };
  async function renderProducts(v, alive) {
    setBulk('products', { status: LABEL.pstatus }, () => load());
    const head = h('div', { class: 'd-flex flex-wrap gap-2 align-items-center mb-3' }), filters = h('div', { class: 'd-flex flex-wrap gap-2 align-items-center mb-3' }), body = h('div', {});
    const sortSel = h('select', { class: 'form-select w-auto', 'aria-label': 'Sắp xếp' }, [['updated:desc', 'Mới cập nhật'], ['name:asc', 'Tên A–Z'], ['price:asc', 'Giá thấp → cao'], ['price:desc', 'Giá cao → thấp'], ['stock:asc', 'Tồn kho ít nhất']].map(([k, t]) => h('option', { value: k, selected: k === `${pr.sort}:${pr.dir}` }, t)));
    sortSel.addEventListener('change', () => { [pr.sort, pr.dir] = sortSel.value.split(':'); pr.page = 1; load(); });
    head.append(searchBox(pr, () => load(), 'Tìm sản phẩm, danh mục…'), h('div', { class: 'ms-auto' }, sortSel));
    v.replaceChildren(head, filters, body);
    async function load() {
      const r = await api('products?' + qs({ q: pr.q, status: pr.status, category: pr.category, low: pr.low ? 1 : '', sort: pr.sort, dir: pr.dir, page: pr.page }));
      if (!alive()) return;
      const cats = Object.fromEntries(Object.keys(r.facets.category || {}).map(c => [c, c]));
      const catSel = h('select', { class: 'form-select form-select-sm w-auto', 'aria-label': 'Danh mục' }, h('option', { value: '' }, 'Mọi danh mục'), opts(cats, pr.category, r.facets.category));
      catSel.addEventListener('change', () => { pr.category = catSel.value; pr.page = 1; load(); });
      filters.replaceChildren(chips(LABEL.pstatus, r.facets.status, pr.status, k => { pr.status = k; pr.page = 1; load(); }),
        h('button', { type: 'button', class: `chip${pr.low ? ' on' : ''}`, 'aria-pressed': String(pr.low), onclick: () => { pr.low = !pr.low; pr.page = 1; load(); } }, icon('exclamation-triangle'), 'Sắp hết (≤ 3)'),
        h('div', { class: 'ms-md-auto' }, catSel));
      if (!r.rows.length) { body.replaceChildren(h('div', { class: 'card' }, emptyBox('bag-x', pr.q || pr.status || pr.low ? 'Không có sản phẩm nào khớp bộ lọc.' : 'Chưa có sản phẩm. Danh sách hàng Nga sẽ thêm ở đây.', h('button', { class: 'btn btn-brand btn-sm mt-2', type: 'button', onclick: () => editProduct(null) }, icon('plus-lg', 'me-1'), 'Thêm sản phẩm')))); return; }
      const maxStock = Math.max(10, ...r.rows.map(x => x.stock));
      body.replaceChildren(h('div', { class: 'row g-3 stagger' }, r.rows.map((p, i) => {
        const bar = h('i', { style: { width: '0%' } });
        requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = Math.min(100, p.stock / maxStock * 100) + '%'; }));
        return h('div', { class: 'col-sm-6 col-lg-4 col-xxl-3', style: { '--i': i } }, h('div', { class: 'card pcard lift h-100', 'data-id': p.id, role: 'button', tabindex: '0', onclick: () => editProduct(p.id), onkeydown: e => { if (e.key === 'Enter') editProduct(p.id); } },
          h('div', { class: 'card-body d-flex flex-column gap-2' },
            h('div', { class: 'thumb position-relative' }, h('span', { class: 'fw-bold' }, initials(p.name)), h('div', { class: 'position-absolute top-0 start-0 m-2' }, selBox(p.id)), h('div', { class: 'position-absolute top-0 end-0 m-2' }, badge(p.status, LABEL.pstatus))),
            h('div', { class: 'small text-body-secondary' }, p.category),
            h('div', { class: 'fw-bold lh-sm' }, mark(p.name, pr.q)),
            h('div', { class: 'd-flex align-items-end justify-content-between mt-auto' }, h('div', { class: 'fs-5 fw-bold' }, vnd(p.price)), gameOn && p.gamePrice ? h('span', { class: 'badge rounded-pill text-bg-warning' }, icon('coin', 'me-1'), `${p.gamePrice} vàng`) : null),
            h('div', {}, h('div', { class: 'd-flex justify-content-between small mb-1' }, h('span', { class: 'text-body-secondary' }, 'Tồn kho'), h('b', { class: p.stock <= 3 ? 'text-danger' : '' }, num(p.stock))), h('div', { class: 'stockbar' }, bar)))));
      })), h('div', { class: 'card mt-3' }, pager(r, pg => { pr.page = pg; load(); })));
      syncSel();
    }
    await load();
  }
  async function editProduct(id) {
    const p = id ? await api('products/get?id=' + encodeURIComponent(id)).catch(e => { toast(e.message, 'err'); return null; }) : { status: 'active', category: 'Hàng Nga', price: 0, stock: 0, gamePrice: 0 };
    if (!p) return;
    const name = inp('pName', p.name, { maxlength: 120, required: true, placeholder: 'Ví dụ: Kẹo Alenka' });
    const cat = inp('pCat', p.category, { maxlength: 60, list: 'pCats' });
    const price = inp('pPrice', p.price, { type: 'number', min: 0, step: 1000, inputmode: 'numeric' }), priceTxt = h('div', { class: 'counter mt-1' });
    const upPrice = () => { priceTxt.textContent = vnd(price.value); }; price.addEventListener('input', upPrice); upPrice();
    const stock = inp('pStock', p.stock, { type: 'number', min: 0, step: 1, inputmode: 'numeric' });
    const step = d => h('button', { class: 'btn btn-soft', type: 'button', 'aria-label': d > 0 ? 'Thêm 1' : 'Bớt 1', onclick: () => { stock.value = Math.max(0, (Number(stock.value) || 0) + d); ed.dirty = true; } }, icon(d > 0 ? 'plus' : 'dash'));
    const game = inp('pGame', p.gamePrice, { type: 'number', min: 0, step: 1, inputmode: 'numeric' });
    const img = inp('pImg', p.imageUrl, { type: 'url', maxlength: 500, placeholder: 'https://…' });
    const desc = h('textarea', { id: 'pDesc', class: 'form-control', rows: 4, maxlength: 4000 }); desc.value = p.description || '';
    const seg = h('div', { class: 'btn-group w-100', role: 'group', 'aria-label': 'Trạng thái' }, Object.entries(LABEL.pstatus).map(([k, t]) => [
      h('input', { type: 'radio', class: 'btn-check', name: 'pStatus', id: 'pSt' + k, value: k, checked: p.status === k, autocomplete: 'off' }), h('label', { class: 'btn btn-outline-secondary', for: 'pSt' + k }, t)]));
    const cats = await api('products?per=1').then(r => Object.keys(r.facets.category || {})).catch(() => []);
    openEditor(id ? 'Sửa sản phẩm' : 'Sản phẩm mới', id ? p.name : 'Sản phẩm mới', [
      field('Tên sản phẩm', name), field('Danh mục', cat), h('datalist', { id: 'pCats' }, cats.map(c => h('option', { value: c }))),
      h('div', { class: 'row g-2' }, h('div', { class: 'col-sm-6' }, field('Giá bán (₫)', price, priceTxt)), h('div', { class: 'col-sm-6' }, field('Tồn kho', h('div', { class: 'input-group' }, step(-1), stock, step(1))))),
      h('div', { class: 'mb-3' }, h('div', { class: 'form-label' }, 'Trạng thái'), seg),
      gameOn ? field('Bán trong game (giá vàng, 0 = không bán)', game) : null, field('Link ảnh', img), field('Mô tả', desc),
    ], async () => {
      const out = await api('products/save', { id: id || undefined, name: name.value, category: cat.value, price: price.value, stock: stock.value, gamePrice: game.value, imageUrl: img.value, description: desc.value, status: (document.querySelector('input[name=pStatus]:checked') || {}).value });
      toast(id ? 'Đã lưu sản phẩm' : 'Đã thêm sản phẩm'); afterSave(out.id);
    }, id ? async () => { await api('products/delete', { id }); toast('Đã xoá sản phẩm'); afterSave(); } : null);
  }

  // ================= NGƯỜI DÙNG =================
  const us = { q: '', role: '', state: '', sort: 'lastSeen', dir: 'desc', page: 1 };
  async function renderUsers(v, alive) {
    bulkCfg = null;
    const head = h('div', { class: 'd-flex flex-wrap gap-2 align-items-center mb-3' }), filters = h('div', { class: 'd-flex flex-wrap gap-2 align-items-center mb-3' }), body = h('div', {});
    head.append(searchBox(us, () => load(), 'Tìm tên nhân vật hoặc tài khoản…'));
    v.replaceChildren(head, filters, body);
    async function load() {
      const r = await api('users?' + qs({ q: us.q, role: us.role, state: us.state, sort: us.sort, dir: us.dir, page: us.page }));
      if (!alive()) return;
      filters.replaceChildren(chips(LABEL.role, r.facets.role, us.role, k => { us.role = k; us.page = 1; load(); }),
        h('div', { class: 'chips ms-md-auto' }, [['online', 'Đang online', 'circle-fill'], ['account', 'Có tài khoản', 'person-badge'], ['banned', 'Đã khoá', 'slash-circle']].map(([k, t, ic]) =>
          h('button', { type: 'button', class: `chip${us.state === k ? ' on' : ''}`, 'aria-pressed': String(us.state === k), onclick: () => { us.state = us.state === k ? '' : k; us.page = 1; load(); } }, icon(ic, k === 'online' ? 'text-success' : ''), t, h('span', { class: 'n' }, num(r.facets.state[k]))))));
      if (!r.rows.length) { body.replaceChildren(h('div', { class: 'card' }, emptyBox('person-x', 'Không có người chơi nào khớp.'))); return; }
      const rl = () => load();
      body.replaceChildren(h('div', { class: 'card overflow-hidden' }, h('div', { class: 'table-wrap' }, h('table', { class: 'table table-hover align-middle' },
        h('thead', {}, h('tr', {}, sortTh('Nhân vật', 'name', us, rl), h('th', {}, 'Vai trò'), sortTh('Vàng', 'gold', us, rl, 'd-none d-sm-table-cell text-end'), sortTh('Tim', 'likes', us, rl, 'd-none d-md-table-cell text-end'), sortTh('Ly đã uống', 'drinks', us, rl, 'd-none d-lg-table-cell text-end'), sortTh('Lần cuối', 'lastSeen', us, rl, 'd-none d-md-table-cell'))),
        h('tbody', { class: 'stagger' }, r.rows.map((u, i) => h('tr', { style: { '--i': i }, onclick: () => editUser(u), 'data-id': u.token },
          h('td', {}, h('div', { class: 'd-flex gap-2 align-items-center' }, h('span', { class: 'avatar', style: { background: `hsl(${hue(u.name)} 55% 45%)` } }, initials(u.name), u.online ? h('span', { class: 'on', title: 'Đang online' }) : null),
            h('div', { style: { minWidth: 0 } }, h('div', { class: 'fw-semibold' }, mark(u.name, us.q), u.banned ? h('span', { class: 'badge text-bg-danger ms-2' }, 'Đã khoá') : null, u.admin ? h('span', { class: 'badge text-bg-dark ms-2' }, 'Admin') : null),
              h('div', { class: 'row-sub' }, u.title ? `"${u.title}" · ` : '', u.account ? '@' + u.account : 'khách')))),
          h('td', {}, h('span', { class: 'badge rounded-pill', style: { background: 'var(--soft)', color: 'inherit' } }, LABEL.role[u.role])),
          h('td', { class: 'd-none d-sm-table-cell text-end tabular' }, num(u.gold)),
          h('td', { class: 'd-none d-md-table-cell text-end' }, u.likes ? h('span', {}, icon('heart-fill', 'text-danger me-1'), u.likes) : '—'),
          h('td', { class: 'd-none d-lg-table-cell text-end' }, num(u.drinks)),
          h('td', { class: 'd-none d-md-table-cell small text-body-secondary text-nowrap' }, u.online ? h('span', { class: 'text-success fw-semibold' }, 'Đang chơi') : ago(u.lastSeen))))))),
      pager(r, pg => { us.page = pg; load(); })));
    }
    await load();
  }
  function editUser(u) {
    const role = sel1('uRole', LABEL.role, u.role), title = inp('uTitle', u.title, { maxlength: 40, placeholder: 'Ví dụ: Khách quen, DJ đêm thứ Bảy' });
    const gold = inp('uGold', u.gold, { type: 'number', min: 0, max: 10000000, step: 1 }), bio = h('textarea', { id: 'uBio', class: 'form-control', rows: 4, maxlength: 4000 }); bio.value = u.bio || '';
    const ban = h('input', { class: 'form-check-input', type: 'checkbox', role: 'switch', id: 'uBan', checked: u.banned });
    const warn = h('div', { class: 'alert alert-danger small py-2 mt-2 mb-0' + (u.banned ? '' : ' d-none') }, icon('exclamation-octagon', 'me-1'), 'Người chơi bị đá khỏi game ngay và không vào lại được bằng nhân vật này.');
    ban.addEventListener('change', () => warn.classList.toggle('d-none', !ban.checked));
    openEditor('Hồ sơ người chơi', u.name, [
      h('div', { class: 'd-flex gap-3 align-items-center mb-4' }, h('span', { class: 'avatar', style: { width: '56px', height: '56px', fontSize: '20px', background: `hsl(${hue(u.name)} 55% 45%)` } }, initials(u.name)),
        h('div', {}, h('div', { class: 'fw-bold fs-5' }, u.name), h('div', { class: 'small text-body-secondary' }, u.account ? `Tài khoản @${u.account}` : 'Khách (chưa có tài khoản)', ' · ', u.online ? 'đang online' : 'lần cuối ' + ago(u.lastSeen)),
          h('div', { class: 'small text-body-secondary' }, icon('heart-fill', 'text-danger me-1'), `${u.likes} tim · ${u.drinks} ly ở Cafe 448`))),
      h('div', { class: 'row g-2' }, h('div', { class: 'col-sm-6' }, field('Vai trò', role)), h('div', { class: 'col-sm-6' }, field('Vàng', gold))),
      field('Danh hiệu (hiện khi gõ /hoso)', title, counter(title, 40, 32)), field('Giới thiệu', bio),
      h('div', { class: 'form-check form-switch fs-6' }, ban, h('label', { class: 'form-check-label', for: 'uBan' }, 'Khoá nhân vật này')), warn,
    ], async () => {
      await api('users/save', { token: u.token, role: role.value, title: title.value, gold: gold.value, bio: bio.value, banned: ban.checked });
      toast('Đã cập nhật hồ sơ. Người chơi nhận thông báo trong game.'); go('users', true);
    }, null);
  }

  // ================= SỐ LIỆU =================
  const ms = { platform: '', page: 1 };
  async function renderMetrics(v, alive) {
    setBulk('metrics', {}, () => go('metrics', true));
    const mon = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return localDay(d); })();
    const F = { week: inp('mWeek', mon, { type: 'date', required: true }), platform: sel1('mPlat', LABEL.platform, 'tiktok') };
    const nums = [['posts', 'Số bài'], ['views', 'Lượt xem'], ['followers', 'Người theo dõi'], ['newFollowers', 'Theo dõi mới'], ['clicks', 'Lượt nhấp về web'], ['orders', 'Đơn hàng']];
    for (const [k] of nums) F[k] = inp('m_' + k, '', { type: 'number', min: k === 'newFollowers' ? undefined : 0, inputmode: 'numeric', placeholder: '0' });
    F.note = inp('mNote', '', { maxlength: 500, placeholder: 'Ghi chú: bài nào nổi, chạy quảng cáo…' });
    const form = h('form', { class: 'card', id: 'mForm', onsubmit: async e => {
      e.preventDefault();
      const body = Object.fromEntries(Object.entries(F).map(([k, el]) => [k, el.value]));
      try { await api('metrics/save', body); toast(`Đã lưu số liệu ${LABEL.platform[body.platform]} tuần ${dmy(body.week)}`); go('metrics', true); } catch (er) { toast(er.message, 'err'); }
    } }, h('div', { class: 'card-body' },
      h('div', { class: 'd-flex align-items-center gap-2 mb-3' }, h('h2', { class: 'card-title me-auto' }, 'Nhập số liệu tuần'), h('span', { class: 'small text-body-secondary' }, 'Cùng tuần và nền tảng sẽ ghi đè')),
      h('div', { class: 'row g-2' }, h('div', { class: 'col-6 col-md-3' }, field('Tuần bắt đầu (Thứ Hai)', F.week)), h('div', { class: 'col-6 col-md-3' }, field('Nền tảng', F.platform)),
        nums.map(([k, t]) => h('div', { class: 'col-6 col-md-2' }, field(t, F[k]))), h('div', { class: 'col-md-8' }, field('Ghi chú', F.note)),
        h('div', { class: 'col-md-4 d-flex align-items-end mb-3' }, h('button', { class: 'btn btn-brand w-100', type: 'submit' }, icon('save', 'me-1'), 'Lưu số liệu')))));
    const all = await api('metrics?' + qs({ per: 200, sort: 'week', dir: 'desc' }));
    if (!alive()) return;
    const cvStack = h('canvas', { role: 'img', 'aria-label': 'Lượt xem theo nền tảng' }), cvFol = h('canvas', { role: 'img', 'aria-label': 'Người theo dõi theo nền tảng' });
    const listBox = h('div', {});
    v.replaceChildren(h('div', { class: 'd-grid gap-3' }, form,
      all.rows.length ? h('div', { class: 'row g-3' }, h('div', { class: 'col-xl-7' }, card('Lượt xem theo nền tảng', 'Cột chồng, 12 tuần gần nhất', h('div', { class: 'chart-box' }, cvStack))),
        h('div', { class: 'col-xl-5' }, card('Người theo dõi', 'Tổng người theo dõi cuối mỗi tuần', h('div', { class: 'chart-box' }, cvFol)))) : null,
      listBox));
    // Biểu đồ
    const weeks = [...new Set(all.rows.map(r => r.week))].sort().slice(-12), plats = Object.keys(LABEL.platform).filter(p => all.rows.some(r => r.platform === p));
    const val = (w, p, k) => { const r = all.rows.find(x => x.week === w && x.platform === p); return r ? r[k] : 0; };
    requestAnimationFrame(() => {
      if (!alive() || !all.rows.length) return;
      chart(cvStack, { type: 'bar', data: { labels: weeks.map(dm), datasets: plats.map(p => ({ label: LABEL.platform[p], data: weeks.map(w => val(w, p, 'views')), backgroundColor: PLAT[p].color, stack: 'v', maxBarThickness: 40, borderRadius: 6 })) },
        options: { scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, ticks: { callback: compact } } }, plugins: { legend: { position: 'top', align: 'end' } },
          animations: { y: { from: ctx => (ctx.chart.scales.y ? ctx.chart.scales.y.getPixelForValue(0) : 0) } }, animation: { delay: c => (c.type === 'data' && c.mode === 'default' ? c.dataIndex * 60 + c.datasetIndex * 120 : 0) } } });
      chart(cvFol, { type: 'line', data: { labels: weeks.map(dm), datasets: plats.map(p => ({ label: LABEL.platform[p], data: weeks.map(w => val(w, p, 'followers')), borderColor: PLAT[p].color, backgroundColor: alpha(PLAT[p].color, 0.12), pointRadius: 3, pointBackgroundColor: PLAT[p].color })) },
        options: { animations: riseAnim(), plugins: { legend: { position: 'top', align: 'end' } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { callback: compact } } } } });
    });
    async function loadList() {
      const r = await api('metrics?' + qs({ platform: ms.platform, page: ms.page, sort: 'week', dir: 'desc' }));
      if (!alive()) return;
      const rows = r.rows;
      listBox.replaceChildren(h('div', { class: 'card overflow-hidden' }, h('div', { class: 'card-body pb-0' }, h('div', { class: 'd-flex flex-wrap gap-2 align-items-center mb-3' }, h('h2', { class: 'card-title me-auto' }, 'Các tuần đã nhập'), chips(LABEL.platform, r.facets.platform, ms.platform, k => { ms.platform = k; ms.page = 1; loadList(); }))),
        rows.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'table table-hover align-middle' },
          h('thead', {}, h('tr', {}, h('th', { style: { width: '36px' } }, ''), h('th', {}, 'Tuần'), h('th', {}, 'Nền tảng'), ...nums.map(([, t]) => h('th', { class: 'text-end d-none d-md-table-cell' }, t)), h('th', { class: 'd-none d-xl-table-cell' }, 'Ghi chú'))),
          h('tbody', { class: 'stagger' }, rows.map((m, i) => h('tr', { style: { '--i': i }, 'data-id': m.id, title: 'Bấm để sửa', onclick: () => {
            F.week.value = m.week; F.platform.value = m.platform; for (const [k] of nums) F[k].value = m[k]; F.note.value = m.note || '';
            window.scrollTo({ top: 0, behavior: QT.reduced() ? 'auto' : 'smooth' }); F.views.focus(); toast('Đã nạp số liệu vào ô nhập để sửa', 'info');
          } }, h('td', {}, selBox(m.id)), h('td', { class: 'text-nowrap fw-semibold' }, dmy(m.week)), h('td', {}, platTag(m.platform)), ...nums.map(([k]) => h('td', { class: 'text-end d-none d-md-table-cell' }, num(m[k]))), h('td', { class: 'd-none d-xl-table-cell small text-body-secondary' }, m.note || '')))))) : emptyBox('clipboard-data', 'Chưa có số liệu nào.'),
        rows.length ? pager(r, pg => { ms.page = pg; loadList(); }) : null));
      syncSel();
    }
    await loadList();
  }

  // ================= SOẠN BÀI (toàn màn hình) =================
  // Trình soạn thảo PostEditor (public/admin/editor.js, TipTap): ảnh, video, YouTube, kéo thả, dán ảnh. Lưu dạng HTML đã lọc ở máy chủ.
  let overlayKeys = null;
  function closeOverlay() {
    const old = $('composer'); if (old) { if (old._ed) old._ed.destroy(); old.remove(); }
    document.body.classList.remove('noscroll');
    if (overlayKeys) { document.removeEventListener('keydown', overlayKeys); overlayKeys = null; }
  }
  // Khung toàn màn hình dùng chung cho soạn bài và duyệt bài
  function overlay(label, head, main, side, onKey) {
    closeOverlay();
    const wrap = h('div', { id: 'composer', class: 'composer', role: 'dialog', 'aria-modal': 'true', 'aria-label': label },
      h('header', { class: 'c-head' }, head), h('div', { class: 'c-grid' }, h('main', { class: 'c-main' }, main), h('aside', { class: 'c-side' }, side)));
    document.body.append(wrap); document.body.classList.add('noscroll');
    overlayKeys = e => { if (!document.querySelector('dialog[open], .modal.show')) onKey(e); };
    document.addEventListener('keydown', overlayKeys);
    return wrap;
  }
  const sideSec = (title, ...kids) => h('section', { class: 'c-sec' }, h('h3', {}, title), kids);
  const lab = (text, el, extra) => h('div', { class: 'mb-3' }, h('label', { class: 'form-label d-flex justify-content-between gap-2', for: el.id }, h('span', {}, text), extra || null), el);

  function compose(p) {
    let dirty = false, saving = false, ed = null;
    const uid = 'c' + Date.now().toString(36);
    const title = h('textarea', { class: 'c-title', rows: 1, maxlength: 200, placeholder: 'Tiêu đề bài viết', 'aria-label': 'Tiêu đề' }); title.value = p.title || '';
    const fit = () => { title.style.height = 'auto'; title.style.height = title.scrollHeight + 'px'; };
    const host = h('div', { class: 'c-editor' });
    const sel = (id, map, cur) => h('select', { id: uid + id, class: 'form-select form-select-sm' }, opts(map, cur));
    const status = sel('st', LABEL.status, p.status || 'draft'), platform = sel('pl', LABEL.platform, p.platform || 'web'), media = sel('md', LABEL.media, p.media || 'article');
    const topic = sel('tp', { ...LABEL.topic, ...(LABEL.topic[p.topic] || !p.topic ? {} : { [p.topic]: topicName(p.topic) }) }, p.topic || 'drink'), lang = sel('lg', LABEL.lang, p.lang || 'vi');
    const publishAt = h('input', { id: uid + 'dt', class: 'form-control form-control-sm', type: 'date', value: p.publishAt || '' });
    const seoTitle = h('input', { id: uid + 'sT', class: 'form-control form-control-sm', maxlength: 70, value: p.seoTitle || '', placeholder: 'Để trống: dùng tiêu đề bài' });
    const seoDesc = h('textarea', { id: uid + 'sD', class: 'form-control form-control-sm', maxlength: 170, rows: 3, placeholder: 'Để trống: lấy đoạn đầu bài' }); seoDesc.value = p.seoDesc || '';
    const keywords = h('input', { id: uid + 'kw', class: 'form-control form-control-sm', maxlength: 300, value: p.keywords || '', placeholder: 'cà phê muối tây sơn, quán cafe đống đa' });
    const slug = h('input', { id: uid + 'sl', class: 'form-control form-control-sm', maxlength: 120, value: p.slug || '', placeholder: 'tự tạo từ tiêu đề' });
    const slugOf = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
    // Xem trước trên Google
    const gT = h('div', { class: 't' }), gU = h('div', { class: 'u' }), gD = h('div', { class: 'd' });
    const preview = () => {
      gT.textContent = (seoTitle.value || title.value || 'Tiêu đề bài viết') + ' · Cafe 448';
      gU.textContent = 'cafe448.com › blog › ' + (slug.value || slugOf(title.value) || '…');
      const c = host.querySelector('.pe-content'), text = (c ? [...c.children].map(e => e.textContent).join(' ') : '').replace(/\s+/g, ' ').trim();
      gD.textContent = seoDesc.value || (text.length > 160 ? text.slice(0, 157) + '…' : text) || 'Mô tả sẽ lấy từ đoạn đầu bài.';
    };
    // Ảnh bìa
    let cover = p.mediaUrl || '';
    const coverBox = h('div', { class: 'c-cover' });
    function drawCover() {
      const pick = h('button', { type: 'button', class: 'btn btn-sm btn-soft' }, icon(cover ? 'arrow-repeat' : 'image', 'me-1'), cover ? 'Đổi ảnh bìa' : 'Chọn ảnh bìa');
      pick.onclick = () => {
        const i = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/avif' });
        i.onchange = async () => {
          const f = i.files[0]; if (!f) return;
          pick.disabled = true; pick.textContent = 'Đang tải…';
          try { const file = await window.PostEditor.prepareImage(f); const r = await uploadFile(file, q => { pick.textContent = `Đang tải… ${Math.round(q * 100)}%`; }); cover = r.url; dirty = true; drawCover(); }
          catch (e) { toast(e.message, 'err'); drawCover(); }
        };
        i.click();
      };
      coverBox.replaceChildren(cover ? h('img', { src: cover, alt: 'Ảnh bìa' }) : h('div', { class: 'c-cover-empty' }, icon('image'), h('span', {}, 'Chưa có ảnh bìa. Bài không có ảnh dùng hình minh hoạ theo chủ đề.')),
        h('div', { class: 'd-flex gap-2 mt-2' }, pick, cover ? h('button', { type: 'button', class: 'btn btn-sm btn-outline-secondary', onclick: () => { cover = ''; dirty = true; drawCover(); } }, 'Bỏ ảnh') : null));
    }
    drawCover();
    const row2 = (a, b) => h('div', { class: 'row g-2' }, h('div', { class: 'col-6' }, a), h('div', { class: 'col-6' }, b));
    const side = [
      sideSec('Đăng bài', row2(lab('Trạng thái', status), lab('Ngày đăng', publishAt)), row2(lab('Nền tảng', platform), lab('Loại bài', media)), row2(lab('Chủ đề', topic), lab('Ngôn ngữ', lang))),
      sideSec('Ảnh bìa', coverBox),
      sideSec('Trên Google', h('div', { class: 'serp mb-3' }, gU, gT, gD),
        lab('Tiêu đề SEO', seoTitle, counter(seoTitle, 70, 60)), lab('Mô tả SEO', seoDesc, counter(seoDesc, 170, 155)), lab('Từ khoá', keywords),
        lab('Đường dẫn', h('div', { class: 'input-group input-group-sm' }, h('span', { class: 'input-group-text' }, '/blog/'), slug))),
      p.id ? h('section', { class: 'c-sec' }, h('button', { type: 'button', class: 'btn btn-sm btn-outline-danger', onclick: del }, icon('trash3', 'me-1'), 'Xoá bài này')) : null,
    ];
    const pill = h('span', {}, badge(p.status || 'draft'));
    const saved = h('span', { class: 'c-saved' }, p.id ? 'Đã lưu ' + ago(p.updated) : 'Chưa lưu');
    const viewBtn = h('a', { class: 'btn btn-sm btn-soft d-none', target: '_blank', rel: 'noopener' }, icon('box-arrow-up-right', 'me-1'), h('span', { class: 'd-none d-md-inline' }, 'Xem trên web'));
    const showView = () => { const live = p.id && p.status === 'published' && p.platform === 'web'; viewBtn.classList.toggle('d-none', !live); viewBtn.href = '/blog/' + (p.slug || ''); };
    const pubBtn = h('button', { type: 'button', class: 'btn btn-sm btn-brand', onclick: () => { status.value = 'published'; if (!publishAt.value) publishAt.value = localDay(); save(true); } }, icon('send', 'me-1'), p.status === 'published' ? 'Cập nhật bài' : 'Đăng bài');
    const head = [h('button', { type: 'button', class: 'btn btn-sm btn-soft', onclick: () => close() }, icon('arrow-left', 'me-1'), h('span', { class: 'd-none d-sm-inline' }, 'Bài viết')), pill, saved, h('span', { class: 'flex-grow-1' }), viewBtn,
      h('button', { type: 'button', class: 'btn btn-sm btn-soft', title: 'Ctrl + S', onclick: () => save() }, icon('check2', 'me-1'), 'Lưu'), pubBtn];
    const wrap = overlay('Soạn bài viết', head, [title, host], side, e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
      else if (e.key === 'Escape') close();
    });
    // Bài Markdown cũ: máy chủ gửi kèm bodyHtml để mở trong trình soạn thảo
    ed = wrap._ed = window.PostEditor.create(host, { html: p.format === 'html' ? p.body || '' : p.bodyHtml || '', upload: uploadFile, listMedia: () => api('media'), onChange: () => { dirty = true; preview(); } });
    [title, seoTitle, seoDesc, slug, keywords, publishAt].forEach(i => i.addEventListener('input', () => { dirty = true; preview(); }));
    [status, platform, media, topic, lang].forEach(i => i.addEventListener('change', () => { dirty = true; }));
    title.addEventListener('input', fit); setTimeout(fit, 0); preview(); showView();
    if (!p.id) title.focus();
    async function save(publish) {
      if (saving) return;
      if (!title.value.trim()) { toast('Bài cần có tiêu đề.', 'err'); title.focus(); return; }
      saving = true; saved.textContent = 'Đang lưu…';
      try {
        const r = await api('posts/save', { id: p.id || undefined, title: title.value.trim(), body: ed.getHTML(), format: 'html', status: status.value, publishAt: publishAt.value, platform: platform.value, media: media.value,
          topic: topic.value, lang: lang.value, seoTitle: seoTitle.value, seoDesc: seoDesc.value, keywords: keywords.value, slug: slug.value, mediaUrl: cover });
        Object.assign(p, r); dirty = false; slug.value = r.slug;
        pill.replaceChildren(badge(r.status)); saved.textContent = 'Đã lưu ' + ago(r.updated); pubBtn.lastChild.textContent = r.status === 'published' ? 'Cập nhật bài' : 'Đăng bài';
        showView(); preview();
        toast(publish && r.platform === 'web' ? 'Đã đăng: cafe448.com/blog/' + r.slug : 'Đã lưu bài viết');
      } catch (e) { saved.textContent = 'Chưa lưu'; toast(e.message, 'err'); }
      finally { saving = false; }
    }
    async function del() {
      if (!await confirmBox('Xoá bài này?', 'Bài sẽ bị xoá khỏi database và không khôi phục được.', 'Xoá')) return;
      try { await api('posts/delete', { id: p.id }); dirty = false; close(); toast('Đã xoá bài viết'); } catch (e) { toast(e.message, 'err'); }
    }
    async function close() {
      if (dirty && !await confirmBox('Bỏ thay đổi?', 'Bài có thay đổi chưa lưu. Đóng lại sẽ mất các thay đổi này.', 'Bỏ thay đổi')) return;
      closeOverlay(); go(tab, true); if (p.id) flashRow(p.id);
    }
  }

  // ================= DUYỆT BÀI CỦA ĐỘI NỘI DUNG =================
  async function openReview(slug) {
    const list = await api('review').catch(e => { toast(e.message, 'err'); return null; });
    if (!list) return;
    const t = list.find(x => x.slug === slug);
    if (!t) return toast('Không tìm thấy bài.', 'err');
    const today = localDay();
    const art = h('div', { class: 'pe-content rv-article' });
    art.innerHTML = t.html; // máy chủ đã lọc HTML (content.clean)
    const KIND = { comment: ['chat-left-text', 'Góp ý'], changes: ['arrow-repeat', 'Yêu cầu sửa'], approve: ['patch-check', 'Duyệt'] };
    const thread = t.comments.length ? h('ul', { class: 'timeline' }, t.comments.slice().reverse().map(c => h('li', {},
      h('span', { class: 'dot ' + (c.kind === 'approve' ? 'create' : c.kind === 'changes' ? 'delete' : 'update') }, icon((KIND[c.kind] || KIND.comment)[0])),
      h('div', {}, h('b', {}, (KIND[c.kind] || KIND.comment)[1]), c.text ? h('div', { class: 'rv-t' }, c.text) : null), h('time', {}, `${c.user || ''} · bản ${c.rev} · ${ago(c.at)}`))))
      : h('div', { class: 'small text-body-secondary' }, 'Chưa có góp ý.');
    const note = h('textarea', { id: 'rvNote', class: 'form-control', rows: 5, maxlength: 4000, placeholder: 'Góp ý cho đội: đoạn nào cần sửa, thêm, bỏ…' });
    const send = async action => {
      if (action !== 'approve' && !note.value.trim()) { toast('Hãy ghi góp ý trước.', 'err'); note.focus(); return; }
      try {
        await api('review/decide', { slug, action, text: note.value.trim() });
        toast(action === 'approve' ? (note.value.trim() ? 'Đã duyệt. Đội sẽ sửa theo góp ý rồi lên lịch.' : 'Đã duyệt. Đội sẽ lên lịch đăng.') : action === 'changes' ? 'Đã gửi yêu cầu sửa.' : 'Đã gửi góp ý.');
        openReview(slug); api('overview').then(setCounts).catch(() => {});
      } catch (e) { toast(e.message, 'err'); }
    };
    const info = (k, v, cls) => h('div', { class: 'col-6' }, h('div', { class: 'small text-body-secondary' }, k), h('div', { class: 'fw-semibold ' + (cls || '') }, v));
    const side = [
      sideSec('Thông tin bài', h('div', { class: 'row g-2 mb-3' },
        info('Ngày đăng', dmy(t.publishOn || t.date)),
        t.deadline ? info('Hạn duyệt', dmy(t.deadline), t.state === 'pending' && t.deadline < today ? 'text-danger' : '') : null,
        t.approvedOn ? info('Ngày duyệt', dmy(t.approvedOn)) : null,
        info('Bản', String(t.rev)), info('Chủ đề', t.tag || '—'), info('Độ dài', `${t.minutes || 1} phút đọc`)),
        t.description ? h('p', { class: 'small mb-2' }, h('b', {}, 'Mô tả trên Google: '), t.description) : null,
        t.keywords ? h('p', { class: 'small mb-2' }, h('b', {}, 'Từ khoá: '), t.keywords) : null,
        t.live ? h('a', { class: 'btn btn-sm btn-soft', href: '/blog/' + t.slug, target: '_blank', rel: 'noopener' }, icon('box-arrow-up-right', 'me-1'), 'Xem trên web') : null),
      sideSec('Góp ý và duyệt', note,
        h('div', { class: 'd-flex flex-wrap gap-2 mt-2' },
          h('button', { type: 'button', class: 'btn btn-sm btn-soft', onclick: () => send('comment') }, icon('chat-left-text', 'me-1'), 'Gửi góp ý'),
          h('button', { type: 'button', class: 'btn btn-sm btn-outline-danger', onclick: () => send('changes') }, icon('arrow-repeat', 'me-1'), 'Yêu cầu sửa'),
          t.state !== 'published' ? h('button', { type: 'button', class: 'btn btn-sm btn-brand', onclick: () => send('approve') }, icon('patch-check', 'me-1'), 'Duyệt') : null),
        h('p', { class: 'small text-body-secondary mt-2 mb-0' }, 'Duyệt kèm góp ý: đội sửa theo góp ý rồi mới lên lịch. Bài lên web sớm nhất 7 ngày sau ngày duyệt.')),
      sideSec(`Lịch sử góp ý (${t.comments.length})`, thread),
    ];
    const close = () => { closeOverlay(); go(tab, true); };
    const head = [h('button', { type: 'button', class: 'btn btn-sm btn-soft', onclick: close }, icon('arrow-left', 'me-1'), h('span', { class: 'd-none d-sm-inline' }, 'Quay lại')),
      rbadge(t.state), h('span', { class: 'c-saved' }, 'Bài của đội nội dung · chỉ đọc'), h('span', { class: 'flex-grow-1' })];
    overlay('Duyệt bài', head, [h('h1', { class: 'c-title rv-title' }, t.title), h('div', { class: 'c-editor' }, h('div', { class: 'pe' }, h('div', { class: 'pe-body' }, art)))], side,
      e => { if (e.key === 'Escape' && document.activeElement !== note) close(); });
  }

  // ================= LỊCH TRÌNH & KẾT NỐI =================
  async function renderOps(v, alive) {
    const o = await api('ops');
    if (!alive()) return;
    if (o.whiteboard) $('actions').append(h('a', { class: 'btn btn-soft', href: o.whiteboard, target: '_blank', rel: 'noopener' }, icon('easel2', 'me-1'), h('span', { class: 'd-none d-sm-inline' }, 'Whiteboard kế hoạch')));
    $('actions').append(h('button', { class: 'btn btn-soft', type: 'button', title: 'Làm mới', onclick: () => go('ops', true) }, icon('arrow-clockwise')));
    const ST = { ok: ['st-published', 'Xong'], run: ['st-scheduled', 'Đang chạy'], doing: ['st-scheduled', 'Đang làm'], next: ['st-draft', 'Sắp tới'], wait: ['st-review', 'Chờ Giang'], no: ['st-soldout', 'Chưa có'] };
    const st = (k, text) => h('span', { class: 'badge-st text-nowrap ' + (ST[k] || ST.next)[0] }, text || (ST[k] || ST.next)[1]);
    const conns = o.connections || [], when = x => (x ? ago(typeof x === 'number' ? x : Date.parse(x)) : '');
    const kpi = (ic, label, value, sub, cls = '') => h('div', { class: 'col-6 col-xl-3' }, h('div', { class: `card kpi h-100 ${cls}` }, h('div', { class: 'card-body' }, h('div', { class: 'label' }, h('span', { class: 'ico' }, icon(ic)), label), h('div', { class: 'value' }, value), h('div', { class: 'mt-1 small text-body-secondary' }, sub))));
    const okN = conns.filter(c => c.status === 'ok').length;
    const kpis = h('div', { class: 'row g-3 stagger' },
      kpi('globe2', 'cafe448.com', o.site && o.site.ok ? 'Hoạt động' : 'Lỗi', o.site ? `bản ${o.site.commit || '?'} · chạy ${when(o.site.startedAt)}` : '', 'hero'),
      kpi('journal-check', 'Bài blog đã đăng', num(o.posts ? o.posts.published : 0), o.posts && o.posts.scheduled ? `${num(o.posts.scheduled)} bài hẹn ngày` : 'đội nội dung đăng T2 · T4 · T6'),
      o.lighthouse ? kpi('speedometer2', 'Lighthouse (điện thoại)', `${o.lighthouse.performance} · ${o.lighthouse.seo}`, 'tốc độ · SEO') : null,
      kpi('plug', 'Kết nối', `${okN}/${conns.length}`, (conns.find(c => c.status === 'wait') || {}).note || (okN === conns.length ? 'đủ cả' : '')));
    const plan = card(o.planTitle || 'Kế hoạch', o.updated ? 'Các đội cập nhật ' + when(o.updated) : '', h('div', { class: 'row g-3' }, (o.plan || []).map(w => h('div', { class: 'col-lg-4' },
      h('div', { class: 'plan-week h-100' }, h('div', { class: 'fw-bold mb-2' }, w.title), h('ul', { class: 'list-unstyled mb-0 d-grid gap-2' }, (w.items || []).map(it => h('li', { class: 'd-flex gap-2 align-items-start justify-content-between' }, h('span', { class: 'small' }, it.text), st(it.status, it.label)))))))));
    const teams = card('Đội tự động', 'Lịch chạy và kết quả lần gần nhất', h('div', { class: 'table-wrap' }, h('table', { class: 'table align-middle mb-0' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Đội'), h('th', { class: 'd-none d-md-table-cell' }, 'Lịch'), h('th', {}, 'Lần chạy gần nhất'))),
      h('tbody', {}, (o.teams || []).map(t => h('tr', {}, h('td', {}, h('div', { class: 'fw-semibold' }, `${t.icon || ''} ${t.name}`), h('div', { class: 'row-sub' }, t.desc || '')),
        h('td', { class: 'd-none d-md-table-cell small', style: { minWidth: '120px' } }, t.schedule), h('td', {}, st(t.lastRun ? 'ok' : 'next', t.lastRun ? when(t.lastRun) : 'chưa chạy'), t.lastResult ? h('div', { class: 'row-sub wrap' }, t.lastResult) : null)))))));
    const cn = card('Kết nối', 'Tài khoản và dịch vụ đội đang dùng', h('div', { class: 'list-group list-group-flush' }, conns.map(c => h('div', { class: 'list-group-item d-flex gap-3 align-items-center px-0 bg-transparent' },
      h('div', { class: 'flex-grow-1', style: { minWidth: 0 } }, h('div', { class: 'fw-semibold' }, c.name), c.desc ? h('div', { class: 'small text-body-secondary' }, c.desc) : null, c.note && c.status !== 'ok' ? h('div', { class: 'small text-body-secondary' }, c.note) : null),
      h('span', { class: 'flex-shrink-0' }, st(c.status, c.label)), c.href ? h('a', { class: 'btn btn-sm btn-soft text-nowrap flex-shrink-0', href: c.href, target: '_blank', rel: 'noopener' }, c.action || 'Mở') : null))));
    const reports = card('Báo cáo gần nhất', 'Các đội ghi lại sau mỗi lượt chạy', (o.reports || []).length ? h('ul', { class: 'timeline stagger' }, o.reports.slice(0, 8).map((r, i) => h('li', { style: { '--i': i } },
      h('span', { class: 'dot update' }, icon('journal-text')), h('div', { class: 'wrap' }, r.text), h('time', {}, `${r.who} · ${when(r.at)}${r.commit ? ' · ' + r.commit : ''}`)))) : emptyBox('journal', 'Chưa có báo cáo.'));
    v.replaceChildren(h('div', { class: 'd-grid gap-3' }, kpis, plan, h('div', { class: 'row g-3' }, h('div', { class: 'col-xl-7' }, teams), h('div', { class: 'col-xl-5' }, cn)), reports));
  }

  // ================= GÓP Ý CỦA KHÁCH (/gop-y) =================
  async function renderFeedback(v, alive) {
    const d = await api('feedback');
    if (!alive()) return;
    $('actions').append(h('button', { class: 'btn btn-soft', type: 'button', title: 'Làm mới', onclick: () => go('feedback', true) }, icon('arrow-clockwise')));
    const items = d.items || [], unread = items.filter(x => !x.read).length;
    $('cFeedback').textContent = unread || '';
    const mail = h('div', { class: `alert ${d.mailReady ? 'alert-success' : 'alert-warning'} d-flex gap-2 align-items-start mb-0` }, icon(d.mailReady ? 'envelope-check' : 'envelope-exclamation'),
      h('div', {}, d.mailReady ? `Mỗi góp ý mới được gửi mail tới ${d.to}.` : `Chưa bật gửi mail tới ${d.to || 'hộp thư của quán'}: máy chủ chưa có GMAIL_USER và GMAIL_APP_PASSWORD. Góp ý vẫn được lưu ở đây.`));
    const phone = x => String(x || '').replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
    const one = (it, i) => h('div', { class: `card fb-item${it.read ? '' : ' unread'}`, style: { '--i': i } }, h('div', { class: 'card-body' },
      h('div', { class: 'd-flex flex-wrap gap-2 align-items-center mb-2' },
        h('span', { class: 'avatar', style: { background: `hsl(${[...String(it.name)].reduce((a, c) => (a * 31 + c.codePointAt(0)) % 360, 0)} 55% 45%)` } }, String(it.name || '?').trim().slice(0, 1).toUpperCase()),
        h('b', {}, it.name), h('a', { href: 'tel:' + it.phone, class: 'small' }, icon('telephone', 'me-1'), phone(it.phone)),
        h('span', { class: 'small text-body-secondary' }, ago(it.at)),
        h('span', { class: 'ms-auto' }), h('span', { class: 'badge-st ' + (it.mailed ? 'st-published' : 'st-draft') }, it.mailed ? 'Đã gửi mail' : 'Chưa gửi mail'),
        it.read ? h('span', { class: 'small text-body-secondary' }, icon('check2-all', 'me-1'), 'Đã đọc')
          : h('button', { class: 'btn btn-sm btn-soft', type: 'button', onclick: async () => { try { await api('feedback/read', { id: it.id }); go('feedback', true); } catch (e) { toast(e.message, 'err'); } } }, icon('check2', 'me-1'), 'Đánh dấu đã đọc')),
      !it.mailed && it.mailError ? h('div', { class: 'small text-danger mb-2' }, 'Lỗi gửi mail: ' + it.mailError) : null,
      h('p', { class: 'mb-2', style: { whiteSpace: 'pre-wrap' } }, it.message),
      (it.images || []).length ? h('div', { class: 'd-flex gap-2 flex-wrap' }, it.images.map(n => h('a', { href: `/api/cms/feedback/file/${encodeURIComponent(it.id)}/${encodeURIComponent(n)}`, target: '_blank', rel: 'noopener' },
        h('img', { class: 'fb-img', src: `/api/cms/feedback/file/${encodeURIComponent(it.id)}/${encodeURIComponent(n)}`, alt: 'Ảnh khách gửi', loading: 'lazy' })))) : null));
    v.replaceChildren(h('div', { class: 'd-grid gap-3' }, mail,
      items.length ? h('div', { class: 'd-grid gap-3 stagger' }, items.map(one)) : h('div', { class: 'card' }, emptyBox('chat-heart', 'Chưa có góp ý nào. Khách gửi ở trang /gop-y sẽ hiện ở đây.'))));
  }

  // ================= BẢNG LỆNH (Ctrl+K) =================
  const palEl = $('palette'), palModal = new bootstrap.Modal(palEl), palInput = $('palInput'), palList = $('palList');
  const COMMANDS = [
    ['Tổng quan', 'grid-1x2', () => go('overview')], ['Lịch trình & kết nối', 'calendar2-week', () => go('ops')], ['Bài viết', 'journal-richtext', () => go('posts')],
    ['Bài của đội chờ duyệt', 'patch-check', () => { ps.mode = 'team'; ps.rstate = 'pending'; go('posts'); }], ['Góp ý của khách', 'chat-heart', () => go('feedback')], ['Sản phẩm', 'bag-heart', () => go('products')],
    ['Người dùng', 'people', () => go('users'), null, 'game'], ['Số liệu', 'graph-up-arrow', () => go('metrics')],
    ['Viết bài mới', 'pencil-square', () => editPost(null), 'N'], ['Thêm sản phẩm', 'bag-plus', () => editProduct(null)], ['Nhập số liệu tuần', 'clipboard-plus', () => { go('metrics'); setTimeout(() => $('mWeek') && $('mWeek').focus(), 400); }],
    ['Tham số và database (/object)', 'sliders2', () => { location.href = '/quan-tri/object'; }], ['Đổi sáng / tối', 'circle-half', () => QT.toggleTheme()],
    ['Xem website', 'cup-hot', () => { window.open('/', '_blank', 'noopener'); }], ['Vào game', 'controller', () => { location.href = '/dao-gio-lanh'; }, null, 'game'], ['Đăng xuất', 'box-arrow-right', () => QT.logout()],
  ];
  let palItems = [], palIdx = 0;
  const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  function palRender(extra = []) {
    const q = fold(palInput.value.trim());
    palItems = [...COMMANDS.filter(c => (gameOn || c[4] !== 'game') && (!q || fold(c[0]).includes(q))).map(c => ({ label: c[0], icon: c[1], run: c[2], key: c[3] })), ...extra];
    palIdx = Math.min(palIdx, Math.max(0, palItems.length - 1));
    palList.replaceChildren(...(palItems.length ? palItems.map((c, i) => h('button', { type: 'button', role: 'option', 'aria-selected': String(i === palIdx), class: `list-group-item list-group-item-action${i === palIdx ? ' active' : ''}`, onclick: () => palRun(i), onmousemove: () => { if (palIdx !== i) { palIdx = i; palRender(extra); } } },
      icon(c.icon), h('span', { class: 'text-truncate' }, c.label), c.key ? h('kbd', {}, c.key) : null)) : [h('div', { class: 'px-4 py-3 text-body-secondary' }, 'Không có lệnh nào khớp.')]));
    const act = palList.querySelector('.active'); if (act) act.scrollIntoView({ block: 'nearest' });
  }
  let palExtra = [];
  const palSearch = debounce(async () => {
    const q = palInput.value.trim();
    if (q.length < 2) { palExtra = []; palRender(); return; }
    try { const r = await api('posts?' + qs({ q, per: 5 })); palExtra = r.rows.map(p => ({ label: 'Mở bài: ' + p.title, icon: 'file-earmark-text', run: () => editPost(p.id) })); } catch { palExtra = []; }
    palRender(palExtra);
  }, 220);
  function palRun(i) { const c = palItems[i]; if (!c) return; palModal.hide(); setTimeout(c.run, 150); }
  palInput.addEventListener('input', () => { palIdx = 0; palRender(palExtra); palSearch(); });
  palInput.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); palIdx = (palIdx + 1) % Math.max(1, palItems.length); palRender(palExtra); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palIdx = (palIdx - 1 + palItems.length) % Math.max(1, palItems.length); palRender(palExtra); }
    else if (e.key === 'Enter') { e.preventDefault(); palRun(palIdx); }
  });
  palEl.addEventListener('shown.bs.modal', () => palInput.focus());
  function openPalette() { palInput.value = ''; palExtra = []; palIdx = 0; palRender(); palModal.show(); }
  $('openPalette').addEventListener('click', openPalette);

  // ---- Phím tắt ----
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !$('composer')) { e.preventDefault(); openPalette(); return; }
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.modal.show, .offcanvas.show:not(.sidebar), #composer')) return;
    if (e.key === '/' && $('q')) { e.preventDefault(); $('q').focus(); }
    else if (e.key.toLowerCase() === 'n' && TABS[tab].add) { e.preventDefault(); TABS[tab].add(); }
  });

  // ---- Khởi động ----
  $('logout').addEventListener('click', () => QT.logout());
  $('themeBtn').addEventListener('click', () => QT.toggleTheme());
  QT.onTheme(t => { $('themeBtn').replaceChildren(icon(t === 'dark' ? 'sun' : 'moon-stars')); if (tab === 'overview' || tab === 'metrics') go(tab, true); });
  document.querySelectorAll('#nav .nav-link[data-tab]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); go(a.dataset.tab); }));
  QT.boot(async me => {
    gameOn = !!me.gameOn; // game tắt: ẩn người dùng (nhân vật trong game), doanh thu game
    if (!gameOn) delete TABS.users;
    $('navUsers').classList.toggle('d-none', !gameOn); $('navGame').classList.toggle('d-none', !gameOn);
    $('who').textContent = me.user;
    if (me.brand && me.brand.name) { $('brandName').textContent = me.brand.name; }
    $('themeBtn').replaceChildren(icon(QT.effectiveTheme() === 'dark' ? 'sun' : 'moon-stars'));
    go(location.hash.slice(1) || 'overview');
    if (location.hash.slice(1) !== 'overview') api('overview').then(setCounts).catch(() => {});
  });
})();
