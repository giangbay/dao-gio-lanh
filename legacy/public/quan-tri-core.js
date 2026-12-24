// Phần dùng chung của trang quản trị (/quan-tri) và trang tham số (/quan-tri/object):
// gọi API, đăng nhập, chế độ sáng/tối, màu nhấn, toast, hộp xác nhận, số đếm chạy, mặc định biểu đồ Chart.js.
// Mọi chữ lấy từ máy chủ đều đưa vào trang bằng textContent (hàm h), không chèn HTML.
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'indeterminate') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat(Infinity)) if (k !== null && k !== undefined && k !== false) el.append(k.nodeType ? k : String(k));
    return el;
  };
  const icon = (name, cls = '') => h('i', { class: `bi bi-${name} ${cls}`.trim(), 'aria-hidden': 'true' });
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Định dạng ----
  const num = n => (Number(n) || 0).toLocaleString('vi-VN');
  const compact = n => new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0);
  const vnd = n => num(n) + '₫';
  const dmy = s => (s ? s.split('-').reverse().join('/') : '');
  const dm = s => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '');
  const rtf = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' });
  const ago = t => {
    if (!t) return '';
    const s = (t - Date.now()) / 1000, a = Math.abs(s);
    if (a < 60) return 'vừa xong';
    if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
    if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
    if (a < 86400 * 30) return rtf.format(Math.round(s / 86400), 'day');
    return new Date(t).toLocaleDateString('vi-VN');
  };
  const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const LABEL = {
    platform: { web: 'Web / Blog', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube', x: 'X' },
    status: { idea: 'Ý tưởng', draft: 'Nháp', review: 'Chờ duyệt', scheduled: 'Đã hẹn', published: 'Đã đăng' },
    media: { article: 'Bài viết', video: 'Video', image: 'Ảnh' },
    topic: { cafe: 'Quán', drink: 'Đồ uống', menu: 'Menu', space: 'Không gian', event: 'Sự kiện', cooking: 'Công thức', life: 'Đời sống', other: 'Khác' },
    topicOld: { music: 'Âm nhạc trong game', dj: 'DJ', game: 'Game' }, // chủ đề của bài cũ, chỉ để hiển thị
    pstatus: { active: 'Đang bán', hidden: 'Ẩn', soldout: 'Hết hàng' },
    role: { player: 'Người chơi', vip: 'Khách VIP', staff: 'Nhân viên', dj: 'DJ' },
    lang: { vi: 'Tiếng Việt', en: 'English' },
  };
  const PLAT = {
    web: { icon: 'globe2', color: '#a8540f' }, facebook: { icon: 'facebook', color: '#1877f2' }, tiktok: { icon: 'tiktok', color: '#13c2c2' },
    youtube: { icon: 'youtube', color: '#e62117' }, x: { icon: 'twitter-x', color: '#6b7280' },
  };
  const platTag = p => h('span', { class: 'plat' }, h('i', { style: { background: (PLAT[p] || {}).color || '#888' } }, icon((PLAT[p] || {}).icon || 'circle')), LABEL.platform[p] || p);
  const badge = (status, map = LABEL.status) => h('span', { class: `badge-st st-${status}` }, map[status] || status);

  // ---- Gọi API ----
  let onUnauthorized = () => showLogin();
  async function api(path, body) {
    const r = await fetch('/api/cms/' + path, body === undefined ? { credentials: 'same-origin' }
      : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CMS': '1' }, body: JSON.stringify(body) });
    let data = null; try { data = await r.json(); } catch { /* không phải JSON */ }
    if (r.status === 401 && path !== 'login') { onUnauthorized(); throw new Error('Cần đăng nhập lại.'); }
    if (!r.ok) { const e = new Error((data && data.error) || `Lỗi ${r.status}`); e.data = data; throw e; }
    return data;
  }
  // Tải ảnh, video lên (gửi thẳng file, có phần trăm tiến độ)
  function uploadFile(file, onProgress) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', '/api/cms/upload');
      x.withCredentials = true;
      x.setRequestHeader('Content-Type', file.type);
      x.setRequestHeader('X-CMS', '1');
      x.upload.onprogress = e => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      x.onload = () => {
        let d = null; try { d = JSON.parse(x.responseText); } catch { /* không phải JSON */ }
        if (x.status === 401) { onUnauthorized(); return reject(new Error('Cần đăng nhập lại.')); }
        if (x.status === 200 && d) resolve(d); else reject(new Error((d && d.error) || `Lỗi ${x.status}`));
      };
      x.onerror = () => reject(new Error('Mất kết nối khi tải lên.'));
      x.send(file);
    });
  }
  const topicName = t => LABEL.topic[t] || LABEL.topicOld[t] || t;
  const qs = o => Object.entries(o).filter(([, v]) => v !== '' && v !== undefined && v !== null && v !== false).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

  // ---- Toast ----
  function toast(text, kind = 'ok', ms = 2800) {
    let box = $('toasts');
    if (!box) { box = h('div', { id: 'toasts', class: 'toast-container position-fixed top-0 end-0 p-3', style: { zIndex: 1090 } }); document.body.append(box); }
    const ic = { ok: 'check-circle-fill', err: 'exclamation-triangle-fill', info: 'info-circle-fill' }[kind] || 'info-circle-fill';
    const el = h('div', { class: 'toast align-items-center', role: kind === 'err' ? 'alert' : 'status', 'aria-live': 'polite', 'aria-atomic': 'true' },
      h('div', { class: 'd-flex' }, h('div', { class: 'toast-body d-flex gap-2 align-items-center' }, icon(ic, kind === 'err' ? 'text-warning' : 'text-success'), text),
        h('button', { type: 'button', class: 'btn-close btn-close-white me-2 m-auto', 'data-bs-dismiss': 'toast', 'aria-label': 'Đóng' })),
      h('div', { class: 'tbar', style: { animationDuration: ms + 'ms' } }));
    box.append(el);
    const t = bootstrap.Toast.getOrCreateInstance(el, { delay: ms });
    el.addEventListener('hidden.bs.toast', () => el.remove());
    t.show();
  }

  // ---- Hộp xác nhận (thay cho confirm) ----
  let confirmModal = null;
  function confirmBox(title, text, okText = 'Đồng ý', danger = true) {
    if (!confirmModal) {
      const el = h('div', { class: 'modal fade', id: 'confirmModal', tabindex: '-1', 'aria-labelledby': 'cfTitle', 'aria-hidden': 'true' },
        h('div', { class: 'modal-dialog modal-dialog-centered' }, h('div', { class: 'modal-content', style: { borderRadius: '20px' } },
          h('div', { class: 'modal-body p-4' }, h('div', { class: 'd-flex gap-3' },
            h('div', { class: 'fs-3 text-danger', id: 'cfIcon' }, icon('exclamation-octagon')),
            h('div', {}, h('h2', { class: 'h5 fw-bold mb-1', id: 'cfTitle' }), h('p', { class: 'mb-0 text-body-secondary', id: 'cfText' })))),
          h('div', { class: 'modal-footer border-0 pt-0 px-4 pb-4' },
            h('button', { type: 'button', class: 'btn btn-soft', 'data-bs-dismiss': 'modal' }, 'Huỷ'),
            h('button', { type: 'button', class: 'btn btn-danger', id: 'cfOk' }, 'Đồng ý')))));
      document.body.append(el);
      confirmModal = { el, m: new bootstrap.Modal(el) };
    }
    return new Promise(resolve => {
      const { el, m } = confirmModal; let ok = false;
      $('cfTitle').textContent = title; $('cfText').textContent = text;
      const b = $('cfOk'); b.textContent = okText; b.className = 'btn ' + (danger ? 'btn-danger' : 'btn-brand');
      $('cfIcon').className = 'fs-3 ' + (danger ? 'text-danger' : 'text-warning');
      const onOk = () => { ok = true; m.hide(); };
      b.addEventListener('click', onOk, { once: true });
      el.addEventListener('hidden.bs.modal', () => { b.removeEventListener('click', onOk); resolve(ok); }, { once: true });
      el.addEventListener('shown.bs.modal', () => b.focus(), { once: true });
      m.show();
    });
  }

  // ---- Số đếm chạy ----
  function countUp(el, to, fmt = num, dur = 900) {
    to = Number(to) || 0;
    if (reduced() || dur <= 0) { el.textContent = fmt(to); return; }
    const from = Number(el.dataset.v || 0), t0 = performance.now();
    el.dataset.v = to;
    const step = t => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 4);
      el.textContent = fmt(Math.round(from + (to - from) * e));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---- Hiệu ứng gợn sóng khi bấm nút ----
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.btn, .chip'); if (!b || reduced() || b.disabled) return;
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height);
    const span = h('span', { class: 'ripple', style: { width: s + 'px', height: s + 'px', left: e.clientX - r.left - s / 2 + 'px', top: e.clientY - r.top - s / 2 + 'px' } });
    b.append(span); setTimeout(() => span.remove(), 650);
  });

  // ---- Giao diện: màu nhấn, sáng/tối, tham số biểu đồ (từ /quan-tri/object) ----
  const ui = { theme: 'auto', chartAnimation: true, animationMs: 1100, easing: 'easeOutQuart', curve: 0.4, pageSize: 20 };
  const themeListeners = new Set();
  function inkFor(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#241406' : '#ffffff';
  }
  function setAccent(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return;
    document.documentElement.style.setProperty('--brand', hex);
    document.documentElement.style.setProperty('--brand-ink', inkFor(hex));
    const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = '#24150d';
  }
  const savedTheme = () => { try { return localStorage.getItem('qt-theme') || ''; } catch { return ''; } };
  function effectiveTheme() {
    const t = savedTheme() || ui.theme;
    return t === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;
  }
  function applyTheme(animate) {
    const t = effectiveTheme();
    if (document.documentElement.getAttribute('data-bs-theme') === t) return;
    const go = () => { document.documentElement.setAttribute('data-bs-theme', t); chartDefaults(); themeListeners.forEach(fn => fn(t)); };
    if (animate && document.startViewTransition && !reduced()) document.startViewTransition(go); else go();
  }
  function toggleTheme() {
    const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('qt-theme', next); } catch { /* không lưu được thì thôi */ }
    applyTheme(true);
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(true));
  function setUi(v) { Object.assign(ui, v || {}); applyTheme(false); chartDefaults(); }

  // ---- Biểu đồ (Chart.js) ----
  const charts = new Set();
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  function chartDefaults() {
    if (!window.Chart) return;
    const C = window.Chart, dark = effectiveTheme() === 'dark';
    C.defaults.font.family = '"Be Vietnam Pro", system-ui, sans-serif';
    C.defaults.font.size = 12;
    C.defaults.color = dark ? '#b6a08a' : '#7b6553';
    C.defaults.borderColor = dark ? 'rgba(255,255,255,.07)' : 'rgba(60,35,20,.08)';
    C.defaults.animation.duration = ui.chartAnimation && !reduced() ? ui.animationMs : 0;
    C.defaults.animation.easing = ui.easing;
    C.defaults.elements.line.tension = ui.curve;
    C.defaults.elements.line.borderWidth = 2.5;
    C.defaults.elements.point.radius = 0;
    C.defaults.elements.point.hoverRadius = 6;
    C.defaults.elements.point.hitRadius = 14;
    C.defaults.elements.bar.borderRadius = 8;
    C.defaults.plugins.legend.labels.usePointStyle = true;
    C.defaults.plugins.legend.labels.boxWidth = 8;
    C.defaults.plugins.legend.labels.boxHeight = 8;
    Object.assign(C.defaults.plugins.tooltip, { backgroundColor: '#24150d', titleColor: '#fff', bodyColor: '#f3e7d6', padding: 12, cornerRadius: 12, boxPadding: 6, usePointStyle: true });
    C.defaults.plugins.tooltip.titleFont = { weight: '700' };
    C.defaults.maintainAspectRatio = false;
    C.defaults.interaction.mode = 'index';
    C.defaults.interaction.intersect = false;
  }
  const alpha = (hex, a) => { const n = parseInt(String(hex).slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
  // Nền chuyển màu theo chiều dọc cho vùng dưới đường
  const fade = color => ctx => {
    const { chart } = ctx, a = chart.chartArea; if (!a) return alpha(color, 0.15);
    const g = chart.ctx.createLinearGradient(0, a.top, 0, a.bottom);
    g.addColorStop(0, alpha(color, 0.35)); g.addColorStop(1, alpha(color, 0));
    return g;
  };
  const barFade = color => ctx => {
    const { chart } = ctx, a = chart.chartArea; if (!a) return color;
    const g = chart.ctx.createLinearGradient(0, a.bottom, 0, a.top);
    g.addColorStop(0, alpha(color, 0.55)); g.addColorStop(1, color);
    return g;
  };
  // Đường "mọc" lên từ trục 0, từng điểm nối tiếp nhau
  const riseAnim = () => ({
    y: {
      from: ctx => (ctx.chart.scales.y ? ctx.chart.scales.y.getPixelForValue(0) : 0),
      delay: ctx => (ctx.type === 'data' && ctx.mode === 'default' && ui.chartAnimation ? ctx.dataIndex * Math.min(60, ui.animationMs / 18) + ctx.datasetIndex * 120 : 0),
    },
  });
  // Chữ ở giữa biểu đồ vòng
  const centerText = {
    id: 'centerText',
    afterDraw(chart, _args, opts) {
      if (!opts || opts.value === undefined) return;
      const { ctx } = chart, m = chart.getDatasetMeta(0).data[0]; if (!m) return;
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = css('--bs-body-color') || '#222'; ctx.font = '800 28px "Be Vietnam Pro", sans-serif';
      ctx.fillText(String(opts.value), m.x, m.y - 8);
      ctx.fillStyle = window.Chart.defaults.color; ctx.font = '500 12px "Be Vietnam Pro", sans-serif';
      ctx.fillText(opts.label || '', m.x, m.y + 16);
      ctx.restore();
    },
  };
  function chart(canvas, config) {
    if (!window.Chart) { canvas.replaceWith(h('div', { class: 'empty' }, icon('bar-chart'), 'Không tải được thư viện biểu đồ.')); return null; }
    chartDefaults();
    const old = window.Chart.getChart(canvas); if (old) old.destroy();
    const c = new window.Chart(canvas, { ...config, plugins: [...(config.plugins || []), centerText] });
    charts.add(c);
    return c;
  }
  function destroyCharts() { for (const c of charts) c.destroy(); charts.clear(); }
  function sparkline(canvas, data, color) {
    return chart(canvas, {
      type: 'line',
      data: { labels: data.map((_, i) => i), datasets: [{ data, borderColor: color, backgroundColor: fade(color), fill: true, borderWidth: 2 }] },
      options: { plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: { display: false }, y: { display: false, beginAtZero: true } }, animations: riseAnim(), events: [] },
    });
  }

  // ---- Đăng nhập ----
  let ready = null;
  function showLogin() {
    const app = $('app'); if (app) app.classList.add('d-none');
    let box = $('login');
    if (!box) {
      const err = h('p', { class: 'text-danger small mb-0 mt-2', role: 'alert', id: 'loginErr' });
      const user = h('input', { id: 'lUser', class: 'form-control', name: 'username', autocomplete: 'username', maxlength: '20', required: true });
      const pass = h('input', { id: 'lPass', class: 'form-control', type: 'password', name: 'password', autocomplete: 'current-password', maxlength: '200', required: true });
      const key = h('input', { id: 'lKey', class: 'form-control', type: 'password', autocomplete: 'off', maxlength: '200', placeholder: 'Khoá quản trị' });
      const go = async body => {
        err.textContent = '';
        try { const r = await api('login', body); pass.value = ''; key.value = ''; box.classList.add('d-none'); await start(r.user); }
        catch (e) { err.textContent = e.message; }
      };
      box = h('main', { id: 'login', class: 'login-screen' },
        h('form', { class: 'card login-card shadow-lg', autocomplete: 'on', onsubmit: e => { e.preventDefault(); go({ user: user.value, pass: pass.value }); } },
          h('div', { class: 'card-body p-4 p-md-5' },
            h('div', { class: 'd-flex align-items-center gap-3 mb-4' }, h('span', { class: 'logo' }, '448'), h('div', {}, h('b', { class: 'd-block fs-5' }, 'Cafe 448'), h('small', { class: 'text-body-secondary' }, 'Trang quản trị'))),
            h('div', { class: 'mb-3' }, h('label', { class: 'form-label', for: 'lUser' }, 'Tên đăng nhập'), user),
            h('div', { class: 'mb-3' }, h('label', { class: 'form-label', for: 'lPass' }, 'Mật khẩu'), pass),
            h('button', { class: 'btn btn-brand w-100', type: 'submit' }, icon('box-arrow-in-right', 'me-2'), 'Đăng nhập'),
            h('details', { class: 'mt-3' }, h('summary', { class: 'small text-body-secondary' }, 'Dùng khoá quản trị (ADMIN_KEY)'),
              h('div', { class: 'd-flex gap-2 mt-2' }, key, h('button', { class: 'btn btn-soft', type: 'button', onclick: () => go({ key: key.value }) }, 'Vào'))),
            err,
            h('p', { class: 'small text-body-secondary mt-3 mb-0' }, 'Chỉ tài khoản có tên trong biến ADMIN_USERS trên máy chủ mới vào được.'))));
      document.body.prepend(box);
    }
    box.classList.remove('d-none');
    setTimeout(() => $('lUser') && $('lUser').focus(), 50);
  }
  async function start(user) {
    const fonts = fontsReady(); // vào bằng form đăng nhập cũng chờ phông như khi mở trang lúc đã đăng nhập
    let me = { user };
    try { me = await api('me'); } catch { /* dùng mặc định */ }
    if (me.brand) setAccent(me.brand.accent);
    setUi(me.ui);
    const l = $('login'); if (l) l.classList.add('d-none');
    const app = $('app'); if (app) app.classList.remove('d-none');
    await fonts;
    if (ready) await ready(me);
  }
  // Chart.js đo chữ lúc vẽ: chờ phông Be Vietnam Pro (tối đa 1,5 giây) để chú thích không bị lệch hay mất
  const fontsReady = () => (document.fonts && document.fonts.load
    ? Promise.race([Promise.all(['400 12px', '600 12px', '700 12px', '800 28px'].map(f => document.fonts.load(`${f} "Be Vietnam Pro"`))).catch(() => {}), new Promise(r => setTimeout(r, 1500))])
    : Promise.resolve());
  async function boot(onReady) {
    ready = onReady;
    applyTheme(false);
    const fonts = fontsReady();
    let me;
    try { me = await api('me'); } catch { showLogin(); return; }
    if (me.brand) setAccent(me.brand.accent);
    setUi(me.ui);
    $('app').classList.remove('d-none');
    await fonts;
    await onReady(me);
  }
  async function logout() { try { await api('logout', {}); } catch { /* bỏ qua */ } location.reload(); }

  window.QT = {
    $, h, icon, api, qs, toast, confirmBox, countUp, reduced, num, compact, vnd, dmy, dm, ago, localDay, LABEL, PLAT, platTag, badge, uploadFile, topicName,
    ui, setUi, setAccent, applyTheme, toggleTheme, effectiveTheme, onTheme: fn => themeListeners.add(fn),
    chart, destroyCharts, sparkline, fade, barFade, alpha, riseAnim, chartDefaults, css,
    boot, logout, showLogin, setUnauthorized: fn => { onUnauthorized = fn; },
  };
})();
