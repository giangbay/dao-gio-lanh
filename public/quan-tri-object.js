// Trang /quan-tri/object: chỉnh tham số trực quan (thanh trượt, công tắc, chọn màu…), xem trước ngay, lưu một lần;
// xem cấu trúc database (bảng, cột, chỉ mục, view, trigger, số dòng) và toàn bộ tham số dạng JSON.
'use strict';
(() => {
  const { $, h, icon, api, toast, confirmBox, countUp, num, compact, vnd, ago, chart, fade, riseAnim, alpha } = QT;
  let groups = [], saved = {}, defaults = {}, meta = {}, draft = {};
  const controls = new Map(); // key -> { row, set(v) }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const dirtyKeys = () => Object.keys(draft).filter(k => !same(draft[k], saved[k]));
  const fieldOf = k => groups.flatMap(g => g.fields).find(f => f.key === k);
  const show = (f, v) => f.type === 'switch' ? (v ? 'Bật' : 'Tắt') : f.type === 'select' ? f.options[v] || v : f.type === 'range' || f.type === 'number' ? `${num(v)}${f.unit ? ' ' + f.unit : ''}` : (v === '' ? '(trống)' : String(v));
  const debounce = (fn, ms) => { let t = 0; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const pick = (vals, prefix) => Object.fromEntries(Object.entries(vals).filter(([k]) => k.startsWith(prefix + '.')).map(([k, v]) => [k.slice(prefix.length + 1), v]));

  // ---- Đổi một tham số trong bản nháp ----
  function update(key, value, from) {
    draft[key] = value;
    const c = controls.get(key);
    if (c) { if (from !== c) c.set(value); c.row.classList.toggle('dirty', !same(value, saved[key])); c.reset.classList.toggle('invisible', same(value, defaults[key])); }
    const n = dirtyKeys().length;
    $('dirtyN').textContent = n; $('savebar').classList.toggle('show', n > 0);
    livePreview(key);
  }

  // ---- Điều khiển theo từng kiểu tham số ----
  function control(f) {
    const id = 'o_' + f.key.replace(/\W/g, '_'), v = draft[f.key];
    let el, set;
    if (f.type === 'range') {
      const input = h('input', { type: 'range', class: 'form-range', id, min: f.min, max: f.max, step: f.step || 1, value: v, 'aria-valuetext': show(f, v) });
      const bubble = h('span', { class: 'range-bubble' });
      const place = val => { const p = (val - f.min) / (f.max - f.min); bubble.style.left = `calc(${p * 100}% + ${8 - p * 16}px)`; bubble.textContent = show(f, val); input.setAttribute('aria-valuetext', show(f, val)); };
      input.addEventListener('input', () => { const val = Number(input.value); place(val); update(f.key, val, ctl); });
      el = h('div', {}, h('div', { class: 'range-wrap' }, bubble, input), h('div', { class: 'range-ends' }, h('span', {}, show(f, f.min)), h('span', {}, show(f, f.max))));
      set = val => { input.value = val; place(val); };
      requestAnimationFrame(() => place(v));
    } else if (f.type === 'number') {
      const input = h('input', { type: 'number', class: 'form-control text-end', id, min: f.min, max: f.max, step: f.step || 1, value: v, inputmode: 'numeric' });
      const clamp = n => Math.min(f.max, Math.max(f.min, Math.round(n / (f.step || 1)) * (f.step || 1)));
      input.addEventListener('input', () => { if (input.value !== '') update(f.key, clamp(Number(input.value)), ctl); });
      input.addEventListener('change', () => { input.value = draft[f.key]; });
      // Giữ nút +/- để tăng giảm liên tục, càng giữ càng nhanh
      const stepper = d => {
        const b = h('button', { class: 'btn btn-soft', type: 'button', 'aria-label': d > 0 ? 'Tăng' : 'Giảm' }, icon(d > 0 ? 'plus-lg' : 'dash-lg'));
        let t = 0, n = 0;
        const tick = () => { const val = clamp((Number(draft[f.key]) || 0) + d * (f.step || 1) * (n > 10 ? 10 : 1)); input.value = val; update(f.key, val, ctl); n++; t = setTimeout(tick, n < 4 ? 260 : 60); };
        const stop = () => { clearTimeout(t); n = 0; };
        b.addEventListener('pointerdown', e => { e.preventDefault(); tick(); });
        ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(ev => b.addEventListener(ev, stop));
        b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); n = 0; tick(); stop(); } });
        return b;
      };
      el = h('div', { class: 'input-group' }, stepper(-1), input, f.unit ? h('span', { class: 'input-group-text' }, f.unit) : null, stepper(1));
      set = val => { input.value = val; };
    } else if (f.type === 'switch') {
      const input = h('input', { class: 'form-check-input', type: 'checkbox', role: 'switch', id, checked: !!v, style: { width: '3em', height: '1.6em' } });
      const txt = h('span', { class: 'fw-semibold' });
      const paint = val => { txt.textContent = val ? 'Đang bật' : 'Đang tắt'; txt.className = 'fw-semibold ' + (val ? 'text-success' : 'text-body-secondary'); };
      input.addEventListener('change', () => { paint(input.checked); update(f.key, input.checked, ctl); });
      el = h('div', { class: 'form-check form-switch d-flex align-items-center gap-3 ps-0' }, h('input', { type: 'hidden' }), input, h('label', { class: 'form-check-label', for: id }, txt));
      input.style.marginLeft = '0';
      set = val => { input.checked = !!val; paint(!!val); }; paint(!!v);
    } else if (f.type === 'select') {
      const entries = Object.entries(f.options);
      const name = id + '_r';
      const radios = entries.map(([k, t]) => [h('input', { type: 'radio', class: 'btn-check', name, id: name + k, value: k, checked: v === k, autocomplete: 'off', onchange: () => update(f.key, k, ctl) }), h('label', { class: 'btn btn-outline-secondary', for: name + k }, t)]);
      el = h('div', { class: 'btn-group flex-wrap', role: 'radiogroup', 'aria-label': f.label }, radios);
      set = val => { const r = el.querySelector(`input[value="${CSS.escape(val)}"]`); if (r) r.checked = true; };
    } else if (f.type === 'color') {
      const picker = h('input', { type: 'color', class: 'form-control form-control-color', id, value: v, title: 'Chọn màu bất kỳ' });
      const hex = h('input', { class: 'form-control font-monospace', style: { maxWidth: '120px' }, value: v, maxlength: 7, 'aria-label': 'Mã màu' });
      const sw = (f.swatches || []).map(c => h('button', { type: 'button', class: 'swatch', style: { background: c }, title: c, 'aria-label': 'Màu ' + c, onclick: () => apply(c) }));
      const mark = val => sw.forEach(b => b.classList.toggle('on', b.title === val));
      const apply = c => { picker.value = c; hex.value = c; mark(c); update(f.key, c, ctl); };
      picker.addEventListener('input', () => apply(picker.value.toLowerCase()));
      hex.addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test(hex.value)) apply(hex.value.toLowerCase()); });
      el = h('div', { class: 'swatches' }, sw, picker, hex);
      set = val => { picker.value = val; hex.value = val; mark(val); }; mark(v);
    } else {
      const multi = f.type === 'textarea';
      const input = h(multi ? 'textarea' : 'input', { class: 'form-control', id, maxlength: f.max || 200, rows: multi ? 3 : undefined });
      input.value = v ?? '';
      const cnt = h('div', { class: 'counter text-end mt-1' });
      const paint = () => { cnt.textContent = `${input.value.length}/${f.max || 200}`; };
      input.addEventListener('input', () => { paint(); update(f.key, input.value, ctl); });
      el = h('div', {}, input, cnt);
      set = val => { input.value = val ?? ''; paint(); }; paint();
    }
    const reset = h('button', { type: 'button', class: `btn btn-sm btn-link text-body-secondary p-0 ms-auto${same(v, defaults[f.key]) ? ' invisible' : ''}`, title: `Về mặc định: ${show(f, defaults[f.key])}`, 'aria-label': `Đưa ${f.label} về mặc định`, onclick: () => update(f.key, defaults[f.key]) }, icon('arrow-counterclockwise', 'me-1'), 'Mặc định');
    const m = meta[f.key];
    const row = h('div', { class: 'obj-field', 'data-key': f.key },
      h('div', { class: 'd-flex align-items-center gap-2 mb-2 flex-wrap' }, h('label', { class: 'form-label mb-0', for: id }, f.label, h('span', { class: 'dirty-dot', title: 'Chưa lưu' })),
        h('code', { class: 'small text-body-secondary d-none d-md-inline' }, f.key), reset),
      el,
      f.hint ? h('div', { class: 'form-text' }, f.hint) : null,
      h('div', { class: 'obj-err', role: 'alert' }),
      m ? h('div', { class: 'form-text' }, icon('clock-history', 'me-1'), `Sửa ${ago(m.updated)} bởi ${m.by || '—'}`) : null);
    const ctl = { row, set, reset };
    controls.set(f.key, ctl);
    return row;
  }

  function renderParams() {
    controls.clear();
    $('groups').replaceChildren(...groups.map((g, i) => h('div', { class: 'card', style: { animation: 'rise .5s cubic-bezier(.2,.8,.2,1) both', animationDelay: i * 70 + 'ms' } }, h('div', { class: 'card-body' },
      h('div', { class: 'd-flex align-items-start gap-3 mb-2' }, h('span', { class: 'kpi' }, h('span', { class: 'ico' }, icon(g.icon.replace(/^bi-/, '')))),
        h('div', {}, h('h2', { class: 'card-title' }, g.title), h('div', { class: 'card-sub' }, g.desc))),
      g.fields.map(control)))));
    renderPreview();
  }

  // ---- Xem trước ----
  let prevChart = null;
  function renderPreview() {
    const box = $('preview');
    const brandName = h('div', { class: 'fs-4 fw-bold position-relative' }), addr = h('div', { class: 'small position-relative', style: { color: '#d6c3ad' } }), hot = h('div', { class: 'small position-relative', style: { color: '#d6c3ad' } });
    const pill = h('span', { class: 'status-pill' }), gameList = h('ul', { class: 'list-unstyled small mb-0 d-grid gap-1' }), welcome = h('div', { class: 'small rounded-3 p-2 mt-2', style: { background: 'var(--soft)' } });
    const goals = h('div', { class: 'd-grid gap-2' });
    const cv = h('canvas', { role: 'img', 'aria-label': 'Biểu đồ mẫu để xem hiệu ứng' });
    box.replaceChildren(
      h('div', { class: 'preview-brand' }, h('div', { class: 'd-flex align-items-center gap-3 mb-3 position-relative' }, h('span', { class: 'logo' }, '448'), h('div', {}, brandName, addr)), hot,
        h('div', { class: 'd-flex gap-2 mt-3 position-relative' }, h('span', { class: 'btn btn-sm btn-brand' }, icon('cup-hot', 'me-1'), 'Nút chính'), h('span', { class: 'badge-st st-published' }, 'Đã đăng'))),
      h('div', { class: 'card' }, h('div', { class: 'card-body' }, h('div', { class: 'd-flex align-items-center mb-2' }, h('h2', { class: 'card-title me-auto' }, 'Cafe 448 trong game'), pill), gameList, welcome)),
      h('div', { class: 'card' }, h('div', { class: 'card-body' }, h('h2', { class: 'card-title mb-2' }, 'Mục tiêu tuần'), goals)),
      h('div', { class: 'card' }, h('div', { class: 'card-body' }, h('div', { class: 'd-flex align-items-center mb-2' }, h('div', { class: 'me-auto' }, h('h2', { class: 'card-title' }, 'Xem thử biểu đồ'), h('div', { class: 'card-sub' }, 'Dữ liệu mẫu, theo tham số giao diện đang chỉnh')),
        h('button', { type: 'button', class: 'btn btn-sm btn-soft text-nowrap', onclick: () => drawChart(), title: 'Phát lại hiệu ứng' }, icon('play-fill', 'me-1'), 'Phát lại')), h('div', { class: 'chart-box sm' }, cv))));
    box._p = { brandName, addr, hot, pill, gameList, welcome, goals, cv };
    paintPreview(); drawChart();
  }
  function paintPreview() {
    const p = $('preview')._p; if (!p) return;
    const d = draft;
    p.brandName.textContent = d['brand.name'] || 'Cafe 448'; p.addr.textContent = d['brand.address']; p.hot.replaceChildren(icon('telephone', 'me-1'), d['brand.hotline']);
    const open = d['game.cafeOpen'];
    p.pill.className = 'status-pill ' + (open ? 'open' : 'closed'); p.pill.replaceChildren(h('span', { class: 'pulse' }), open ? 'Đang mở cửa' : 'Tạm nghỉ');
    p.gameList.replaceChildren(
      h('li', {}, icon('cup-straw', 'me-2'), `Tối đa ${d['game.cafeMaxQty']} ly mỗi đơn`),
      h('li', {}, icon('hourglass-split', 'me-2'), `Pha ly đầu ${d['game.cafePrepSec']} giây, mỗi ly thêm 2,5 giây`),
      h('li', {}, icon('scooter', 'me-2'), `Phí giao ${d['game.phoneFee']} vàng (${vnd(d['game.phoneFee'] * 10000)})`),
      h('li', {}, icon('coin', 'me-2'), `Nhân vật mới nhận ${d['game.startGold']} vàng`));
    p.welcome.classList.toggle('d-none', !d['game.welcome']);
    p.welcome.replaceChildren(h('b', {}, '📢 '), d['game.welcome'] || '');
    const bar = (label, val, max) => { const b = h('div', { class: 'progress-bar', style: { width: Math.min(100, val / max * 100) + '%', background: 'var(--brand)', transition: 'width .6s cubic-bezier(.2,.8,.2,1)' } });
      return h('div', {}, h('div', { class: 'd-flex justify-content-between small' }, h('span', {}, label), h('b', {}, num(val))), h('div', { class: 'progress', style: { height: '8px', background: 'var(--soft)' } }, b)); };
    p.goals.replaceChildren(bar('Bài viết và ảnh', d['goals.articles'], 30), bar('Video', d['goals.videos'], 14), bar('Lượt xem', d['goals.views'], Math.max(20000, d['goals.views'])));
  }
  function drawChart() {
    const p = $('preview')._p; if (!p) return;
    const b = QT.css('--brand') || '#e0a43a';
    const labels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    prevChart = chart(p.cv, {
      type: 'line',
      data: { labels, datasets: [
        { label: 'Lượt xem', data: [1200, 1900, 1500, 2600, 3100, 4200, 3800], borderColor: b, backgroundColor: fade(b), fill: true },
        { label: 'Lượt nhấp', data: [300, 420, 380, 700, 650, 980, 900], borderColor: '#13c2c2', backgroundColor: fade('#13c2c2'), fill: true },
      ] },
      options: { animations: riseAnim(), plugins: { legend: { position: 'bottom' } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { callback: compact } } } },
    });
  }
  const redraw = debounce(drawChart, 250);
  function livePreview(key) {
    if (key === 'brand.accent') { QT.setAccent(draft[key]); redraw(); }
    if (key.startsWith('ui.')) {
      if (key === 'ui.theme') { try { localStorage.removeItem('qt-theme'); } catch { /* bỏ qua */ } }
      QT.setUi(pick(draft, 'ui'));
      if (key !== 'ui.pageSize') redraw();
    }
    paintPreview();
  }

  // ---- Lưu / huỷ ----
  async function save() {
    const keys = dirtyKeys(); if (!keys.length) return;
    const btn = $('save'); btn.disabled = true;
    try {
      const r = await api('objects/save', { values: Object.fromEntries(keys.map(k => [k, draft[k]])) });
      saved = { ...r.values }; meta = r.meta || meta; draft = { ...saved };
      clearErrors();
      renderParams(); renderJson();
      $('savebar').classList.remove('show');
      toast(r.changed.length ? `Đã lưu ${r.changed.length} tham số${r.changed.some(k => k.startsWith('game.')) ? ' · game áp dụng ngay' : ''}` : 'Không có gì thay đổi');
    } catch (e) {
      toast(e.message, 'err');
      clearErrors();
      const bad = Object.entries((e.data && e.data.errors) || {});
      for (const [k, msg] of bad) { const c = controls.get(k); if (c) { c.row.classList.add('is-invalid'); c.row.querySelector('.obj-err').textContent = msg; } }
      const first = bad.length && controls.get(bad[0][0]);
      if (first) { bootstrap.Tab.getOrCreateInstance(document.querySelector('[data-bs-target="#tabParams"]')).show(); first.row.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    } finally { btn.disabled = false; }
  }
  function clearErrors() { document.querySelectorAll('.obj-field.is-invalid').forEach(x => { x.classList.remove('is-invalid'); x.querySelector('.obj-err').textContent = ''; }); }
  function discard() {
    clearErrors();
    draft = { ...saved };
    for (const [k, c] of controls) { c.set(draft[k]); c.row.classList.remove('dirty'); c.reset.classList.toggle('invisible', same(draft[k], defaults[k])); }
    QT.setAccent(draft['brand.accent']); QT.setUi(pick(draft, 'ui'));
    $('savebar').classList.remove('show'); paintPreview(); redraw();
  }
  $('save').addEventListener('click', save);
  $('discard').addEventListener('click', discard);
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } });
  addEventListener('beforeunload', e => { if (dirtyKeys().length) { e.preventDefault(); e.returnValue = ''; } });

  // ---- Database ----
  const USE = {
    cms_post_slug: 'Đường dẫn bài viết không trùng', cms_post_status: 'Lọc theo trạng thái, kanban, phễu bài viết', cms_post_platform: 'Lọc nền tảng và loại bài (bài viết, video, ảnh), biểu đồ nền tảng',
    cms_post_updated: 'Sắp xếp "mới cập nhật"', cms_post_calendar: 'Lịch đăng, Sắp đăng, mục tiêu tuần (chỉ mục một phần, bỏ bài chưa có ngày)',
    cms_product_status: 'Lọc sản phẩm theo trạng thái và danh mục, sắp hết hàng', cms_product_updated: 'Sắp xếp sản phẩm mới cập nhật',
    cms_metric_platform: 'Biểu đồ số liệu theo nền tảng và tuần', cms_audit_at: 'Hoạt động gần đây ở Tổng quan',
  };
  const TABLE_NOTE = {
    cms_post: 'Bài viết và kịch bản cho blog, Facebook, TikTok, YouTube, X.', cms_review: 'Góp ý và quyết định duyệt cho bài blog của đội nội dung.', cms_product: 'Sản phẩm của cửa hàng (hàng Nga, đồ của quán).', cms_metric: 'Số liệu mạng xã hội mỗi tuần, mỗi nền tảng một dòng.',
    cms_object: 'Tham số chỉnh ở trang này, mỗi tham số một dòng JSON.', cms_audit: 'Nhật ký ai sửa gì, giữ 5.000 dòng gần nhất.', cms_meta: 'Phiên bản cấu trúc database.',
    cms_post_fts: 'Chỉ mục tìm kiếm toàn văn (FTS5), không phân biệt dấu.', cms_v1_backup: 'Bản sao bảng cũ trước khi chuyển sang cấu trúc mới.',
  };
  async function renderDb() {
    const box = $('db');
    box.replaceChildren(h('div', { class: 'skel', style: { height: '320px' } }));
    let s;
    try { s = await api('schema'); } catch (e) { box.replaceChildren(h('div', { class: 'empty' }, icon('database-x'), e.message)); return; }
    const total = s.tables.reduce((a, t) => a + t.rows, 0), idx = s.tables.reduce((a, t) => a + t.indexes.length, 0);
    const stat = (ic, label, val, fmt = num) => { const v = h('div', { class: 'value' }, '0'); requestAnimationFrame(() => countUp(v, val, fmt)); return h('div', { class: 'col-6 col-lg-3' }, h('div', { class: 'card kpi h-100' }, h('div', { class: 'card-body' }, h('div', { class: 'label' }, h('span', { class: 'ico' }, icon(ic)), label), v))); };
    const cv = h('canvas', { role: 'img', 'aria-label': 'Số dòng mỗi bảng' });
    const filter = h('input', { class: 'form-control', type: 'search', placeholder: 'Lọc bảng, cột, chỉ mục…', 'aria-label': 'Lọc bảng' });
    const grid = h('div', { class: 'row g-3' });
    const paint = () => {
      const q = filter.value.trim().toLowerCase();
      const list = s.tables.filter(t => !q || t.name.includes(q) || t.columns.some(c => c.name.includes(q)) || t.indexes.some(i => i.name.includes(q)));
      grid.replaceChildren(...(list.length ? list.map((t, i) => h('div', { class: 'col-md-6 col-xxl-4', style: { animation: 'rise .45s cubic-bezier(.2,.8,.2,1) both', animationDelay: i * 50 + 'ms' } }, h('div', { class: 'card tbl-card h-100 lift' }, h('div', { class: 'card-body' },
        h('div', { class: 'd-flex align-items-center gap-2 mb-1 flex-wrap' }, icon(t.virtual ? 'search' : t.name.endsWith('backup') ? 'archive' : 'table', 'text-body-secondary'), h('code', { class: 'fw-bold fs-6' }, t.name),
          t.withoutRowid ? h('span', { class: 'badge text-bg-light border' }, 'WITHOUT ROWID') : null, t.virtual ? h('span', { class: 'badge text-bg-info' }, 'FTS5') : null,
          h('span', { class: 'ms-auto badge rounded-pill', style: { background: 'var(--brand)', color: 'var(--brand-ink)' } }, `${num(t.rows)} dòng`)),
        h('div', { class: 'card-sub mb-2' }, TABLE_NOTE[t.name] || ''),
        t.columns.length ? h('details', { open: t.columns.length <= 8 }, h('summary', { class: 'small fw-semibold mb-1' }, `${t.columns.length} cột`),
          h('ul', { class: 'list-unstyled cols mb-2' }, t.columns.map(c => h('li', {}, c.pk ? icon('key-fill', 'text-warning') : icon('dot', 'text-body-secondary'), h('code', {}, c.name),
            c.notnull && !c.pk ? h('span', { class: 'badge text-bg-light border', style: { fontSize: '10px' } }, 'NOT NULL') : null, h('span', { class: 'type' }, c.type || 'ANY', c.def != null ? ` = ${c.def}` : ''))))) : null,
        t.indexes.length ? h('div', { class: 'mt-2' }, h('div', { class: 'small fw-semibold mb-1' }, icon('lightning-charge', 'me-1 text-warning'), `${t.indexes.length} chỉ mục`),
          t.indexes.map(ix => h('div', { class: 'mb-2' }, h('div', { class: 'd-flex gap-2 align-items-center flex-wrap' }, h('code', { class: 'small' }, ix.name), USE[ix.name] ? h('span', { class: 'small text-body-secondary' }, '· ' + USE[ix.name]) : null),
            ix.sql ? h('pre', { class: 'sqlbox' }, ix.sql) : null))) : null)))) : [h('div', { class: 'empty' }, icon('search'), 'Không có bảng nào khớp.')]));
    };
    filter.addEventListener('input', debounce(paint, 150));
    box.replaceChildren(h('div', { class: 'd-grid gap-3' },
      h('div', { class: 'row g-3' }, stat('database', s.engine.replace(/ .*/, '') + ' · bảng', s.tables.length), stat('list-ol', 'Tổng số dòng', total), stat('lightning-charge', 'Chỉ mục', idx),
        h('div', { class: 'col-6 col-lg-3' }, h('div', { class: 'card kpi h-100' }, h('div', { class: 'card-body' }, h('div', { class: 'label' }, h('span', { class: 'ico' }, icon('search')), 'Tìm không dấu'),
          h('div', { class: 'value', style: { fontSize: '22px' } }, s.fts ? 'FTS5 bật' : 'LIKE'), h('div', { class: 'small text-body-secondary' }, `${s.engine} · cấu trúc v${s.version}`))))),
      h('div', { class: 'row g-3' },
        h('div', { class: 'col-xl-7' }, h('div', { class: 'card h-100' }, h('div', { class: 'card-body' }, h('h2', { class: 'card-title mb-3' }, 'Số dòng mỗi bảng'), h('div', { class: 'chart-box sm' }, cv)))),
        h('div', { class: 'col-xl-5' }, h('div', { class: 'card h-100' }, h('div', { class: 'card-body' }, h('h2', { class: 'card-title mb-2' }, 'View và trigger'),
          s.views.length ? s.views.map(v => h('details', { class: 'mb-2' }, h('summary', {}, h('code', {}, v.name)), h('pre', { class: 'sqlbox' }, v.sql))) : h('div', { class: 'card-sub' }, 'Không có view.'),
          s.triggers.length ? h('div', { class: 'mt-3' }, h('div', { class: 'small fw-semibold mb-1' }, 'Trigger giữ chỉ mục tìm kiếm luôn khớp với bài viết'), h('div', { class: 'd-flex flex-wrap gap-2' }, s.triggers.map(t => h('code', { class: 'badge text-bg-light border' }, t)))) : null)))),
      h('div', { class: 'd-flex flex-wrap gap-2 align-items-center' }, h('h2', { class: 'h5 fw-bold mb-0 me-auto' }, 'Cấu trúc các bảng'), h('div', { style: { minWidth: '240px' } }, filter)),
      grid));
    paint();
    const sorted = s.tables.slice().sort((a, b) => b.rows - a.rows);
    requestAnimationFrame(() => chart(cv, {
      type: 'bar',
      data: { labels: sorted.map(t => t.name), datasets: [{ label: 'Dòng', data: sorted.map(t => t.rows), backgroundColor: sorted.map((_, i) => alpha(QT.css('--brand') || '#e0a43a', 1 - i * 0.07)), maxBarThickness: 20 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { precision: 0 } }, y: { grid: { display: false }, ticks: { font: { family: 'ui-monospace, SFMono-Regular, Menlo, monospace', size: 11 } } } },
        animation: { delay: c => (c.type === 'data' && c.mode === 'default' ? c.dataIndex * 80 : 0) } },
    }));
  }

  // ---- JSON ----
  function tree(obj) {
    const node = (k, v) => {
      if (v && typeof v === 'object') return h('details', { open: true }, h('summary', {}, k !== null ? [h('span', { class: 'k' }, `"${k}"`), ': '] : null, Array.isArray(v) ? '[' : '{'), Object.entries(v).map(([kk, vv]) => node(kk, vv)), h('div', { style: { marginLeft: '-18px' } }, Array.isArray(v) ? ']' : '}'));
      const cls = typeof v === 'string' ? 's' : typeof v === 'number' ? 'n' : 'b';
      return h('div', {}, h('span', { class: 'k' }, `"${k}"`), ': ', h('span', { class: cls }, JSON.stringify(v)));
    };
    return node(null, obj);
  }
  const nested = flat => { const o = {}; for (const [k, v] of Object.entries(flat)) { const [g, f] = k.split('.'); (o[g] = o[g] || {})[f] = v; } return o; };
  function renderJson() {
    const box = $('json'); if (!box) return;
    const text = JSON.stringify(nested(draft), null, 2);
    const area = h('textarea', { class: 'form-control font-monospace', rows: 8, placeholder: 'Dán JSON tham số vào đây (dạng lồng nhau như bên trái, hoặc dạng "brand.name": "…")', 'aria-label': 'Nhập JSON' });
    const copy = h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(text); toast('Đã chép JSON'); } catch { toast('Không chép được, hãy chọn và chép tay', 'err'); } } }, icon('clipboard', 'me-1'), 'Chép');
    const dl = h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: 'cafe448-tham-so.json' }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); } }, icon('download', 'me-1'), 'Tải file');
    const imp = h('button', { class: 'btn btn-brand btn-sm', type: 'button', onclick: () => {
      let o; try { o = JSON.parse(area.value); } catch { toast('JSON không hợp lệ', 'err'); return; }
      const flat = {}; for (const [k, v] of Object.entries(o || {})) { if (v && typeof v === 'object' && !Array.isArray(v)) for (const [kk, vv] of Object.entries(v)) flat[`${k}.${kk}`] = vv; else flat[k] = v; }
      let n = 0, bad = 0;
      for (const [k, v] of Object.entries(flat)) { const f = fieldOf(k); if (!f) continue; const ok = f.type === 'switch' ? typeof v === 'boolean' : f.type === 'range' || f.type === 'number' ? typeof v === 'number' && v >= f.min && v <= f.max : f.type === 'select' ? v in f.options : f.type === 'color' ? /^#[0-9a-f]{6}$/i.test(v) : typeof v === 'string';
        if (ok) { update(k, v); n++; } else bad++; }
      toast(n ? `Đã nạp ${n} tham số${bad ? `, bỏ qua ${bad} giá trị sai` : ''}. Bấm Lưu để áp dụng.` : 'Không có tham số hợp lệ nào', n ? 'info' : 'err');
      if (n) { area.value = ''; renderJson(); bootstrap.Tab.getOrCreateInstance(document.querySelector('[data-bs-target="#tabParams"]')).show(); }
    } }, icon('upload', 'me-1'), 'Nạp vào bản nháp');
    box.replaceChildren(h('div', { class: 'row g-3' },
      h('div', { class: 'col-lg-7' }, h('div', { class: 'card h-100' }, h('div', { class: 'card-body' }, h('div', { class: 'd-flex gap-2 align-items-center mb-3' }, h('h2', { class: 'card-title me-auto' }, 'Tham số hiện tại'), copy, dl), h('div', { class: 'json-tree' }, tree(nested(draft)))))),
      h('div', { class: 'col-lg-5' }, h('div', { class: 'card' }, h('div', { class: 'card-body' }, h('h2', { class: 'card-title mb-1' }, 'Nạp tham số từ JSON'), h('p', { class: 'card-sub' }, 'Giá trị được kiểm tra theo kiểu và giới hạn của từng tham số, rồi đưa vào bản nháp để bạn xem trước trước khi lưu.'), area, h('div', { class: 'mt-2 text-end' }, imp))))));
  }

  // ---- Tab: đồng bộ hai thanh tab (máy tính / điện thoại), tải database khi mở lần đầu ----
  let dbLoaded = false;
  document.querySelectorAll('[data-bs-toggle=pill]').forEach(b => b.addEventListener('shown.bs.tab', e => {
    const t = e.target.dataset.bsTarget;
    document.querySelectorAll('[data-bs-toggle=pill]').forEach(x => { const on = x.dataset.bsTarget === t; x.classList.toggle('active', on); x.setAttribute('aria-selected', String(on)); });
    if (t === '#tabDb' && !dbLoaded) { dbLoaded = true; renderDb(); }
    if (t === '#tabJson') renderJson();
    history.replaceState(null, '', t === '#tabParams' ? location.pathname : '#' + t.slice(4).toLowerCase());
  }));

  $('themeBtn').addEventListener('click', () => QT.toggleTheme());
  QT.onTheme(t => { $('themeBtn').replaceChildren(icon(t === 'dark' ? 'sun' : 'moon-stars')); drawChart(); if (dbLoaded) renderDb(); });
  QT.boot(async () => {
    const r = await api('objects');
    groups = r.groups; saved = { ...r.values }; defaults = r.defaults; meta = r.meta || {}; draft = { ...saved };
    $('themeBtn').replaceChildren(icon(QT.effectiveTheme() === 'dark' ? 'sun' : 'moon-stars'));
    renderParams(); renderJson();
    const want = { '#db': '#tabDb', '#json': '#tabJson' }[location.hash];
    if (want) bootstrap.Tab.getOrCreateInstance(document.querySelector(`[data-bs-target="${want}"]`)).show();
  });
})();
