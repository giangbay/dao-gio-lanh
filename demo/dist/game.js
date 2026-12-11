'use strict';
// =============================================================
//  Đảo Gió Lành - client
// =============================================================
const TS = 32;
const T = { WATER: 0, SAND: 1, GRASS: 2, TREE: 3, STUMP: 4, ROCK: 5, ROAD: 6, PLAZA: 7, WALL: 8, DOOR: 9, FLOWER: 10, BRIDGE: 11 };
const SOLID = new Set([T.WATER, T.TREE, T.ROCK, T.WALL, T.DOOR]);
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
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const now = () => Date.now() + clockSkew;
function dayPhase() { return (((now() - start) / dayMs) + 0.3) % 1; } // 0 = nửa đêm, 0.5 = trưa

// ---------------- Vẽ nhân vật ----------------
function drawChar(g, x, y, look, dir, anim, moving, scale = 1) {
  g.save(); g.translate(x, y); g.scale(scale, scale);
  const step = moving ? Math.sin(anim * 12) : 0;
  const bob = moving ? Math.abs(Math.sin(anim * 12)) * 1.5 : 0;
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath(); g.ellipse(0, 0, 10, 4, 0, 0, Math.PI * 2); g.fill();
  // chân
  g.fillStyle = look.pants;
  g.fillRect(-6, -10 + step * 2, 5, 9 - step * 2);
  g.fillRect(1, -10 - step * 2, 5, 9 + step * 2);
  g.translate(0, -bob);
  // thân
  g.fillStyle = look.shirt;
  g.beginPath(); g.roundRect(-8, -24, 16, 15, 4); g.fill();
  g.fillStyle = shade(look.shirt, 0.75);
  g.fillRect(-8, -12, 16, 3);
  // tay
  g.fillStyle = look.skin;
  if (dir === 'left' || dir === 'right') {
    g.fillRect(-2 - step * 3, -20, 4, 9);
  } else {
    g.fillRect(-11, -22 - step, 3, 10); g.fillRect(8, -22 + step, 3, 10);
  }
  // đầu
  g.fillStyle = look.skin;
  g.beginPath(); g.arc(0, -32, 9, 0, Math.PI * 2); g.fill();
  // tóc
  g.fillStyle = look.hair;
  g.beginPath();
  if (dir === 'up') g.arc(0, -32, 9.5, 0, Math.PI * 2);
  else { g.arc(0, -33, 9.5, Math.PI * 1.0, Math.PI * 2); g.rect(-9.5, -34, 3, 6); g.rect(6.5, -34, 3, 6); }
  g.fill();
  // mắt
  if (dir !== 'up') {
    g.fillStyle = '#1a1a1a';
    const ox = dir === 'left' ? -3 : dir === 'right' ? 3 : 0;
    if (dir === 'down') { g.fillRect(-4, -31, 2, 3); g.fillRect(2, -31, 2, 3); }
    else g.fillRect(ox + (dir === 'left' ? -2 : 1), -31, 2, 3);
  }
  drawHat(g, look.hat, dir);
  g.restore();
}
function drawHat(g, hat, dir) {
  switch (hat) {
    case 'straw':
      g.fillStyle = '#e6c56f';
      g.beginPath(); g.moveTo(-15, -36); g.lineTo(15, -36); g.lineTo(0, -50); g.closePath(); g.fill();
      g.strokeStyle = '#b8954a'; g.lineWidth = 1; g.stroke(); break;
    case 'cap':
      g.fillStyle = '#c0392b';
      g.beginPath(); g.arc(0, -36, 9.5, Math.PI, Math.PI * 2); g.fill();
      if (dir !== 'up') { const s = dir === 'left' ? -1 : 1; g.fillRect(dir === 'down' ? -9 : (s > 0 ? 2 : -14), -37, 12, 3); } break;
    case 'wizard':
      g.fillStyle = '#3b2a7a';
      g.beginPath(); g.moveTo(-13, -37); g.lineTo(13, -37); g.lineTo(3, -60); g.closePath(); g.fill();
      g.fillStyle = '#f5d76e'; g.beginPath(); g.arc(1, -47, 2, 0, Math.PI * 2); g.fill(); break;
    case 'crown':
      g.fillStyle = '#f5c542';
      g.beginPath(); g.moveTo(-8, -38); g.lineTo(-8, -46); g.lineTo(-4, -42); g.lineTo(0, -48); g.lineTo(4, -42); g.lineTo(8, -46); g.lineTo(8, -38); g.closePath(); g.fill();
      g.fillStyle = '#e74c3c'; g.fillRect(-1, -42, 2, 2); break;
    case 'flower':
      for (let i = 0; i < 7; i++) {
        const a = Math.PI + (i / 6) * Math.PI;
        g.fillStyle = ['#ff6fa5', '#ffd23f', '#ffffff'][i % 3];
        g.beginPath(); g.arc(Math.cos(a) * 9, -33 + Math.sin(a) * 8, 2.6, 0, Math.PI * 2); g.fill();
      } break;
  }
}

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
  const saved = JSON.parse(localStorage.getItem('rpg_profile') || 'null');
  if (saved) {
    $('name').value = saved.name || ''; $('bio').value = saved.bio || '';
    for (const k of ['skin', 'hair', 'shirt', 'pants']) if (saved.look && saved.look[k]) $(k).value = saved.look[k];
    $('play').textContent = 'Tiếp tục cuộc phiêu lưu';
  } else $('newChar').classList.add('hidden');
  drawPreview();
  $('play').onclick = connect;
  $('name').onkeydown = e => { if (e.key === 'Enter') connect(); };
  $('newChar').onclick = () => { localStorage.removeItem('rpg_token'); localStorage.removeItem('rpg_profile'); location.reload(); };
})();

function connect() {
  const name = $('name').value.trim();
  if (name.length < 2) { $('loginErr').textContent = 'Hãy đặt tên nhân vật (ít nhất 2 ký tự).'; return; }
  $('play').disabled = true; $('loginErr').textContent = 'Đang kết nối...';
  const profile = { name, bio: $('bio').value, look: lookFromForm() };
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', token: localStorage.getItem('rpg_token'), ...profile }));
  ws.onmessage = e => onMessage(JSON.parse(e.data), profile);
  ws.onclose = () => {
    if (!myId) { $('play').disabled = false; if ($('loginErr').textContent === 'Đang kết nối...') $('loginErr').textContent = 'Không kết nối được máy chủ.'; return; }
    addChat({ k: 'sys', text: 'Mất kết nối với máy chủ. Tải lại trang để vào lại.' });
  };
}
const net = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };

// ---------------- Xử lý tin nhắn ----------------
function onMessage(m, profile) {
  switch (m.t) {
    case 'err': $('loginErr').textContent = m.text; $('play').disabled = false; ws.close(); break;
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
      for (const id of ['hud', 'chat', 'minimap']) $(id).classList.remove('hidden');
      if (matchMedia('(pointer: coarse)').matches) { $('pad').classList.remove('hidden'); $('padAct').classList.remove('hidden'); }
      $('hudName').textContent = profile.name;
      buildMinimap();
      addChat({ k: 'sys', text: 'Chào mừng đến Đảo Gió Lành! Nhấn H để xem hướng dẫn. Hãy ghé Bà Tư ở quảng trường nhé.' });
      requestAnimationFrame(loop);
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
      for (const id in ents) if (!seen.has(id)) delete ents[id];
      break;
    }
    case 'pjoin': case 'pinfo': info[m.p.id] = m.p; break;
    case 'pleave': delete ents[m.id]; delete info[m.id]; break;
    case 'correct': me.x = m.x; me.y = m.y; break;
    case 'tile': map[m.y * W + m.x] = m.v; paintMiniTile(m.x, m.y); break;
    case 'inv': inv = m; updateHud(); if (!$('shop').classList.contains('hidden')) renderShop(); break;
    case 'chat': addChat(m); break;
    case 'dialog': openDialog(m); break;
    case 'fx': fx.push({ x: m.x + 0.5, y: m.y + 0.5, k: m.k, t: 0 }); break;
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
}

function updateHud() {
  $('hudGold').textContent = inv.gold;
  $('hudInv').textContent = Object.entries(inv.inv).map(([k, v]) => `${ITEMS[k] ? ITEMS[k].name : k}: ${v}`).join(' · ');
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
    return `<div class="item"><span>${it.name} (có ${have}) — ${it.price} 🪙/cái</span>
      <button data-sell="${k}" data-q="1" ${have ? '' : 'disabled'}>Bán 1</button>
      <button data-sell="${k}" data-q="${have}" ${have ? '' : 'disabled'}>Bán hết</button></div>`;
  }).join('');
  $('shopHats').innerHTML = Object.entries(HATS).map(([k, h]) => {
    const owned = inv.hats.includes(k), worn = inv.hat === k;
    const label = worn ? 'Đang đội' : owned ? 'Đội' : `Mua ${h.price} 🪙`;
    return `<div class="item"><span>${h.name}</span><button data-hat="${k}" ${worn || (!owned && inv.gold < h.price) ? 'disabled' : ''}>${label}</button></div>`;
  }).join('');
}
$('shop').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sell) net({ t: 'sell', item: b.dataset.sell, qty: +b.dataset.q });
  if (b.dataset.hat) net({ t: 'buyhat', hat: b.dataset.hat });
};

function openProfile(id) {
  const p = info[id]; if (!p) return;
  $('pfName').textContent = p.npc ? `${p.name} (NPC)` : p.name;
  $('pfStatus').textContent = p.npc ? p.role : (p.status ? `“${p.status}”` : '');
  $('pfBio').textContent = p.npc ? 'Cư dân của Đảo Gió Lành. Hãy lại gần và nhấn E để trò chuyện.' : (p.bio || 'Nhân vật này chưa viết tiểu sử.');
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
  if (k === 'm') { showMini = !showMini; mini.classList.toggle('hidden', !showMini); return; }
  if (k === '/') { e.preventDefault(); chatInput.focus(); chatInput.value = '/'; return; }
  keys[k] = true;
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
chatInput.addEventListener('focus', () => { for (const k in keys) keys[k] = false; });

let cam = { x: 0, y: 0 };
cv.addEventListener('click', e => {
  if (!myId) return;
  const wx = (e.clientX + cam.x) / TS, wy = (e.clientY + cam.y) / TS;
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
  for (let i = fx.length - 1; i >= 0; i--) if ((fx[i].t += dt) > 0.6) fx.splice(i, 1);
}

// ---------------- Vẽ thế giới ----------------
const GROUND = {
  [T.SAND]: ['#e3cf94', '#d9c487'], [T.GRASS]: ['#5a9a48', '#539242'], [T.ROAD]: ['#a7865a', '#9c7c51'],
  [T.PLAZA]: ['#a9a49a', '#9e998f'],
};
function drawGround(x, y, t, time) {
  const px = x * TS - cam.x, py = y * TS - cam.y;
  const r = hash(x, y);
  if (t === T.WATER) {
    ctx.fillStyle = '#2f6fa8'; ctx.fillRect(px, py, TS, TS);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    const o = Math.sin(time * 1.5 + x * 0.7 + y * 1.3) * 5;
    if (r < 0.35) ctx.fillRect(px + 8 + o, py + 10 + r * 12, 10, 2);
    // bờ nước
    if (tileAt(x, y - 1) !== T.WATER && tileAt(x, y - 1) !== T.BRIDGE) { ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(px, py, TS, 3); }
    return;
  }
  if (t === T.BRIDGE) {
    ctx.fillStyle = '#2f6fa8'; ctx.fillRect(px, py, TS, TS);
    ctx.fillStyle = '#8b5e34'; ctx.fillRect(px, py, TS, TS);
    ctx.fillStyle = '#6e4826';
    for (let i = 0; i < 4; i++) ctx.fillRect(px, py + i * 8 + 7, TS, 1);
    return;
  }
  const base = GROUND[t] || GROUND[T.GRASS];
  ctx.fillStyle = base[r < 0.5 ? 0 : 1]; ctx.fillRect(px, py, TS, TS);
  if (t === T.GRASS || t === T.TREE || t === T.STUMP || t === T.FLOWER || t === T.ROCK || t === T.WALL || t === T.DOOR) {
    if (r > 0.7) { ctx.fillStyle = '#4b8a3c'; ctx.fillRect(px + r * 20, py + (r * 97 % 1) * 24, 2, 5); ctx.fillRect(px + r * 20 + 3, py + (r * 97 % 1) * 24 + 1, 2, 4); }
  }
  if (t === T.PLAZA) { ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1); }
  if (t === T.FLOWER) {
    const cols = ['#ff6fa5', '#ffd23f', '#ffffff', '#b28dff'];
    for (let i = 0; i < 4; i++) {
      const rr = hash(x * 7 + i, y * 3 + i);
      ctx.fillStyle = cols[Math.floor(rr * 4)];
      ctx.beginPath(); ctx.arc(px + 6 + rr * 20, py + 6 + hash(x + i, y * 5) * 20, 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (t === T.STUMP) {
    ctx.fillStyle = '#7a5230'; ctx.beginPath(); ctx.ellipse(px + 16, py + 20, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9a26b'; ctx.beginPath(); ctx.ellipse(px + 16, py + 18, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  }
}
function drawTree(x, y, time) {
  const px = x * TS - cam.x + 16, py = y * TS - cam.y + 28;
  const r = hash(x, y), sway = Math.sin(time + r * 10) * 1.2;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(px, py, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6b4423'; ctx.fillRect(px - 4, py - 16, 8, 16);
  const g = r < 0.5 ? ['#2e6b2e', '#3c8a3a', '#4fa64a'] : ['#2b5e36', '#357a44', '#47965a'];
  ctx.fillStyle = g[0]; ctx.beginPath(); ctx.arc(px + sway, py - 26, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = g[1]; ctx.beginPath(); ctx.arc(px - 4 + sway, py - 31, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = g[2]; ctx.beginPath(); ctx.arc(px - 6 + sway, py - 35, 6, 0, Math.PI * 2); ctx.fill();
}
function drawRock(x, y) {
  const px = x * TS - cam.x + 16, py = y * TS - cam.y + 26;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(px, py, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7d7d85'; ctx.beginPath(); ctx.moveTo(px - 14, py); ctx.lineTo(px - 10, py - 16); ctx.lineTo(px + 2, py - 22); ctx.lineTo(px + 13, py - 12); ctx.lineTo(px + 14, py); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#9b9ba3'; ctx.beginPath(); ctx.moveTo(px - 10, py - 16); ctx.lineTo(px + 2, py - 22); ctx.lineTo(px + 4, py - 12); ctx.lineTo(px - 6, py - 8); ctx.closePath(); ctx.fill();
}
function drawHouse(h) {
  const px = h.x * TS - cam.x, py = h.y * TS - cam.y, w = h.w * TS, hh = h.h * TS;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(px + 4, py + hh - 4, w, 8);
  // tường
  const wallTop = py + hh * 0.35;
  ctx.fillStyle = '#d8c3a0'; ctx.fillRect(px, wallTop, w, hh - (wallTop - py));
  ctx.fillStyle = '#8a6a44';
  for (let i = 0; i <= h.w; i++) ctx.fillRect(px + i * TS - (i === h.w ? 4 : 0), wallTop, 4, hh - (wallTop - py));
  // mái
  ctx.fillStyle = '#9c3d2e';
  ctx.beginPath(); ctx.moveTo(px - 10, wallTop + 6); ctx.lineTo(px + w / 2, py - TS * 0.9); ctx.lineTo(px + w + 10, wallTop + 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7d2f23';
  for (let i = 1; i < 5; i++) { const yy = wallTop + 6 - i * ((wallTop + 6 - (py - TS * 0.9)) / 5); const k = i / 5; ctx.fillRect(px - 10 + k * (w / 2 + 10), yy, (w + 20) * (1 - k), 2); }
  // cửa sổ (sáng khi đêm)
  const night = nightAmount();
  for (const wx of [1, 4]) {
    const xx = px + wx * TS + 6, yy = wallTop + 14;
    ctx.fillStyle = night > 0.2 ? '#ffd56b' : '#4a6a8a'; ctx.fillRect(xx, yy, 20, 16);
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 2; ctx.strokeRect(xx, yy, 20, 16); ctx.beginPath(); ctx.moveTo(xx + 10, yy); ctx.lineTo(xx + 10, yy + 16); ctx.stroke();
  }
  // cửa
  const dx = (h.doorX - h.x) * TS + px;
  ctx.fillStyle = '#5a3a1e'; ctx.fillRect(dx + 6, py + hh - 30, 20, 30);
  ctx.fillStyle = '#e3c26a'; ctx.fillRect(dx + 21, py + hh - 16, 3, 3);
  // biển tên
  ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center';
  const tw = ctx.measureText(h.name).width + 10;
  ctx.fillStyle = '#3b2a17'; ctx.fillRect(px + w / 2 - tw / 2, wallTop - 2, tw, 15);
  ctx.fillStyle = '#f0d9a6'; ctx.fillText(h.name, px + w / 2, wallTop + 9);
}
function drawLamp(l) {
  const px = l.x * TS - cam.x, py = l.y * TS - cam.y + 10;
  ctx.fillStyle = '#333'; ctx.fillRect(px - 2, py - 34, 4, 34);
  ctx.fillStyle = nightAmount() > 0.15 ? '#ffe08a' : '#cfcfcf'; ctx.fillRect(px - 5, py - 42, 10, 9);
}
function drawEntity(id, x, y, dir, anim, moving) {
  const p = info[id]; if (!p) return;
  const px = x * TS - cam.x, py = y * TS - cam.y;
  drawChar(ctx, px, py, p.look, dir, anim, moving);
  ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
  const label = p.npc ? `${p.name}` : p.name;
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.strokeText(label, px, py - 52);
  ctx.fillStyle = p.npc ? '#9fe0ff' : id === myId ? '#f0c674' : '#ffffff';
  ctx.fillText(label, px, py - 52);
}
function drawBubble(id, x, y) {
  const b = bubbles[id];
  if (!b) return;
  if (Date.now() > b.until) { delete bubbles[id]; return; }
  const px = x * TS - cam.x, py = y * TS - cam.y - 66;
  ctx.font = (b.k === 'me' || b.k === 'whisper' ? 'italic ' : '') + (b.k === 'shout' ? 'bold ' : '') + '13px system-ui';
  const words = b.text.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > 190 && cur) { lines.push(cur); cur = w; } else cur = t; }
  lines.push(cur);
  const shown = lines.slice(0, 4);
  const bw = Math.max(...shown.map(l => ctx.measureText(l).width)) + 14, bh = shown.length * 16 + 8;
  ctx.fillStyle = b.k === 'me' ? 'rgba(60,30,80,0.9)' : b.k === 'shout' ? 'rgba(255,240,220,0.97)' : 'rgba(255,255,255,0.94)';
  ctx.beginPath(); ctx.roundRect(px - bw / 2, py - bh, bw, bh, 8); ctx.fill();
  ctx.beginPath(); ctx.moveTo(px - 5, py); ctx.lineTo(px + 5, py); ctx.lineTo(px, py + 6); ctx.fill();
  ctx.fillStyle = b.k === 'me' ? '#e9d2ff' : b.k === 'shout' ? '#b3470b' : '#222';
  ctx.textAlign = 'center';
  shown.forEach((l, i) => ctx.fillText(l, px, py - bh + 18 + i * 16));
}

function nightAmount() {
  const p = dayPhase();
  return Math.max(0, Math.min(1, Math.cos(p * Math.PI * 2) * 1.4 + 0.1));
}

function render(time) {
  const vw = cv.width = innerWidth, vh = cv.height = innerHeight;
  cam.x = Math.round(me.x * TS - vw / 2); cam.y = Math.round((me.y - 0.6) * TS - vh / 2);
  ctx.fillStyle = '#2f6fa8'; ctx.fillRect(0, 0, vw, vh);
  const x0 = Math.max(0, Math.floor(cam.x / TS) - 1), y0 = Math.max(0, Math.floor(cam.y / TS) - 1);
  const x1 = Math.min(W - 1, Math.ceil((cam.x + vw) / TS) + 1), y1 = Math.min(H - 1, Math.ceil((cam.y + vh) / TS) + 3);
  const draws = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = map[y * W + x];
    drawGround(x, y, t, time);
    if (t === T.TREE) draws.push([y + 0.9, () => drawTree(x, y, time)]);
    else if (t === T.ROCK) draws.push([y + 0.85, () => drawRock(x, y)]);
  }
  for (const h of houses) if (h.x + h.w >= x0 - 2 && h.x <= x1 + 2 && h.y + h.h >= y0 && h.y <= y1 + 2) draws.push([h.y + h.h - 0.05, () => drawHouse(h)]);
  for (const l of lamps) draws.push([l.y, () => drawLamp(l)]);
  for (const id in ents) { const e = ents[id]; draws.push([e.y, () => drawEntity(id, e.x, e.y, e.dir, e.anim, e.moving)]); }
  draws.push([me.y, () => drawEntity(myId, me.x, me.y, me.dir, me.anim, me.moving)]);
  draws.sort((a, b) => a[0] - b[0]);
  for (const d of draws) d[1]();

  // hiệu ứng tương tác
  for (const f of fx) {
    const px = f.x * TS - cam.x, py = f.y * TS - cam.y, k = f.t / 0.6;
    ctx.globalAlpha = 1 - k;
    if (f.k === 'splash') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, 4 + k * 14, 0, Math.PI * 2); ctx.stroke(); }
    else { ctx.fillStyle = f.k === 'chop' ? '#c9a26b' : '#bbb'; for (let i = 0; i < 5; i++) { const a = i * 1.3; ctx.fillRect(px + Math.cos(a) * k * 18, py - 10 + Math.sin(a) * k * 18 - k * 8, 4, 4); } }
    ctx.globalAlpha = 1;
  }

  // ngày / đêm
  const n = nightAmount();
  if (n > 0.01) {
    dark.width = vw; dark.height = vh;
    dctx.fillStyle = `rgba(8,12,40,${0.72 * n})`; dctx.fillRect(0, 0, vw, vh);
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
    ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center';
    const txt = `[E] Nói chuyện với ${info[near].name}`, tw = ctx.measureText(txt).width + 16;
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.beginPath(); ctx.roundRect(vw / 2 - tw / 2, vh - 110, tw, 24, 6); ctx.fill();
    ctx.fillStyle = '#f0c674'; ctx.fillText(txt, vw / 2, vh - 93);
  }

  // đồng hồ
  const hours = dayPhase() * 24;
  $('hudClock').textContent = `${String(Math.floor(hours)).padStart(2, '0')}:${String(Math.floor((hours % 1) * 60)).padStart(2, '0')} ${hours >= 6 && hours < 18 ? '☀️' : '🌙'}`;
  if (showMini) drawMinimap();
}

// ---------------- Bản đồ nhỏ ----------------
const MINI_COL = ['#2f6fa8', '#e3cf94', '#5a9a48', '#2e6b2e', '#6b8a4a', '#7d7d85', '#a7865a', '#a9a49a', '#9c3d2e', '#9c3d2e', '#7fae5a', '#8b5e34'];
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
document.querySelectorAll('#pad button').forEach(b => {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => { e.preventDefault(); keys[k] = true; b.setPointerCapture(e.pointerId); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { keys[k] = false; });
});
$('btnE').addEventListener('click', interact);
$('btnChat').addEventListener('click', () => chatInput.focus());
