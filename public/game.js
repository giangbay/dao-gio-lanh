'use strict';
// =============================================================
//  Đảo Gió Lành - client
// =============================================================
const TS = 32;
const T = { WATER: 0, SAND: 1, GRASS: 2, TREE: 3, STUMP: 4, ROCK: 5, ROAD: 6, PLAZA: 7, WALL: 8, DOOR: 9, FLOWER: 10, BRIDGE: 11, MUSHROOM: 12, BUSH: 13, SHELL: 14 };
const SOLID = new Set([T.WATER, T.TREE, T.ROCK, T.WALL, T.DOOR, T.BUSH]);
const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const $ = id => document.getElementById(id);
const cv = $('game'), ctx = cv.getContext('2d');
const mini = $('minimap'), mctx = mini.getContext('2d');
const dark = document.createElement('canvas'), dctx = dark.getContext('2d');

let ws, myId = null, W = 0, H = 0, map = null, houses = [], lamps = [], ITEMS = {}, HATS = {}, SPEED = 5;
let dayMs = 600000, start = 0, clockSkew = 0;
const me = { x: 0, y: 0, dir: 'down', moving: false, anim: 0 };
const ents = {};   // id -> {x,y,tx,ty,dir,moving,anim,npc}
const info = {};   // id -> {name, look, bio, status, role}
const bubbles = {}; // id -> {text, until, k}
const fx = [];
let inv = { gold: 0, inv: {}, hats: ['none'], hat: 'none' };
let showMini = true;
let miniBase = null;

// ---------------- Tiện ích ----------------
function hash(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const tileAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? T.WATER : map[y * W + x];
function walkableBox(x, y) {
  const pts = [[x - 0.3, y - 0.3], [x + 0.3, y - 0.3], [x - 0.3, y - 0.02], [x + 0.3, y - 0.02]];
  for (const [px, py] of pts) if (SOLID.has(tileAt(Math.floor(px), Math.floor(py)))) return false;
  return true;
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const now = () => Date.now() + clockSkew;
// Hiển thị tiểu sử an toàn: dựng lại DOM chỉ với các thẻ định dạng cho phép, bỏ mọi thuộc tính.
// Server đã lọc sẵn; đây là lớp bảo vệ thứ hai phòng khi dữ liệu lưu cũ hoặc server bị sửa sai.
const BIO_ALLOWED = new Set(['P', 'STRONG', 'EM', 'B', 'I', 'U', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'BR']);
function renderSafeHtml(target, html) {
  target.replaceChildren();
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html'); // DOMParser không chạy script
  const copy = (from, to, depth) => {
    for (const n of from.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) to.appendChild(document.createTextNode(n.nodeValue));
      else if (n.nodeType === Node.ELEMENT_NODE && depth < 8) {
        if (BIO_ALLOWED.has(n.tagName)) copy(n, to.appendChild(document.createElement(n.tagName)), depth + 1);
        else copy(n, to, depth + 1); // thẻ lạ: bỏ thẻ, giữ chữ bên trong
      }
    }
  };
  copy(doc.body, target, 0);
}
function readJSON(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
function dayPhase() { return (((now() - start) / dayMs) + 0.3) % 1; } // 0 = nửa đêm, 0.5 = trưa

// ---------------- Màn hình tạo nhân vật ----------------
const pv = $('preview').getContext('2d');
function lookFromForm() { return { skin: $('skin').value, hair: $('hair').value, shirt: $('shirt').value, pants: $('pants').value, hat: 'none' }; }
let pvT = 0;
function drawPreview() {
  pvT += 0.016;
  pv.clearRect(0, 0, 128, 160);
  const dirs = ['down', 'right', 'up', 'left'];
  drawChar(pv, 64, 138, lookFromForm(), dirs[Math.floor(pvT / 1.5) % 4], pvT, true, 2.4);
  if (!myId) requestAnimationFrame(drawPreview);
}
(function initLogin() {
  const saved = readJSON('rpg_profile');
  if (saved) {
    $('name').value = saved.name || ''; $('bio').value = saved.bio || '';
    for (const k of ['skin', 'hair', 'shirt', 'pants']) if (saved.look && saved.look[k]) $(k).value = saved.look[k];
    $('play').innerHTML = '<i class="bi bi-play-fill me-2"></i>Tiếp tục cuộc phiêu lưu';
  } else $('newChar').classList.add('hidden');
  drawPreview();
  $('play').onclick = connect;
  $('name').onkeydown = e => { if (e.key === 'Enter') connect(); };
  $('newChar').onclick = () => { localStorage.removeItem('rpg_token'); localStorage.removeItem('rpg_profile'); location.reload(); };
})();

function connect() {
  const name = $('name').value.trim();
  if (name.length < 2) { $('loginErr').textContent = 'Hãy đặt tên nhân vật (ít nhất 2 ký tự).'; return; }
  const profile = { name, bio: window.bioEditor ? window.bioEditor.getData() : $('bio').value, look: lookFromForm() };
  if (profile.bio.length > 3000) { $('loginErr').textContent = 'Tiểu sử quá dài, hãy rút gọn bớt.'; return; }
  $('play').disabled = true; $('loginErr').textContent = 'Đang kết nối...';
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', token: localStorage.getItem('rpg_token'), ...profile }));
  ws.onmessage = e => onMessage(JSON.parse(e.data), profile);
  ws.onclose = () => {
    if (leaving) return;
    if (!myId) { $('play').disabled = false; if ($('loginErr').textContent === 'Đang kết nối...') $('loginErr').textContent = 'Không kết nối được máy chủ.'; return; }
    addChat({ k: 'sys', text: 'Mất kết nối với máy chủ. Tải lại trang để vào lại.' });
  };
}
const net = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };

// ---------------- Xử lý tin nhắn ----------------
function onMessage(m, profile) {
  switch (m.t) {
    case 'err': $('loginErr').textContent = String(m.text || 'Có lỗi xảy ra.'); $('play').disabled = false; ws.close(); break;
    case 'welcome': {
      myId = m.id; W = m.w; H = m.h; houses = m.houses; lamps = m.lamps; ITEMS = m.items; HATS = m.hats; SPEED = m.speed;
      dayMs = m.dayMs; start = m.start; clockSkew = m.serverTime - Date.now();
      map = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) map[i] = m.map.charCodeAt(i) - 65;
      me.x = m.me.x; me.y = m.me.y;
      for (const p of m.players) info[p.id] = p;
      for (const n of m.npcs) { info[n.id] = { ...n, npc: true, bio: n.role }; }
      localStorage.setItem('rpg_token', m.token);
      localStorage.setItem('rpg_profile', JSON.stringify(profile));
      $('login').classList.add('hidden');
      for (const id of ['hud', 'chat', 'minimap', 'toolbar']) $(id).classList.remove('hidden');
      if (matchMedia('(pointer: coarse)').matches) { $('stick').classList.remove('hidden'); $('padAct').classList.remove('hidden'); document.body.classList.add('touch'); }
      $('hudName').textContent = profile.name;
      buildMinimap();
      addChat({ k: 'sys', text: 'Chào mừng đến Đảo Gió Lành! Nhấn H để xem hướng dẫn. Hãy ghé Bà Tư ở quảng trường nhé.' });
      if (location.hash !== '#play') history.replaceState(null, '', '#play');
      requestAnimationFrame(loop);
      document.dispatchEvent(new CustomEvent('game:ready', { detail: { id: myId } }));
      break;
    }
    case 's': {
      const seen = new Set();
      for (const [id, x, y, dir, mv] of m.p.concat(m.n)) {
        seen.add(id);
        if (id === myId) continue;
        const e = ents[id] || (ents[id] = { x, y, anim: 0, npc: id[0] === 'n' });
        e.tx = x; e.ty = y; e.dir = dir; e.moving = !!mv;
      }
      // "r_..." là người chơi từ nơi khác (VD: phòng chung của bản chơi thử), không do server này quản lý
      for (const id in ents) if (!seen.has(id) && !id.startsWith('r_')) delete ents[id];
      break;
    }
    case 'pjoin': case 'pinfo': info[m.p.id] = m.p; break;
    case 'pleave': delete ents[m.id]; delete info[m.id]; break;
    case 'correct': me.x = m.x; me.y = m.y; break;
    case 'tile': map[m.y * W + m.x] = m.v; paintMiniTile(m.x, m.y); break;
    case 'inv': inv = m; updateHud(); if (!$('shop').classList.contains('hidden')) renderShop(); break;
    case 'chat': addChat(m); break;
    case 'dialog': openDialog(m); break;
    case 'fx': fx.push({ x: m.x + 0.5, y: m.y + 0.5, k: m.k, t: 0, i: m.i }); break;
  }
}

function addChat(m) {
  const log = $('log');
  const div = document.createElement('div');
  div.className = 'k-' + m.k;
  const n = esc(m.name || ''), t = esc(m.text);
  div.innerHTML = {
    say: `<b>${n}</b>: ${t}`, me: `* ${n} ${t} *`, shout: `${n} hét lên: ${t}!`,
    whisper: `${n} thì thầm: ${t}`, ooc: `[OOC] ${n}: ${t}`, pm: `[Riêng] ${n}: ${t}`,
    roll: `🎲 ${n} ${t}`, sys: t,
  }[m.k] || t;
  log.appendChild(div);
  while (log.children.length > 120) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
  if (m.from && ['say', 'me', 'shout', 'whisper', 'roll'].includes(m.k)) {
    const txt = m.k === 'me' ? `*${m.text}*` : m.k === 'roll' ? '🎲 ' + m.text.split(': ')[1] : m.text;
    bubbles[m.from] = { text: txt, k: m.k, until: Date.now() + 4000 + txt.length * 60 };
  }
  document.dispatchEvent(new CustomEvent('game:chat', { detail: m }));
}

function updateHud() {
  $('hudGold').textContent = inv.gold;
  const it = k => Object.prototype.hasOwnProperty.call(ITEMS, k) ? ITEMS[k] : null;
  const chips = Object.entries(inv.inv).filter(([, v]) => v > 0).map(([k, v]) => `<span class="chip" title="${esc(it(k) ? it(k).name : k)}">${esc(it(k) ? it(k).icon : '📦')} ${esc(v)}</span>`).join('');
  $('hudInv').innerHTML = chips || '<span class="text-body-secondary">Túi trống</span>';
}

// ---------------- Hội thoại / cửa hàng / hồ sơ ----------------
function openDialog(m) {
  $('dlgName').textContent = m.name; $('dlgText').textContent = m.text;
  $('dlgShop').classList.toggle('hidden', !m.shop);
  $('dialog').classList.remove('hidden');
}
$('dlgClose').onclick = () => $('dialog').classList.add('hidden');
$('dlgShop').onclick = () => { $('dialog').classList.add('hidden'); renderShop(); $('shop').classList.remove('hidden'); };
document.querySelectorAll('.panel .close').forEach(b => b.onclick = () => b.closest('.panel').classList.add('hidden'));

function renderShop() {
  $('shopSell').innerHTML = Object.entries(ITEMS).map(([k, it]) => {
    const have = inv.inv[k] || 0;
    return `<div class="list-group-item d-flex align-items-center gap-2"><span class="flex-grow-1">${esc(it.icon)} ${esc(it.name)} <span class="badge text-bg-secondary">${esc(have)}</span> <small class="text-body-secondary">${esc(it.price)} 🪙/cái</small></span>
      <button class="btn btn-sm btn-outline-warning" data-sell="${esc(k)}" data-q="1" ${have ? '' : 'disabled'}>Bán 1</button>
      <button class="btn btn-sm btn-gold" data-sell="${esc(k)}" data-q="${esc(have)}" ${have ? '' : 'disabled'}>Bán hết</button></div>`;
  }).join('');
  $('shopHats').innerHTML = Object.entries(HATS).map(([k, h]) => {
    const owned = inv.hats.includes(k), worn = inv.hat === k;
    const label = worn ? 'Đang đội' : owned ? 'Đội' : `Mua ${esc(h.price)} 🪙`;
    return `<div class="list-group-item d-flex align-items-center gap-2"><span class="flex-grow-1">${esc(h.name)}</span><button class="btn btn-sm ${worn ? 'btn-success' : owned ? 'btn-outline-light' : 'btn-gold'}" data-hat="${esc(k)}" ${worn || (!owned && inv.gold < h.price) ? 'disabled' : ''}>${label}</button></div>`;
  }).join('');
}
$('shop').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sell) net({ t: 'sell', item: b.dataset.sell, qty: Math.max(1, parseInt(b.dataset.q, 10) || 1) });
  if (b.dataset.hat) net({ t: 'buyhat', hat: b.dataset.hat });
};

function openProfile(id) {
  const p = info[id]; if (!p) return;
  $('pfName').textContent = p.npc ? `${p.name} (NPC)` : p.name;
  $('pfStatus').textContent = p.npc ? p.role : (p.status ? `“${p.status}”` : '');
  if (p.npc) $('pfBio').textContent = 'Cư dân của Đảo Gió Lành. Hãy lại gần và nhấn E để trò chuyện.';
  else if (p.bio) renderSafeHtml($('pfBio'), p.bio);
  else $('pfBio').replaceChildren(Object.assign(document.createElement('i'), { textContent: 'Nhân vật này chưa viết tiểu sử.' }));
  $('profile').classList.remove('hidden');
}

// ---------------- Input ----------------
const keys = {};
const chatInput = $('chatInput');
addEventListener('keydown', e => {
  if (!myId) return;
  if (document.activeElement === chatInput) {
    if (e.key === 'Enter') {
      const v = chatInput.value.trim();
      if (v === '/help') $('help').classList.remove('hidden');
      else if (v) net({ t: 'chat', text: v });
      chatInput.value = ''; chatInput.blur();
    } else if (e.key === 'Escape') chatInput.blur();
    return;
  }
  const k = e.key.toLowerCase();
  if (e.key === 'Enter') { e.preventDefault(); chatInput.focus(); return; }
  if (e.key === 'Escape') { document.querySelectorAll('.panel, #dialog').forEach(p => p.classList.add('hidden')); return; }
  if (k === 'e' || k === ' ') { e.preventDefault(); interact(); return; }
  if (k === 'h') { $('help').classList.toggle('hidden'); return; }
  if (k === 'm') { toggleMini(); return; }
  if (k === '/') { e.preventDefault(); chatInput.focus(); chatInput.value = '/'; return; }
  keys[k] = true;
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
chatInput.addEventListener('focus', () => { for (const k in keys) keys[k] = false; });

let cam = { x: 0, y: 0 };
function toggleMini() { showMini = !showMini; mini.classList.toggle('hidden', !showMini); }
cv.addEventListener('click', e => {
  if (!myId) return;
  const wx = (e.clientX / Z + cam.x) / TS, wy = (e.clientY / Z + cam.y) / TS;
  let best = null, bd = 0.9;
  const cands = Object.entries(ents).map(([id, en]) => [id, en.x, en.y]).concat([[myId, me.x, me.y]]);
  for (const [id, x, y] of cands) {
    const d = Math.hypot(x - wx, (y - 0.7) - wy);
    if (d < bd) { bd = d; best = id; }
  }
  if (best) openProfile(best);
});

function interact() {
  let best = null, bd = 2.2;
  for (const id in ents) {
    const en = ents[id];
    if (!en.npc) continue;
    const d = Math.hypot(en.x - me.x, en.y - me.y);
    if (d < bd) { bd = d; best = id; }
  }
  if (best) return net({ t: 'talk', id: best });
  const [dx, dy] = DIRV[me.dir];
  const fx_ = Math.floor(me.x + dx * 0.8), fy_ = Math.floor(me.y - 0.15 + dy * 0.75);
  me.actT = 0.25;
  net({ t: 'act', x: fx_, y: fy_ });
}

// ---------------- Vòng lặp ----------------
let lastT = performance.now(), lastSend = 0, lastSent = '';
function loop(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  update(dt, t);
  render(t / 1000);
  requestAnimationFrame(loop);
}

function update(dt, t) {
  let vx = 0, vy = 0;
  if (keys['a'] || keys['arrowleft']) vx -= 1;
  if (keys['d'] || keys['arrowright']) vx += 1;
  if (keys['w'] || keys['arrowup']) vy -= 1;
  if (keys['s'] || keys['arrowdown']) vy += 1;
  me.moving = !!(vx || vy);
  if (me.moving) {
    const l = Math.hypot(vx, vy); vx /= l; vy /= l;
    const nx = me.x + vx * SPEED * dt, ny = me.y + vy * SPEED * dt;
    if (walkableBox(nx, me.y)) me.x = nx;
    if (walkableBox(me.x, ny)) me.y = ny;
    me.dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'down' : 'up');
    me.anim += dt;
    if (!$('dialog').classList.contains('hidden')) $('dialog').classList.add('hidden');
    if (!$('shop').classList.contains('hidden')) $('shop').classList.add('hidden');
  }
  if (me.actT > 0) me.actT -= dt;
  const state = `${me.x.toFixed(2)},${me.y.toFixed(2)},${me.dir},${me.moving}`;
  if (t - lastSend > 66 && state !== lastSent) {
    lastSend = t; lastSent = state;
    net({ t: 'move', x: me.x, y: me.y, dir: me.dir, moving: me.moving });
  }
  for (const id in ents) {
    const e = ents[id];
    const k = Math.min(1, dt * 10);
    if (Math.hypot(e.tx - e.x, e.ty - e.y) > 4) { e.x = e.tx; e.y = e.ty; }
    e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k;
    if (e.moving) e.anim += dt;
  }
  for (let i = fx.length - 1; i >= 0; i--) if ((fx[i].t += dt) > (fx[i].k === 'pop' ? 1 : 0.6)) fx.splice(i, 1);
}

function nightAmount() {
  const p = dayPhase();
  return Math.max(0, Math.min(1, Math.cos(p * Math.PI * 2) * 1.4 + 0.1));
}

let Z = 1;
function render(time) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  Z = innerWidth < 640 ? 0.8 : 1;                       // màn hình nhỏ: thu nhỏ để thấy rộng hơn
  const vw = Math.ceil(innerWidth / Z), vh = Math.ceil(innerHeight / Z);
  const cw = Math.round(innerWidth * dpr), ch = Math.round(innerHeight * dpr);
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  ctx.setTransform(Z * dpr, 0, 0, Z * dpr, 0, 0);
  cam.x = Math.round(me.x * TS - vw / 2); cam.y = Math.round((me.y - 0.6) * TS - vh / 2);
  ctx.fillStyle = '#6bc0ee'; ctx.fillRect(0, 0, vw, vh);
  const x0 = Math.max(0, Math.floor(cam.x / TS) - 1), y0 = Math.max(0, Math.floor(cam.y / TS) - 1);
  const x1 = Math.min(W - 1, Math.ceil((cam.x + vw) / TS) + 1), y1 = Math.min(H - 1, Math.ceil((cam.y + vh) / TS) + 3);
  const draws = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = map[y * W + x];
    drawGround(x, y, t, time);
    if (t === T.TREE) draws.push([y + 0.9, () => drawTree(x, y, time)]);
    else if (t === T.ROCK) draws.push([y + 0.85, () => drawRock(x, y)]);
    else if (t === T.BUSH) draws.push([y + 0.85, () => drawBush(x, y, time)]);
  }
  for (const h of houses) if (h.x + h.w >= x0 - 2 && h.x <= x1 + 2 && h.y + h.h >= y0 && h.y <= y1 + 2) draws.push([h.y + h.h - 0.05, () => drawHouse(h)]);
  for (const l of lamps) draws.push([l.y, () => drawLamp(l)]);
  for (const id in ents) { const e = ents[id]; draws.push([e.y, () => drawEntity(id, e.x, e.y, e.dir, e.anim, e.moving)]); }
  draws.push([me.y, () => drawEntity(myId, me.x, me.y, me.dir, me.anim, me.moving)]);
  draws.sort((a, b) => a[0] - b[0]);
  for (const d of draws) d[1]();

  // hiệu ứng tương tác
  for (const f of fx) {
    const dur = f.k === 'pop' ? 1 : 0.6, k = f.t / dur, px = f.x * TS - cam.x, py = f.y * TS - cam.y;
    ctx.globalAlpha = Math.min(1, (1 - k) * 1.6);
    if (f.k === 'pop') {
      ctx.font = '800 17px "Nunito", system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round';
      const txt = '+1 ' + (f.i || '✨'), yy = py - 18 - k * 34;
      ctx.strokeText(txt, px, yy); ctx.fillStyle = '#ff5c8a'; ctx.fillText(txt, px, yy);
    } else if (f.k === 'splash') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(px, py, 4 + k * 14, 0, Math.PI * 2); ctx.stroke(); }
    else { for (let i = 0; i < 5; i++) { const a = i * 1.3; star(ctx, px + Math.cos(a) * k * 20, py - 10 + Math.sin(a) * k * 18 - k * 8, 3.4, f.k === 'chop' ? '#ffe9a8' : '#e4ddff'); } }
    ctx.globalAlpha = 1;
  }
  drawPetals(time, vw, vh);

  // ngày / đêm (tím mộng mơ)
  const n = nightAmount();
  if (n > 0.01) {
    if (dark.width !== vw || dark.height !== vh) { dark.width = vw; dark.height = vh; }
    dctx.globalCompositeOperation = 'source-over'; dctx.clearRect(0, 0, vw, vh);
    dctx.fillStyle = `rgba(38,28,92,${0.66 * n})`; dctx.fillRect(0, 0, vw, vh);
    dctx.globalCompositeOperation = 'destination-out';
    const light = (x, y, r) => {
      const px = x * TS - cam.x, py = y * TS - cam.y;
      const g = dctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = g; dctx.fillRect(px - r, py - r, r * 2, r * 2);
    };
    light(me.x, me.y - 0.6, 150);
    for (const id in ents) light(ents[id].x, ents[id].y - 0.6, 90);
    for (const l of lamps) light(l.x, l.y - 1, 260);
    for (const h of houses) for (const wx of [1, 4]) light(h.x + wx + 0.5, h.y + h.h * 0.35 + 0.8, 70);
    dctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(dark, 0, 0);
  }

  // bong bóng chat (trên lớp tối)
  for (const id in ents) drawBubble(id, ents[id].x, ents[id].y);
  drawBubble(myId, me.x, me.y);

  // gợi ý tương tác
  let near = null;
  for (const id in ents) if (ents[id].npc && Math.hypot(ents[id].x - me.x, ents[id].y - me.y) < 2.2) near = id;
  if (near) {
    ctx.font = '800 13px "Nunito", system-ui'; ctx.textAlign = 'center';
    const txt = `💬 Nói chuyện với ${info[near].name}`, tw = ctx.measureText(txt).width + 22, yy = vh - 150 - (matchMedia('(pointer: coarse)').matches ? 40 : -30);
    ctx.beginPath(); ctx.roundRect(vw / 2 - tw / 2, yy, tw, 28, 14); ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#ffb3c9'; ctx.stroke();
    ctx.fillStyle = '#c2255c'; ctx.fillText(txt, vw / 2, yy + 19);
  }

  // đồng hồ
  const hours = dayPhase() * 24;
  $('hudClock').textContent = `${String(Math.floor(hours)).padStart(2, '0')}:${String(Math.floor((hours % 1) * 60)).padStart(2, '0')} ${hours >= 6 && hours < 18 ? '☀️' : '🌙'}`;
  if (showMini) drawMinimap();
}

// ---------------- Bản đồ nhỏ ----------------
const MINI_COL = ['#6bc0ee', '#fbebb8', '#a6e07f', '#4fb36a', '#b57a4a', '#b5aedc', '#f0d3a8', '#f0dcd9', '#ff8fb1', '#c58a5a', '#ffb3c9', '#d9a066', '#ff6b81', '#2f9e5a', '#ffc9dc'];
function buildMinimap() {
  miniBase = document.createElement('canvas'); miniBase.width = W; miniBase.height = H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) paintMiniTile(x, y);
}
function paintMiniTile(x, y) {
  if (!miniBase) return;
  const g = miniBase.getContext('2d');
  g.fillStyle = MINI_COL[map[y * W + x]]; g.fillRect(x, y, 1, 1);
}
function drawMinimap() {
  mctx.imageSmoothingEnabled = false;
  mctx.drawImage(miniBase, 0, 0, 160, 160);
  const s = 160 / W;
  for (const id in ents) { const e = ents[id]; mctx.fillStyle = e.npc ? '#9fe0ff' : '#fff'; mctx.fillRect(e.x * s - 1.5, e.y * s - 1.5, 3, 3); }
  mctx.fillStyle = '#ff3b3b'; mctx.fillRect(me.x * s - 2, me.y * s - 2, 4, 4);
}

// ---------------- Điều khiển cảm ứng ----------------
// Cần điều khiển ảo (joystick) cho điện thoại
const stick = $('stick'), knob = $('knob'); let stickId = null;
function stickMove(e) {
  const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy; const max = r.width / 2 - 20, d = Math.hypot(dx, dy);
  if (d > max) { dx *= max / d; dy *= max / d; }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  const th = 14; keys['a'] = dx < -th; keys['d'] = dx > th; keys['w'] = dy < -th; keys['s'] = dy > th;
}
function stickEnd() { stickId = null; knob.style.transform = ''; for (const k of 'wasd') keys[k] = false; }
stick.addEventListener('pointerdown', e => { e.preventDefault(); stickId = e.pointerId; stick.setPointerCapture(stickId); stickMove(e); });
stick.addEventListener('pointermove', e => { if (e.pointerId === stickId) stickMove(e); });
for (const ev of ['pointerup', 'pointercancel']) stick.addEventListener(ev, e => { if (e.pointerId === stickId) stickEnd(); });
$('btnHelp').addEventListener('click', () => $('help').classList.toggle('hidden'));

// ---------------- Trang giới thiệu, điều hướng và đăng xuất ----------------
// #home (mặc định): website tĩnh giới thiệu game · #play: tạo nhân vật / vào game
let leaving = false;
function route() {
  if (leaving) return;
  const play = location.hash === '#play';
  if (myId && !play) { // đang chơi mà bấm "quay lại": hỏi trước khi rời thế giới
    history.replaceState(null, '', '#play');
    $('logoutBox').classList.remove('hidden');
    return;
  }
  $('home').classList.toggle('hidden', play);
  if (!myId) $('login').classList.toggle('hidden', !play);
  if (!play) { $('home').scrollTop = 0; startHeroArt(); }
}
function goPlay() { location.hash = 'play'; }
document.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', goPlay));
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
  const el = document.getElementById(b.dataset.go);
  if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}));
$('backHome').addEventListener('click', () => { location.hash = 'home'; });
$('btnLogout').addEventListener('click', () => $('logoutBox').classList.remove('hidden'));
$('btnLogoutYes').addEventListener('click', logout);
function logout() {
  leaving = true;
  document.dispatchEvent(new CustomEvent('game:logout'));
  try { if (ws) ws.close(1000, 'logout'); } catch { /* đã đóng */ }
  if (window.__worldFlush) window.__worldFlush(); // bản chơi thử: lưu thế giới trong trình duyệt trước khi tải lại
  // Tải lại trang để xóa sạch trạng thái game, rồi mở trang giới thiệu
  history.replaceState(null, '', '#home');
  location.reload();
}
addEventListener('hashchange', route);

// Tranh minh họa ở trang giới thiệu: vài nhân vật chibi vẫy tay trên bãi cỏ
const HERO_CAST = [
  { look: { skin: '#f6cfae', hair: '#7a4a3a', shirt: '#ff8fb1', pants: '#6f7bd6', hat: 'cat' }, x: 0.24, y: 0.72, dir: 'right' },
  { look: { skin: '#e8b98f', hair: '#2b2b3a', shirt: '#5cc8b8', pants: '#3b4a7a', hat: 'straw' }, x: 0.5, y: 0.6, dir: 'down' },
  { look: { skin: '#ffe0cc', hair: '#fff3e0', shirt: '#c6b3ff', pants: '#8a6fd1', hat: 'bunny' }, x: 0.76, y: 0.74, dir: 'left' },
];
let heroRaf = 0;
function startHeroArt() {
  if (heroRaf) return;
  const c = $('heroArt'), g = c.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frame = t => {
    heroRaf = 0;
    if ($('home').classList.contains('hidden')) return;
    const r = c.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
    const w = c.width, h = c.height, time = still ? 0 : t / 1000;
    const sky = g.createLinearGradient(0, 0, 0, h * 0.45);
    sky.addColorStop(0, '#9fdcff'); sky.addColorStop(1, '#dff3ff');
    g.fillStyle = sky; g.fillRect(0, 0, w, h * 0.45);
    g.fillStyle = '#6bc0ee'; g.fillRect(0, h * 0.36, w, h * 0.1);
    g.fillStyle = '#fbebb8'; g.fillRect(0, h * 0.44, w, h * 0.05);
    g.fillStyle = '#a6e07f'; g.fillRect(0, h * 0.48, w, h);
    for (let i = 0; i < 26; i++) { // hoa trên cỏ
      const fx_ = ((i * 97) % 100) / 100 * w, fy_ = h * (0.52 + ((i * 53) % 46) / 100);
      g.fillStyle = ['#ff8fb1', '#fff', '#ffd84d', '#c6b3ff'][i % 4];
      g.beginPath(); g.arc(fx_, fy_, h * 0.008, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 3; i++) { // mây
      const cx = ((time * 12 * (i + 1) + i * 260) % (w + 200)) - 100, cy = h * (0.08 + i * 0.09);
      g.fillStyle = 'rgba(255,255,255,.9)';
      for (const [dx, rr] of [[0, 1], [0.9, 0.8], [-0.9, 0.7]]) { g.beginPath(); g.arc(cx + dx * h * 0.05, cy, rr * h * 0.045, 0, Math.PI * 2); g.fill(); }
    }
    const scale = h / 150;
    HERO_CAST.forEach((p, i) => drawChar(g, p.x * w, p.y * h + Math.sin(time * 2 + i) * scale, p.look, p.dir, time + i, false, scale));
    if (!still) heroRaf = requestAnimationFrame(frame);
  };
  heroRaf = requestAnimationFrame(frame);
}
route();
$('btnMap').addEventListener('click', toggleMini);
$('btnE').addEventListener('click', interact);
$('btnChat').addEventListener('click', () => chatInput.focus());
