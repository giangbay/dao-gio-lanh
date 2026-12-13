'use strict';
// Giao diện trong game: bật skin neon, gộp thanh công cụ vào nút burger, HUD thu gọn, mọi popup kéo di chuyển được.
(() => {
  const $ = id => document.getElementById(id);
  document.addEventListener('game:ready', () => {
    document.body.classList.add('ingame');
    const tb = $('toolbar'); if (!tb || $('menuBtn')) return;
    // nút burger
    const mb = document.createElement('button'); mb.id = 'menuBtn'; mb.className = 'btn'; mb.setAttribute('aria-label', 'Menu'); mb.title = 'Menu';
    mb.innerHTML = '<span class="burger" aria-hidden="true"><i></i><i></i><i></i></span>'; tb.prepend(mb);
    // nhãn chữ cho mỗi nút (lấy từ title) để danh sách dễ hiểu
    const label = () => tb.querySelectorAll('.btn-tool, #musicBtn').forEach(b => {
      if (b.querySelector('.tl')) return;
      const t = b.dataset.label || (b.id === 'musicBtn' ? 'Nhạc' : (b.getAttribute('title') || b.getAttribute('aria-label') || '').replace(/\s*[·(—:].*$/, '').trim()); if (!t) return;
      const s = document.createElement('span'); s.className = 'tl'; s.textContent = t; b.appendChild(s);
    });
    label(); setTimeout(label, 1500); // nút nhạc được thêm muộn
    const setOpen = o => { tb.classList.toggle('open', o); mb.classList.toggle('open', o); if (o) { label(); const lo = $('btnLogout'); if (lo && lo !== tb.lastElementChild) tb.appendChild(lo); } };
    mb.addEventListener('click', e => { e.stopPropagation(); setOpen(!tb.classList.contains('open')); });
    tb.addEventListener('click', e => { if (e.target.closest('.btn-tool, #musicBtn') && !e.target.closest('#menuBtn')) setTimeout(() => setOpen(false), 120); });
    document.addEventListener('pointerdown', e => { if (tb.classList.contains('open') && !e.target.closest('#toolbar')) setOpen(false); });
    // dấu chấm tin nhắn mới của điện thoại hiện cả trên burger
    const bd = $('phBadge'); if (bd) new MutationObserver(() => { const n = bd.textContent; let c = mb.querySelector('.ph-badge'); if (bd.classList.contains('hidden')) { if (c) c.remove(); return; } if (!c) { c = document.createElement('span'); c.className = 'ph-badge'; mb.appendChild(c); } c.textContent = n; }).observe(bd, { attributes: true, childList: true, characterData: true, subtree: true });
    // HUD: chạm để mở rộng / thu gọn
    $('hud').addEventListener('click', () => $('hud').classList.toggle('expanded'));
  });

  // ---- kéo di chuyển popup ----
  const POP = '.panel, #dialog, #phone, #buildPanel, #chat';
  const HEAD = '.card-header, .cm-head, .ph-status, .ph-head, #buildPanel, #chatHead';
  let drag = null;
  document.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('button, input, textarea, a, select, .btn-close')) return;
    const head = e.target.closest(HEAD); if (!head) return;
    const el = head.closest(POP) || (head.matches('#buildPanel') ? head : null); if (!el) return;
    const r = el.getBoundingClientRect();
    drag = { el, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height, id: e.pointerId, moved: false, x0: e.clientX, y0: e.clientY };
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return;
    if (!drag.moved) { drag.moved = true; drag.el.classList.add('dragging'); const s = drag.el.style; s.transform = 'none'; s.right = 'auto'; s.bottom = 'auto'; s.inset = 'auto'; s.margin = '0'; }
    const s = drag.el.style, m = 6;
    s.left = Math.max(m - drag.w + 60, Math.min(innerWidth - 60, e.clientX - drag.dx)) + 'px';
    s.top = Math.max(m, Math.min(innerHeight - 40, e.clientY - drag.dy)) + 'px';
    e.preventDefault();
  }, { passive: false });
  const end = e => { if (drag && e.pointerId === drag.id) { drag.el.classList.remove('dragging'); drag = null; } };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  // ---- mỗi lúc chỉ một cửa sổ: mở cửa sổ mới thì đóng cửa sổ đang mở, tránh popup đè lên nhau ----
  const MODALS = ['dialog', 'shop', 'farmShop', 'cafeMenu', 'phone', 'profile', 'help', 'bag', 'logoutBox', 'buildPanel'];
  const syncModal = () => document.body.classList.toggle('modal-open', MODALS.some(id => { const el = $(id); return el && !el.classList.contains('hidden'); }));
  const watch = () => MODALS.forEach(id => {
    const el = $(id); if (!el || el._mw) return; el._mw = true;
    let was = !el.classList.contains('hidden');
    new MutationObserver(() => {
      const open = !el.classList.contains('hidden');
      if (open && !was) {
        for (const o of MODALS) { const x = $(o); if (x && x !== el && !x.classList.contains('hidden')) { if (o === 'phone' && typeof closePhone === 'function') closePhone(); else x.classList.add('hidden'); } }
        const s = el.style; if (s.left || s.top) { s.left = s.top = s.transform = s.right = s.bottom = s.inset = s.margin = ''; } // mở lại ở vị trí mặc định
      }
      was = open; syncModal();
    }).observe(el, { attributes: true, attributeFilter: ['class'] });
  });
  watch(); document.addEventListener('game:ready', () => { watch(); setTimeout(watch, 1500); });
  // gợi ý rê chuột tự tắt (màn hình cảm ứng không có "rê")
  const tip = $('tip'); if (tip) new MutationObserver(() => { if (tip.classList.contains('show')) { clearTimeout(tip._t); tip._t = setTimeout(() => tip.classList.remove('show'), 3500); } }).observe(tip, { attributes: true, attributeFilter: ['class'] });
})();
