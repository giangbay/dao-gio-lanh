'use strict';
// =============================================================
//  Đảo Gió Lành - client
// =============================================================
const TS = 32;
const T = { WATER: 0, SAND: 1, GRASS: 2, TREE: 3, STUMP: 4, ROCK: 5, ROAD: 6, PLAZA: 7, WALL: 8, DOOR: 9, FLOWER: 10, BRIDGE: 11, MUSHROOM: 12, BUSH: 13, SHELL: 14, FLOOR: 15, FURN: 16, MAT: 17, STAIRS: 18, SOIL: 19 };
const SOLID = new Set([T.WATER, T.TREE, T.ROCK, T.WALL, T.DOOR, T.BUSH, T.FURN]); // bậc thang (T.STAIRS) đi bộ lên được, xem stairH
const HARVEST = new Set([T.TREE, T.ROCK, T.BUSH, T.WATER, T.FLOWER, T.MUSHROOM, T.SHELL, T.DOOR, T.FURN, T.SOIL]); // chạm vào sẽ tự đi tới rồi thao tác
const LVL = 11;          // số pixel mỗi bậc độ cao (trục Z)
const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const $ = id => document.getElementById(id);
const cv = $('game'), ctx = cv.getContext('2d');
const mini = $('minimap'), mctx = mini.getContext('2d');
const dark = document.createElement('canvas'), dctx = dark.getContext('2d');

let ws, myId = null, W = 0, H = 0, map = null, houses = [], lamps = [], ITEMS = {}, HATS = {}, SPEED = 5;
let dayMs = 600000, start = 0, clockSkew = 0;
const me = { x: 0, y: 0, vx: 0, vy: 0, spd: 0, dir: 'down', moving: false, anim: 0, trail: [] };
let rooms = [], IXc = Infinity, RGAPc = 60, DASH = null; // phòng trong nhà (vùng x >= IXc), thông số lướt
const ents = {};   // id -> {x,y,tx,ty,dir,moving,anim,npc}
const info = {};   // id -> {name, look, bio, status, role}
const bubbles = {}; // id -> {text, until, k}
const fx = [];
let inv = { gold: 0, inv: {}, hats: ['none'], hat: 'none' };
let showMini = true;
let isAdmin = false; // quản trị viên: được xây dựng công trình (phím B)
let CAFE = null; // menu Cafe 448 (từ server)
let phoneLog = [], phoneUnread = 0, phTyping = 0, myPhone = '', myAccount = '';
const dms = new Map(); // số máy người kia -> { n: tên, l: [{ f: 'm' | 'o', t, at }], u: số tin chưa đọc }
let miniBase = null;
// Ruộng đồng & thú cưng (từ server): plots: chỉ số ô -> [i, cây, giai đoạn 0-3, vừa tưới, tên chủ]; pets: id chủ -> vị trí thú cưng
let CROPS = {}, PETS = {}, FARM = null, myPets = { own: {}, out: null };
const plots = new Map(), pets = {};

// ---------------- Tiện ích ----------------
function hash(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const roomAt = x => (x >= IXc ? rooms[Math.floor((x - IXc) / RGAPc)] || null : null);
function tileAt(x, y) {
  if (x >= IXc) { const r = roomAt(x); if (!r) return T.WATER; const lx = x - r.x0, ly = y - r.y0; return (lx < 0 || ly < 0 || lx >= r.w || ly >= r.h) ? T.WATER : r.grid[ly * r.w + lx]; }
  return (x < 0 || y < 0 || x >= W || y >= H) ? T.WATER : map[y * W + x];
}
function walkableBox(x, y) {
  const pts = [[x - 0.3, y - 0.3], [x + 0.3, y - 0.3], [x - 0.3, y - 0.02], [x + 0.3, y - 0.02]];
  for (const [px, py] of pts) if (SOLID.has(tileAt(Math.floor(px), Math.floor(py)))) return false;
  return true;
}
// ---- Cầu thang đi bộ: mỗi đoạn bậc là một dốc [trục, p0, p1, cao0, cao1] (server gửi trong room.stairs) ----
function stairAt(x, y) { // y ở đây là toạ độ chân - 0.15, giống phép thử ô
  const r = roomAt(x); if (!r || !r.stairs) return null;
  for (const s of r.stairs) if (s.ramp && x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) return s;
  return null;
}
const rampT = (s, x, y) => { const [axis, p0, p1] = s.ramp, p = axis === 'x' ? x : y; return Math.max(0, Math.min(1, (p - p0) / (p1 - p0))); };
const stairH = (x, y) => { const s = stairAt(x, y); return s ? s.ramp[3] + (s.ramp[4] - s.ramp[3]) * rampT(s, x, y) : 0; }; // mét
const STEP_MAX = 0.45;
// Bước từ (x0, y0) tới (x1, y1) (toạ độ chân): không vướng vật cản và không "trèo" lên bậc cao qua lan can
const canStep = (x0, y0, x1, y1) => walkableBox(x1, y1) && Math.abs(stairH(x1, y1 - 0.15) - stairH(x0, y0 - 0.15)) <= STEP_MAX;
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const now = () => Date.now() + clockSkew;
const vnd = g => (Math.round(+g || 0) * 10000).toLocaleString('vi-VN') + '₫'; // 1 vàng trong game = 10.000₫
const vndK = k => (Math.round(+k || 0) * 1000).toLocaleString('vi-VN') + '₫'; // giá tính bằng nghìn đồng (menu Cafe 448)
const balK = () => (inv.gold | 0) * 10 + (inv.change | 0); // số dư (nghìn đồng), gồm tiền lẻ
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
let authMode = 'guest';
const hasGuest = () => !!(readJSON('rpg_profile') && localStorage.getItem('rpg_token'));
function setAuthMode(mode) {
  authMode = mode;
  document.querySelectorAll('#authTabs .nav-link').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  $('acctBox').classList.toggle('hidden', mode === 'guest');
  $('charBox').classList.toggle('hidden', mode === 'login');
  $('pass').autocomplete = mode === 'register' ? 'new-password' : 'current-password';
  $('acctNote').textContent = mode === 'register'
    ? (hasGuest() ? 'Nhân vật bạn đang chơi trên máy này sẽ được gắn vào tài khoản mới, không mất tiến trình.' : 'Tạo nhân vật ở bên dưới rồi đăng ký để có thể vào lại từ bất kỳ máy nào.')
    : 'Nhân vật, vàng và đồ của tài khoản được lưu trên máy chủ.';
  $('newChar').classList.toggle('hidden', mode !== 'guest' || !readJSON('rpg_profile'));
  $('play').innerHTML = { guest: '<i class="bi bi-stars me-2"></i>' + (readJSON('rpg_profile') ? 'Tiếp tục cuộc phiêu lưu' : 'Vào thế giới'), login: '<i class="bi bi-box-arrow-in-right me-2"></i>Đăng nhập', register: '<i class="bi bi-person-plus-fill me-2"></i>Đăng ký và vào đảo' }[mode];
  $('loginErr').textContent = '';
}
(function initLogin() {
  const saved = readJSON('rpg_profile');
  if (saved) {
    $('name').value = saved.name || ''; $('bio').value = saved.bio || '';
    for (const k of ['skin', 'hair', 'shirt', 'pants']) if (saved.look && saved.look[k]) $(k).value = saved.look[k];
  } else $('newChar').classList.add('hidden');
  document.querySelectorAll('#authTabs .nav-link').forEach(b => b.onclick = () => setAuthMode(b.dataset.mode));
  $('user').value = localStorage.getItem('dgl_user') || '';
  if ($('user').value) setAuthMode('login'); else setAuthMode('guest');
  drawPreview();
  fetch('/api/session', { cache: 'no-store', credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).then(se => { // phiên cookie của trình duyệt này
    if (!se || !se.session) return;
    $('stats').dataset.sess = `🍪 Phiên #${se.sid}`;
    if (se.char && !readJSON('rpg_profile') && !localStorage.getItem('dgl_fresh') && authMode === 'guest') { // xoá dữ liệu trình duyệt nhưng phiên vẫn còn: điền lại nhân vật cũ
      $('name').value = se.char.name || ''; if (window.bioEditor) window.bioEditor.setData(se.char.bio || ''); else $('bio').value = se.char.bio || '';
      for (const k of ['skin', 'hair', 'shirt', 'pants']) if (se.char.look && se.char.look[k]) $(k).value = se.char.look[k];
      $('play').innerHTML = '<i class="bi bi-stars me-2"></i>Tiếp tục với ' + se.char.name.replace(/[&<>"']/g, '');
    }
    $('stats').textContent = [$('stats').dataset.sess, $('stats').dataset.st].filter(Boolean).join(' · '); $('stats').classList.remove('hidden');
  }).catch(() => {});
  fetch('/api/stats', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(st => { // số người trên máy chủ
    if (!st) return;
    $('stats').dataset.st = `🟢 ${st.online} người đang online · ${st.players} cư dân · ${st.accounts} tài khoản`;
    $('stats').textContent = [$('stats').dataset.sess, $('stats').dataset.st].filter(Boolean).join(' · ');
    $('stats').classList.remove('hidden');
  }).catch(() => {});
  $('play').onclick = connect;
  for (const id of ['name', 'user', 'pass']) $(id).onkeydown = e => { if (e.key === 'Enter') connect(); };
  $('newChar').onclick = () => { localStorage.removeItem('rpg_token'); localStorage.removeItem('rpg_profile'); localStorage.setItem('dgl_fresh', '1'); location.reload(); };
})();

function connect() {
  const name = $('name').value.trim(), user = $('user').value.trim(), pass = $('pass').value;
  if (authMode !== 'login' && name.length < 2) { $('loginErr').textContent = 'Hãy đặt tên nhân vật (ít nhất 2 ký tự).'; return; }
  if (authMode !== 'guest') {
    if (!/^[A-Za-z0-9_]{3,20}$/.test(user)) { $('loginErr').textContent = 'Tên đăng nhập gồm 3-20 ký tự: chữ không dấu, số hoặc dấu _.'; return; }
    if (pass.length < 6) { $('loginErr').textContent = 'Mật khẩu phải có ít nhất 6 ký tự.'; return; }
  }
  const profile = authMode === 'login' ? { name: '', bio: '', look: lookFromForm() } : { name, bio: window.bioEditor ? window.bioEditor.getData() : $('bio').value, look: lookFromForm() };
  if (profile.bio.length > 3000) { $('loginErr').textContent = 'Tiểu sử quá dài, hãy rút gọn bớt.'; return; }
  $('play').disabled = true; $('loginErr').textContent = 'Đang kết nối...';
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onopen = () => ws.send(JSON.stringify(authMode === 'guest'
    ? { t: 'join', token: localStorage.getItem('rpg_token'), fresh: !!localStorage.getItem('dgl_fresh'), ...profile }
    : { t: 'join', mode: authMode, user, pass, token: authMode === 'register' ? localStorage.getItem('rpg_token') : undefined, ...profile }));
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
      myId = m.id; myPhone = typeof m.phoneNo === 'string' ? m.phoneNo : ''; myAccount = typeof m.account === 'string' ? m.account : ''; W = m.w; H = m.h; houses = m.houses; lamps = m.lamps; ITEMS = m.items; HATS = m.hats; SPEED = m.speed;
      dayMs = m.dayMs; start = m.start; clockSkew = m.serverTime - Date.now();
      map = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) map[i] = m.map.charCodeAt(i) - 65;
      me.x = m.me.x; me.y = m.me.y;
      CAFE = m.cafe || null;
      CROPS = m.crops || {}; PETS = m.pets || {}; FARM = m.farm || null; plots.clear();
      if (FARM) for (const pl of FARM.plots || []) plots.set(pl[0], pl);
      rooms = (m.rooms || []).map(r => ({ ...r, grid: Uint8Array.from(r.grid, ch => ch.charCodeAt(0) - 65) })); IXc = m.ix || Infinity; RGAPc = m.rgap || 60; DASH = m.dash || null;
      for (const p of m.players) info[p.id] = p;
      for (const n of m.npcs) { info[n.id] = { ...n, npc: true, bio: n.role }; }
      if (m.account) { // chỉ nhớ tên đăng nhập, không bao giờ lưu mật khẩu
        localStorage.setItem('dgl_user', m.account);
        // Nhân vật khách vừa được gắn vào tài khoản: bỏ token khách để máy này không còn mở nhân vật đó mà không cần mật khẩu
        if (localStorage.getItem('rpg_token') === m.token) { localStorage.removeItem('rpg_token'); localStorage.removeItem('rpg_profile'); }
      }
      else { localStorage.setItem('rpg_token', m.token); localStorage.setItem('rpg_profile', JSON.stringify(profile)); localStorage.removeItem('dgl_fresh'); }
      $('pass').value = '';
      $('login').classList.add('leaving'); setTimeout(() => $('login').classList.add('hidden'), 500); // mờ dần màn hình đăng nhập
      for (const id of ['hud', 'chat', 'minimap', 'toolbar']) $(id).classList.remove('hidden');
      setChat(matchMedia('(pointer: coarse)').matches ? false : readJSON('dgl_chat_collapsed') ?? innerWidth < 700); // điện thoại: vài dòng chat mờ dưới HUD, không che gì
      if (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0) { $('stick').classList.remove('hidden'); $('padAct').classList.remove('hidden'); $('joyZone').classList.remove('hidden'); document.body.classList.add('touch'); }
      $('hudName').textContent = m.name || profile.name;
      isAdmin = !!m.admin; $('btnBuild').classList.toggle('hidden', !isAdmin); setPhoneAdmin();
      buildHeight(); buildMinimap();
      if (ALLOW_3D) try { R3D.init(); } catch (e) { console.warn('3D không khởi tạo được, dùng 2D', e); }
      $('hArea').textContent = `${landArea.toLocaleString('vi-VN')} m² (${(landArea / 10000).toFixed(2)} ha)`; $('hPeak').textContent = peak;
      addChat({ k: 'sys', text: 'Chào mừng đến Đảo Gió Lành! Bạn đang ở quảng trường, nơi mọi người tụ họp. Space: nhảy · Space 2 lần: lên mây bay · bấm phím hướng 2 lần: flash · giữ Space: tích lực flash xa hơn. Nhấn H để xem hướng dẫn.' });
      setTimeout(() => toast(`📍 Quảng trường${m.session ? ' · 🍪 phiên #' + m.session : ''}`), 600);
      if (location.hash !== '#play') history.replaceState(null, '', '#play');
      requestAnimationFrame(loop);
      document.dispatchEvent(new CustomEvent('game:ready', { detail: { id: myId } }));
      break;
    }
    case 's': {
      const seen = new Set();
      for (const [id, x, y, dir, mv, fl, sit] of m.p.concat(m.n)) {
        seen.add(id);
        if (id === myId) continue;
        const e = ents[id] || (ents[id] = { x, y, anim: 0, npc: id[0] === 'n' });
        e.tx = x; e.ty = y; e.dir = dir; e.moving = !!mv; e.fly = !!fl; e.sit = !!sit; if (!fl) e.flyAlt = 0;
      }
      // "r_..." là người chơi từ nơi khác (VD: phòng chung của bản chơi thử), không do server này quản lý
      for (const id in ents) if (!seen.has(id) && !id.startsWith('r_')) delete ents[id];
      const seenPet = new Set();
      for (const [id, x, y, dir, mv] of m.a || []) {
        seenPet.add(id);
        const pe = pets[id] || (pets[id] = { x, y, anim: 0 });
        pe.tx = x; pe.ty = y; pe.dir = dir; pe.moving = !!mv;
      }
      for (const id in pets) if (!seenPet.has(id)) delete pets[id];
      break;
    }
    case 'v': { // gói theo tầm nhìn: chỉ người quanh mình, chỉ ai vừa đổi; g = ra khỏi tầm nhìn
      const D = ['up', 'down', 'left', 'right'];
      for (const [n, x100, y100, f] of m.p || []) {
        const id = 'p' + n; if (id === myId) continue;
        const x = x100 / 100, y = y100 / 100, e = ents[id] || (ents[id] = { x, y, anim: 0, npc: false });
        e.tx = x; e.ty = y; e.dir = D[f & 3]; e.moving = !!(f & 4); e.fly = !!(f & 8); e.sit = !!(f & 16); if (!e.fly) e.flyAlt = 0;
      }
      for (const [id, x100, y100, f] of m.n || []) {
        const x = x100 / 100, y = y100 / 100, e = ents[id] || (ents[id] = { x, y, anim: 0, npc: true });
        e.tx = x; e.ty = y; e.dir = D[f & 3]; e.moving = !!(f & 4);
      }
      for (const [n, x100, y100, f] of m.a || []) {
        const id = 'p' + n, x = x100 / 100, y = y100 / 100, pe = pets[id] || (pets[id] = { x, y, anim: 0 });
        pe.tx = x; pe.ty = y; pe.dir = D[f & 3]; pe.moving = !!(f & 4);
      }
      for (const n of m.g || []) { delete ents['p' + n]; delete pets['p' + n]; }
      for (const n of m.ga || []) delete pets['p' + n];
      break;
    }
    case 'plot': if (m.p.length > 1) plots.set(m.p[0], m.p); else plots.delete(m.p[0]); if (R3D.ok) R3D.plotsChanged(); povTileChanged(m.p[0] % W, (m.p[0] / W) | 0); break;
    case 'pets': myPets = m; if (!$('farmShop').classList.contains('hidden')) renderFarmShop(); break;
    case 'pjoin': case 'pinfo': info[m.p.id] = m.p; break;
    case 'pleave': delete ents[m.id]; delete info[m.id]; break;
    case 'correct': me.x = m.x; me.y = m.y; me.dash = null; me.vx = me.vy = 0; break;
    case 'tp': fadeSwap(() => { // vào / ra nhà
      me.x = m.x; me.y = m.y; me.vx = me.vy = 0; me.dash = null; me.trail = []; me.steer = null; me.exiting = false; clearPath();
      camera.init = false; lastSent = '';
      const r = roomAt(m.x); toast(r ? '🏠 ' + r.name : '🌤️ Ra ngoài đảo');
    }); break;
    case 'house': { // kỹ sư vừa khánh thành một ngôi nhà mới: thêm mái, tên và phòng bên trong
      if (!m.house || !m.room || houses.some(h => h.x === m.house.x && h.y === m.house.y)) break;
      houses.push(m.house); rooms[m.ri] = { ...m.room, grid: Uint8Array.from(m.room.grid, ch => ch.charCodeAt(0) - 65) };
      if (R3D.ok && R3D.housesChanged) R3D.housesChanged();
      if (typeof PV !== 'undefined') PV.map = null; // góc nhìn thứ nhất: dựng lại nhà ở khung hình sau
      break;
    }
    case 'tile': map[m.y * W + m.x] = m.v; paintMiniTile(m.x, m.y); povTileChanged(m.x, m.y); if (R3D.ok) R3D.tileChanged(m.x, m.y); break;
    case 'admin': isAdmin = !!m.on; $('btnBuild').classList.toggle('hidden', !isAdmin); setPhoneAdmin(); break;
    case 'inv': inv = m; updateHud(); if (!$('shop').classList.contains('hidden')) renderShop(); if (!$('cafeMenu').classList.contains('hidden')) renderCafeMenu(); if (!$('farmShop').classList.contains('hidden')) renderFarmShop(); break;
    case 'chat': addChat(m); break;
    case 'dialog': openDialog(m); break;
    case 'cafemenu': openCafeMenu(); break;
    case 'cafeorder': onCafeOrder(m.o); break;
    case 'quests': quests = m; if (!$('bag').classList.contains('hidden')) renderBag(); break;
    case 'sit': me.sit = !!m.on; break; // ngồi đợi đồ uống: đứng dậy khi đi tiếp
    case 'phone': phoneLog = Array.isArray(m.list) ? m.list : []; phoneUnread = !phoneOpen() && phoneLog.length === 1 && phoneLog[0].f === 'a' ? 1 : 0; renderPhone(); break;
    case 'sms': onSms(m.m); break;
    case 'dms': dms.clear(); for (const th of Array.isArray(m.list) ? m.list : []) if (th && typeof th.no === 'string') dms.set(th.no, { n: String(th.n || ''), l: Array.isArray(th.l) ? th.l : [], u: 0 }); renderPhone(); break;
    case 'dm': onDm(m); break;
    case 'dmerr': toast('📱 ' + (m.text || 'Không gửi được tin nhắn')); break;
    case 'report': phReportData = m.r; renderReport(); break;
    case 'reportTick': if (phView === 'report' && phoneOpen()) net({ t: 'report' }); break;
    case 'fx':
      if (m.k === 'dash') { if (m.id !== myId) { fx.push({ k: 'dash', x: m.x, y: m.y, x1: m.x1, y1: m.y1, t: 0, p: +m.p || 0 }); if (m.p > 0.3) fx.push({ k: 'burst', x: m.x, y: m.y, t: 0, p: +m.p }); } }
      else if (m.k === 'fly') {
        if (m.id === myId) { if (!m.on && me.fly) { me.fly = null; jumpLbl.textContent = 'NHẢY'; $('btnJump').style.setProperty('--p', 0); $('btnJump').classList.remove('full'); flyLandAt = performance.now(); toast('🛬 Hạ cánh'); } }
        else { const en = ents[m.id]; if (en) { en.fly = !!m.on; if (!m.on) en.flyAlt = 0; } }
      }
      else if (m.k === 'jump') { const en = ents[m.id]; if (en && m.id !== myId) en.jump = { t: 0, dur: JUMP_DUR }; }
      else if (m.k === 'love') { for (let i = 0; i < 3; i++) fx.push({ x: m.x + 0.5 + (i - 1) * 0.3, y: m.y + 0.5, k: 'love', t: -i * 0.12 }); }
      else fx.push({ x: m.x + 0.5, y: m.y + 0.5, k: m.k, t: 0, i: m.i });
      break;
  }
}

function setChat(collapsed) {
  $('chat').classList.toggle('collapsed', collapsed);
  $('chatToggle').innerHTML = collapsed ? '<i class="bi bi-chat-heart-fill"></i>' : '<i class="bi bi-chevron-down"></i>';
  if (!collapsed) { $('chatToggle').classList.remove('unread'); $('log').scrollTop = $('log').scrollHeight; }
  try { localStorage.setItem('dgl_chat_collapsed', JSON.stringify(collapsed)); } catch { /* bỏ qua */ }
}
const chatCollapsed = () => $('chat').classList.contains('collapsed');
$('chatToggle').addEventListener('click', () => setChat(!chatCollapsed()));
function addChat(m) {
  const log = $('log');
  if (chatCollapsed() && m.k !== 'sys') $('chatToggle').classList.add('unread');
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
  $('hudGold').textContent = vndK(balK());
  const it = k => Object.prototype.hasOwnProperty.call(ITEMS, k) ? ITEMS[k] : null;
  const chips = Object.entries(inv.inv).filter(([, v]) => v > 0).map(([k, v]) => `<span class="chip" title="${esc(it(k) ? it(k).name : k)}">${esc(it(k) ? it(k).icon : '📦')} ${esc(v)}</span>`).join('');
  $('hudInv').innerHTML = chips || '<span class="text-body-secondary">Túi trống</span>';
  const n = Object.entries(inv.inv).reduce((a, [k, v]) => a + (v > 0 && it(k) && it(k).drink ? v : 0), 0);
  const bd = $('bagBadge'); if (bd) { bd.textContent = n; bd.classList.toggle('hidden', !n); }
  if (!$('bag').classList.contains('hidden')) renderBag();
}
// ---------------- Túi đồ: xem đồ đang có, uống đồ uống mua ở Cafe 448 ----------------
let quests = null; // nhiệm vụ hằng ngày từ server
function renderQuests() {
  const q = quests; if (!q) return '';
  const all = q.list.every(x => x.n >= x.goal);
  return `<h6 class="section-h mb-1">📋 Nhiệm vụ hôm nay <small class="text-body-secondary">mỗi việc +${vnd(q.reward)}, xong cả 3 +${vnd(q.bonus)}</small></h6><div class="quest-list mb-3">${q.list.map(x => `<div class="quest${x.n >= x.goal ? ' ok' : ''}"><span class="bag-ico">${x.n >= x.goal ? '✅' : esc(x.icon)}</span><span class="bag-name">${esc(x.title)}<i class="q-bar"><b style="width:${(x.n / x.goal * 100).toFixed(0)}%"></b></i></span><b class="bag-q">${esc(x.n)}/${esc(x.goal)}</b></div>`).join('')}${all ? `<div class="small text-center mt-1">${q.got ? '🎉 Đã nhận thưởng hôm nay · mai có nhiệm vụ mới' : ''}</div>` : ''}</div>`;
}
function renderBag() {
  const it = k => Object.prototype.hasOwnProperty.call(ITEMS, k) ? ITEMS[k] : null;
  const rows = Object.entries(inv.inv).filter(([k, v]) => v > 0 && it(k)).sort(([a], [b]) => (it(b).drink ? 1 : 0) - (it(a).drink ? 1 : 0));
  $('bagList').innerHTML = renderQuests() + '<h6 class="section-h mb-1">🎒 Đồ trong túi</h6>' + (rows.length ? rows.map(([k, v]) => `<div class="bag-item${it(k).drink ? ' drink' : ''}"><span class="bag-ico">${esc(it(k).icon)}</span><span class="bag-name">${esc(it(k).name)}${it(k).drink ? '<small>Đồ uống Cafe 448</small>' : ''}</span><b class="bag-q">×${esc(v)}</b>${it(k).drink ? `<button class="btn btn-gold btn-sm" data-use="${esc(k)}">Uống</button>` : ''}</div>`).join('')
    : '<div class="text-body-secondary small py-2 text-center">Túi trống. Thu thập gỗ, đá, cá... hoặc gọi đồ uống ở Cafe 448.</div>');
  $('bagGold').textContent = vndK(balK());
}
function openBag() { renderBag(); $('bag').classList.remove('hidden'); }
$('btnBag').addEventListener('click', openBag);
$('bag').addEventListener('click', e => { const b = e.target.closest('[data-use]'); if (b) { net({ t: 'use', item: b.dataset.use }); b.disabled = true; } });

// ---------------- Hội thoại / cửa hàng / hồ sơ ----------------
function openDialog(m) {
  $('dlgName').textContent = m.name; $('dlgText').textContent = m.text;
  $('dlgShop').classList.toggle('hidden', !m.shop);
  $('dlgCafe').classList.toggle('hidden', !m.cafe); $('dlgPhone').classList.toggle('hidden', !m.cafe); $('dlgFarm').classList.toggle('hidden', !m.farm);
  $('dialog').classList.remove('hidden');
}
$('dlgClose').onclick = () => $('dialog').classList.add('hidden');
$('dlgShop').onclick = () => { $('dialog').classList.add('hidden'); renderShop(); $('shop').classList.remove('hidden'); };
$('dlgFarm').onclick = () => { $('dialog').classList.add('hidden'); openFarmShop(); };
$('dlgCafe').onclick = () => { $('dialog').classList.add('hidden'); openCafeMenu(); };
$('dlgPhone').onclick = () => { $('dialog').classList.add('hidden'); openPhone('linh'); };
document.querySelectorAll('.panel .close').forEach(b => b.onclick = () => b.closest('.panel').classList.add('hidden'));

function renderShop() {
  $('shopSell').innerHTML = Object.entries(ITEMS).filter(([, it]) => !it.drink).map(([k, it]) => {
    const have = inv.inv[k] || 0;
    return `<div class="list-group-item d-flex align-items-center gap-2"><span class="flex-grow-1">${esc(it.icon)} ${esc(it.name)} <span class="badge text-bg-secondary">${esc(have)}</span> <small class="text-body-secondary">${vnd(esc(it.price))}/cái</small></span>
      <button class="btn btn-sm btn-outline-warning" data-sell="${esc(k)}" data-q="1" ${have ? '' : 'disabled'}>Bán 1</button>
      <button class="btn btn-sm btn-gold" data-sell="${esc(k)}" data-q="${esc(have)}" ${have ? '' : 'disabled'}>Bán hết</button></div>`;
  }).join('');
  $('shopHats').innerHTML = Object.entries(HATS).map(([k, h]) => {
    const owned = inv.hats.includes(k), worn = inv.hat === k;
    const label = worn ? 'Đang đội' : owned ? 'Đội' : `Mua ${vnd(esc(h.price))}`;
    return `<div class="list-group-item d-flex align-items-center gap-2"><span class="flex-grow-1">${esc(h.name)}</span><button class="btn btn-sm ${worn ? 'btn-success' : owned ? 'btn-outline-light' : 'btn-gold'}" data-hat="${esc(k)}" ${worn || (!owned && inv.gold < h.price) ? 'disabled' : ''}>${label}</button></div>`;
  }).join('');
}
$('shop').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sell) net({ t: 'sell', item: b.dataset.sell, qty: Math.max(1, parseInt(b.dataset.q, 10) || 1) });
  if (b.dataset.hat) net({ t: 'buyhat', hat: b.dataset.hat });
};

// ---------------- Trại Gió Lành: hạt giống, thú cưng ----------------
const loveTxt = n => '❤'.repeat(Math.round((n | 0) / 20)) + '♡'.repeat(5 - Math.round((n | 0) / 20));
function openFarmShop() { renderFarmShop(); $('farmShop').classList.remove('hidden'); }
function renderFarmShop() {
  const nearFarmer = Object.keys(ents).some(id => info[id] && info[id].npc && info[id].id === 'n11' && Math.hypot(ents[id].x - me.x, ents[id].y - me.y) < 3.5);
  $('farmSeeds').innerHTML = Object.entries(CROPS).map(([k, c]) => {
    const it = ITEMS[c.seed] || {}, have = inv.inv[c.seed] || 0, mins = Math.round(c.ms / 60000);
    return `<div class="list-group-item d-flex align-items-center gap-2"><span class="flex-grow-1">${esc(it.icon || '🌱')} ${esc(c.name)} <span class="badge text-bg-secondary">${esc(have)}</span> <small class="text-body-secondary">${vnd(c.cost)}/hạt · chín sau ~${esc(mins)} phút</small></span>
      <button class="btn btn-sm btn-outline-warning" data-seed="${esc(k)}" data-q="1" ${nearFarmer && inv.gold >= c.cost ? '' : 'disabled'}>Mua 1</button>
      <button class="btn btn-sm btn-gold" data-seed="${esc(k)}" data-q="5" ${nearFarmer && inv.gold >= c.cost * 5 ? '' : 'disabled'}>Mua 5</button></div>`;
  }).join('');
  $('farmPets').innerHTML = Object.entries(PETS).map(([k, p]) => {
    const owned = Object.prototype.hasOwnProperty.call(myPets.own, k), out = myPets.out === k;
    const btn = !owned ? `<button class="btn btn-sm btn-gold" data-buypet="${esc(k)}" ${nearFarmer && inv.gold >= p.price ? '' : 'disabled'}>Nhận nuôi ${vnd(p.price)}</button>`
      : out ? '<button class="btn btn-sm btn-outline-light" data-petout="">Để ở nhà</button>' : `<button class="btn btn-sm btn-success" data-petout="${esc(k)}">Dắt theo</button>`;
    const food = p.food.map(f => (ITEMS[f] || {}).icon || '').join(' ');
    return `<div class="list-group-item d-flex align-items-center gap-2"><span class="flex-grow-1">${esc(p.icon)} ${esc(p.name)} ${owned ? `<span class="pet-love" title="Độ thân thiết">${esc(loveTxt(myPets.own[k]))}</span>` : ''} <small class="text-body-secondary">thích ăn ${esc(food)}</small></span>${btn}</div>`;
  }).join('');
  $('farmPetAct').classList.toggle('hidden', !myPets.out);
  $('farmNote').textContent = nearFarmer ? 'Gieo hạt: đứng cạnh ô đất nâu ở ruộng và nhấn E (hoặc chạm vào ô). Tưới nước: nhấn E lần nữa khi cây đang lớn.' : 'Mua hạt và nhận nuôi thú cưng khi đứng gần Bác Nông. Dắt thú cưng, vuốt ve, cho ăn thì ở đâu cũng được.';
}
$('farmShop').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.seed) net({ t: 'buyseed', crop: b.dataset.seed, qty: Math.max(1, parseInt(b.dataset.q, 10) || 1) });
  if (b.dataset.buypet) net({ t: 'buypet', kind: b.dataset.buypet });
  if ('petout' in b.dataset) net({ t: 'petout', kind: b.dataset.petout || null });
  if (b.id === 'petPat') net({ t: 'petpat' });
  if (b.id === 'petFeed') net({ t: 'petfeed' });
};
$('btnPets').onclick = () => openFarmShop();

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
  if (document.activeElement === $('phInput')) {
    if (e.key === 'Enter') { e.preventDefault(); sendSms(); } else if (e.key === 'Escape') { $('phInput').blur(); phView === 'home' ? closePhone() : setView('home'); }
    return;
  }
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
  if (e.key === 'Enter') { e.preventDefault(); if (chatCollapsed()) setChat(false); chatInput.focus(); return; }
  if (e.key === 'Escape') { document.querySelectorAll('.panel, #dialog').forEach(p => p.classList.add('hidden')); closePhone(); return; }
  if (k === 'e') { e.preventDefault(); interact(); return; }
  if (k === ' ') { e.preventDefault(); if (!e.repeat) spaceDown(e); return; }
  if (DIRKEY[k] && !e.repeat) { e.preventDefault(); dirTap(DIRKEY[k]); keys[k] = true; if (me.fly && me.fly.glide) chordCheck(); }
  if (k === 'p' && !e.repeat) { e.preventDefault(); phoneOpen() ? closePhone() : openPhone(); return; }
  if (k === 'h') { $('help').classList.toggle('hidden'); return; }
  if (k === 'i' && !e.repeat) { $('bag').classList.contains('hidden') ? openBag() : $('bag').classList.add('hidden'); return; }
  if (k === 'm') { toggleMini(); return; }
  if (k === 'g' && !e.repeat) { toggle3d(); return; }
  if (k === 'b' && !e.repeat) { if (isAdmin) toggleBuild(); return; }
  if (e.key === 'Shift' && !e.repeat) { dashKey(); return; }
  if (pov.on && (k === 'q' || k === 'x')) { keys[k] = true; return; } // POV: giữ Q/X để quay đầu liên tục
  if (k === 'r') { if (pov.on) setPitch(pov.pitch - 0.08); else setTilt(camera.tiltT + 0.1); return; }
  if (k === 'f') { if (pov.on) setPitch(pov.pitch + 0.08); else setTilt(camera.tiltT - 0.1); return; }
  if (k === 'v' && !e.repeat) { cycleTilt(); return; }
  if (k === 'q' && !e.repeat) { stepYaw(-1); return; }
  if (k === 'x' && !e.repeat) { stepYaw(1); return; }
  if (k === 'c' && !e.repeat) { resetYaw(); toast('🧭 Về hướng Bắc'); return; }
  if ((k === '+' || k === '=') && !e.repeat) { stepZoom(1); return; }
  if (k === '-' && !e.repeat) { stepZoom(-1); return; }
  if (k === '/') { e.preventDefault(); if (chatCollapsed()) setChat(false); chatInput.focus(); chatInput.value = '/'; return; }
  keys[k] = true;
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys[k] = false; if (k === ' ') spaceUp(); if (pov.on && (k === 'q' || k === 'x')) setYaw(camera.yawT, true); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; spaceUp(); });
chatInput.addEventListener('focus', () => { for (const k in keys) keys[k] = false; setTyping(true); });
chatInput.addEventListener('blur', () => setTyping(false));
// Đang gõ chat trên điện thoại: ẩn cần điều khiển và các nút, đặt khung chat ngay trên bàn phím (theo visualViewport),
// để bàn phím iOS/Android thu nhỏ màn hình cũng không có gì đè lên ô nhập và tin nhắn
let typing = false;
function placeChat() {
  const vv = window.visualViewport, ch = $('chat'); if (!typing || !vv) return;
  const gap = Math.max(0, innerHeight - (vv.offsetTop + vv.height)); // phần màn hình bàn phím đang che
  ch.style.bottom = (gap + 8) + 'px';
  ch.style.setProperty('--log-h', Math.max(60, Math.min(220, vv.height * 0.42)) + 'px');
}
function setTyping(on) {
  typing = on; document.body.classList.toggle('typing', on);
  if (on) { if (chatCollapsed()) setChat(false); if (stickOn) stickEnd(); placeChat(); setTimeout(placeChat, 350); $('log').scrollTop = $('log').scrollHeight; }
  else { $('chat').style.bottom = ''; $('chat').style.removeProperty('--log-h'); }
}
if (window.visualViewport) { visualViewport.addEventListener('resize', placeChat); visualViewport.addEventListener('scroll', placeChat); }

let cam = { x: 0, y: 0 };           // gốc vẽ cho art.js (pixel thế giới ở góc trên trái màn hình)
function toggleMini() { showMini = !showMini; mini.classList.toggle('hidden', !showMini); }
function toast(text) {
  const el = $('toast'); el.textContent = text; el.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 1400);
}

// ---------------- Độ cao (trục Z) ----------------
// Độ cao sinh từ bản đồ: càng xa bờ càng cao (có nhiễu tạo đồi), khu thị trấn ở giữa được san phẳng.
let ZM = null, landArea = 0, peak = 0;
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
function buildHeight() {
  const N = W * H;
  ZM = new Uint8Array(N); landArea = 0; peak = 0;
  const dist = new Int16Array(N).fill(-1), q = [];
  const isWater = i => map[i] === T.WATER || map[i] === T.BRIDGE;
  for (let i = 0; i < N; i++) { if (isWater(i)) { dist[i] = 0; q.push(i); } else landArea++; }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx; if (dist[j] < 0) { dist[j] = dist[i] + 1; q.push(j); }
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (isWater(i)) continue;
    const s = Math.min(1, dist[i] / 18), dome = s * s * (3 - 2 * s);
    const n = vnoise(x / 10, y / 10) * 0.65 + vnoise(x / 4.5 + 50, y / 4.5) * 0.35;
    const town = Math.min(1, Math.max(0, (Math.hypot(x - W / 2, y - H / 2) - 26) / 12));
    ZM[i] = Math.max(0, Math.min(8, Math.round((dome * 4.4 + (n - 0.42) * 9 * dome) * town)));
  }
  for (let pass = 0; pass < 12; pass++) { // làm mượt: hai ô kề nhau chênh nhau tối đa 1 bậc
    let changed = false;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let z = ZM[i];
      if (x > 0) z = Math.min(z, ZM[i - 1] + 1);
      if (x < W - 1) z = Math.min(z, ZM[i + 1] + 1);
      if (y > 0) z = Math.min(z, ZM[i - W] + 1);
      if (y < H - 1) z = Math.min(z, ZM[i + W] + 1);
      if (z !== ZM[i]) { ZM[i] = z; changed = true; }
    }
    if (!changed) break;
  }
  for (let i = 0; i < N; i++) if (ZM[i] > peak) peak = ZM[i];
}
function zAt(x, y) { // nội suy độ cao tại vị trí bất kỳ (đơn vị: bậc, 1 bậc = 1 m); trong nhà: độ cao bậc thang (0 ở sàn)
  if (x >= IXc) return Math.max(0, stairH(x, y - 0.15)) / 0.5; // R3D.HS = 0.5 m mỗi bậc; lỗ cầu thang đi xuống: vẽ ở mặt sàn, không chìm qua sàn
  if (!ZM) return 0;
  const u = x - 0.5, v = y - 0.5, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
  const g = (a, b) => (a < 0 || b < 0 || a >= W || b >= H) ? 0 : ZM[b * W + a];
  return g(i, j) * (1 - fx) * (1 - fy) + g(i + 1, j) * fx * (1 - fy) + g(i, j + 1) * (1 - fx) * fy + g(i + 1, j + 1) * fx * fy;
}
const tz = (x, y) => (ZM && x >= 0 && y >= 0 && x < W && y < H) ? ZM[y * W + x] : 0; // độ cao của một ô

// =============================================================
//  KHỐI CAMERA / GÓC NHÌN
//  - zoom: chỉ trong khoảng ZMIN..ZMAX, cuộn chuột nhảy từng nấc, chuyển động mượt + mờ (blur) khi đang zoom
//  - tilt (độ nghiêng) 0..1: 0 = nhìn thẳng từ trên xuống, 1 = góc thấp.
//      Mặt đất co lại theo trục Y (KY) còn độ cao Z được kéo dài ra (KZ) => đồi núi nổi khối rõ hơn.
//  - đứng ở chỗ càng cao, tầm nhìn càng xa (tự thu nhỏ nhẹ theo độ cao Z của nhân vật)
//  - yaw (góc xoay quanh trục đứng): chuột phải kéo trái/phải, Q/X, hai ngón xoay; C hoặc nút la bàn: về hướng Bắc.
//      Mặt đất xoay thật, còn cây/nhà/nhân vật là "tấm đứng" luôn quay mặt về camera (kiểu sách pop-up).
//  Phép chiếu: (rx, ry) = xoay(x − camX, y − camY, yaw)
//              màn hình X = rx·TS,  màn hình Y = ry·TS·KY − (z − camZ)·LVL·KZ
//  Chiều sâu (thứ tự vẽ) = ry: vật nào ở "xa" camera hơn thì vẽ trước.
// =============================================================
const ZOOMS = [0.9, 1.1, 1.3, 1.5, 1.75, 2.0], ZMIN = ZOOMS[0], ZMAX = ZOOMS[ZOOMS.length - 1];
const TILTS = [[0, 'Nhìn thẳng từ trên'], [0.5, 'Góc nghiêng 3/4'], [1, 'Góc thấp — thấy rõ đồi núi']];
const clampZ = v => Math.max(ZMIN, Math.min(ZMAX, +v || 1.3));
const clamp01 = v => Math.max(0, Math.min(1, +v || 0));
const z0 = clampZ(readJSON('dgl_zoom') || (innerWidth < 640 ? 1.1 : 1.5)), t0 = clamp01(readJSON('dgl_tilt') ?? 0.5);
const a0 = Number.isFinite(readJSON('dgl_yaw')) ? readJSON('dgl_yaw') % TAU : 0;
const camera = { x: 0, y: 0, z: 0, zoom: z0, zoomT: z0, tilt: t0, tiltT: t0, yaw: a0, yawT: a0, blur: 0, init: false, high: false };
let YS = Math.sin(a0), YC = Math.cos(a0), lastYawCss = '';
const pov = { on: false, pitch: 0.06 }; // góc nhìn thứ nhất (pov.js): pitch > 0 = cúi nhìn xuống
const RS = { k: 1, ema: 8, t: 0 }; // tự hạ độ nét khi máy vẽ chậm (chế độ nhìn từ trên)
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
let Z = z0, KY = 1, KZ = 1, VW = 0, VH = 0, lastBlur = 0;
function setZoom(v, quiet) {
  camera.zoomT = clampZ(v);
  try { localStorage.setItem('dgl_zoom', JSON.stringify(camera.zoomT)); } catch { /* bỏ qua */ }
  if (!quiet) toast(`🔍 Zoom ${camera.zoomT.toFixed(2)}×${camera.zoomT >= ZMAX ? ' (tối đa)' : camera.zoomT <= ZMIN ? ' (tối thiểu)' : ''}`);
}
function stepZoom(dir) {
  let i = ZOOMS.findIndex(z => z >= camera.zoomT - 0.01); if (i < 0) i = ZOOMS.length - 1;
  if (dir < 0 && ZOOMS[i] > camera.zoomT + 0.01) i--;
  setZoom(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + dir))]);
}
function setTilt(v, quiet) {
  camera.tiltT = clamp01(v);
  try { localStorage.setItem('dgl_tilt', JSON.stringify(camera.tiltT)); } catch { /* bỏ qua */ }
  if (!quiet) toast(`🎥 Góc nhìn ${Math.round(camera.tiltT * 100)}%`);
}
function setYaw(v, quiet) {
  camera.yawT = v;
  try { localStorage.setItem('dgl_yaw', JSON.stringify(Math.round((v % TAU) * 1000) / 1000)); } catch { /* bỏ qua */ }
  if (!quiet) toast('🧭 Đang nhìn về hướng ' + heading());
}
function stepYaw(dir) { // xoay từng nấc 45°, bắt về nấc gần nhất cho thẳng hàng
  if (roomAt(me.x) && !pov.on) return toast('🏠 Trong nhà góc xoay cố định');
  const q = Math.PI / 4; setYaw(Math.round(camera.yawT / q) * q + dir * q);
}
function resetYaw() { setYaw(Math.round(camera.yawT / TAU) * TAU); }
function heading() { // hướng mà phía trên màn hình đang chỉ tới
  const a = (((Math.atan2(-YS, YC) * 180 / Math.PI) % 360) + 360) % 360; // 0 = Bắc, 90 = Đông
  return ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'][Math.round(a / 45) % 8];
}
// đổi vector "màn hình" (phím, cần điều khiển) sang hướng trong thế giới đã xoay
const toWorld = (vx, vy) => [vx * YC + vy * YS, -vx * YS + vy * YC];
// hướng hiển thị của nhân vật (hướng thật trong thế giới -> hướng trên màn hình)
function sdirV(a, b) { const sx = a * YC - b * YS, sy = a * YS + b * YC; return Math.abs(sx) > Math.abs(sy) + 1e-6 ? (sx > 0 ? 'right' : 'left') : (sy > 0 ? 'down' : 'up'); }
const sdir = d => (YS === 0 && YC === 1) ? d : sdirV(...(DIRV[d] || DIRV.down));
function setPitch(v) { pov.pitch = Math.max(-0.42, Math.min(0.55, v)); }
function setPov(on) { // bật/tắt góc nhìn thứ nhất, chuyển cảnh mờ dần
  if (on === (pov.want ?? pov.on) || !myId) return;
  pov.want = on; // đang chuyển cảnh: bấm thêm không bật/tắt chồng lên nhau
  fadeSwap(() => {
    pov.on = on; pov.want = null; cv.classList.toggle('pov', on); $('btnPov').classList.toggle('on', on); hideTip(); me.steer = null;
    if (on) { pov.pitch = 0.06; toast('👁️ Góc nhìn thứ nhất · chuột phải kéo để nhìn quanh · giữ Q/X quay đầu · V đổi góc'); }
    else toast('🎥 Về góc nhìn từ trên cao');
  });
}
function cycleTilt() { // trên cao -> 3/4 -> góc thấp -> góc nhìn thứ nhất -> ...
  if (pov.want != null) return;
  if (pov.on) { setPov(false); setTilt(TILTS[0][0], true); return; }
  if (camera.tiltT >= TILTS[TILTS.length - 1][0] - 0.05) { setPov(true); return; }
  const i = TILTS.findIndex(([t]) => t > camera.tiltT + 0.05), [t, name] = TILTS[i < 0 ? 0 : i];
  setTilt(t, true); toast('🎥 ' + name);
}
function camStep(dt) {
  const e = r => 1 - Math.exp(-dt * r);
  const prev = camera.zoom, mz = zAt(me.x, me.y);
  camera.zoom += (camera.zoomT - camera.zoom) * e(7);
  camera.tilt += (camera.tiltT - camera.tilt) * e(5);
  // trong nhà luôn nhìn thẳng hướng Bắc; ngoài trời đi tới góc đã chọn theo đường ngắn nhất
  const yt = roomAt(me.x) && !pov.on ? Math.round(camera.yaw / TAU) * TAU : camera.yawT + Math.round((camera.yaw - camera.yawT) / TAU) * TAU;
  camera.yaw += (yt - camera.yaw) * e(pov.on ? 16 : 8); if (Math.abs(yt - camera.yaw) < 1e-4) camera.yaw = yt;
  YS = Math.sin(camera.yaw); YC = Math.cos(camera.yaw);
  if (Math.abs(YS) < 1e-6) YS = 0; if (Math.abs(YC - 1) < 1e-9) YC = 1;
  const yc = `rotate(${Math.round(-camera.yaw * 180 / Math.PI)}deg)`;
  if (yc !== lastYawCss) { lastYawCss = yc; $('yawIco').style.transform = yc; }
  if (!camera.init || Math.hypot(me.x - camera.x, me.y - 0.6 - camera.y) > 12) { camera.x = me.x; camera.y = me.y - 0.6; camera.z = mz; camera.init = true; }
  camera.x += (me.x - camera.x) * e(9); camera.y += (me.y - 0.6 - camera.y) * e(9); camera.z += (mz - camera.z) * e(6);
  KY = 1 - 0.5 * camera.tilt; KZ = 0.75 + 1.3 * camera.tilt; // nghiêng sâu hơn: mặt đất co nhiều, đồi dựng cao
  Z = pov.on || R3D.on ? 1 : Math.max(0.6, camera.zoom * (1 - 0.035 * camera.z)); // POV: zoom đổi góc mở ống kính (FOV)
  if (mz >= 6 && !camera.high) { camera.high = true; toast('⛰️ Điểm ngắm cảnh! Đứng trên cao nhìn được xa hơn'); }
  else if (mz < 4) camera.high = false;
  // mờ chuyển động: càng zoom nhanh càng mờ, rồi rõ dần lại
  const rate = Math.abs(camera.zoom - prev) / Math.max(dt, 1e-3) / camera.zoom, target = Math.min(4, rate * 5);
  camera.blur += (target - camera.blur) * e(target > camera.blur ? 20 : 7);
  const b = camera.blur < 0.1 ? 0 : Math.round(camera.blur * 10) / 10;
  if (REDUCED || R3D.on) return;
  if (b !== lastBlur) { cv.style.filter = b ? `blur(${b}px)` : ''; lastBlur = b; }
}
// ---- Cầu thang trong nhà ở 2D: mỗi bậc là một khối thật, cao đúng bằng độ cao chân nhân vật (stairH) ----
// Trước đây cả cầu thang là một hình vẽ phẳng sắp theo hàng cuối cùng, nên người đang đi trên bậc bị hình cầu thang che
// và trông như lơ lửng. Giờ mỗi bậc được sắp chiều sâu riêng: bậc phía sau vẽ trước, người đứng trên bậc vẽ đè lên.
const STAIR_STEP = 0.2; // m mỗi bậc
function stairBlocks(st) { // [x0, y0, x1, y1, h (m)] theo toạ độ thế giới
  const [axis, p0, p1, h0, h1] = st.ramp, out = [], lo = axis === 'x' ? st.x : st.y, hi = lo + (axis === 'x' ? st.w : st.h);
  const box = (a, b, h) => { a = Math.max(lo, a); b = Math.min(hi, b); if (b - a > 1e-3 && h > 0.01) out.push(axis === 'x' ? [a, st.y, b, st.y + st.h, h] : [st.x, a, st.x + st.w, b, h]); };
  const pa = Math.min(p0, p1), pb = Math.max(p0, p1), n = Math.max(1, Math.round(Math.abs(h1 - h0) / STAIR_STEP));
  box(lo, pa, p0 < p1 ? h0 : h1); box(pb, hi, p0 < p1 ? h1 : h0); // phần phẳng (chiếu nghỉ)
  for (let i = 0; i < n; i++) { const a = p0 + (p1 - p0) * i / n, b = p0 + (p1 - p0) * (i + 1) / n; box(Math.min(a, b), Math.max(a, b), h0 + (h1 - h0) * (i + 0.5) / n); }
  return out;
}
function drawPrism(x0, y0, x1, y1, z, col) { // khối hộp từ sàn lên độ cao z (bậc): các mặt đứng quay về camera rồi mặt trên
  const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], quad = (A, B, C, D) => { ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...B); ctx.lineTo(...C); ctx.lineTo(...D); ctx.closePath(); ctx.fill(); ctx.stroke(); };
  ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(74,51,38,0.55)'; ctx.lineJoin = 'round';
  for (const [a, b, nx, ny, lum] of [[0, 1, 0, -1, 0.86], [1, 2, 1, 0, 0.8], [2, 3, 0, 1, 0.74], [3, 0, -1, 0, 0.8]]) {
    if (nx * YS + ny * YC <= 0.02) continue;
    ctx.fillStyle = shade(col, lum); quad(P(c[a][0], c[a][1], 0), P(c[b][0], c[b][1], 0), P(c[b][0], c[b][1], z), P(c[a][0], c[a][1], z));
  }
  ctx.fillStyle = col; quad(P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z));
}
function pushStairs(room, ax, ay, draws) {
  const st = room.stairs && room.stairs.find(s => s.ramp && s.x === ax && s.y === ay);
  if (!st || Math.max(st.ramp[3], st.ramp[4]) <= 0) return false; // lỗ cầu thang đi xuống: giữ hình vẽ cũ
  const minD = (x0, y0, x1, y1) => Math.min(depth(x0, y0), depth(x1, y0), depth(x0, y1), depth(x1, y1));
  stairBlocks(st).forEach(([x0, y0, x1, y1, h], i) => draws.push([minD(x0, y0, x1, y1) - 0.001, () => drawPrism(x0, y0, x1, y1, h / 0.5, i % 2 ? '#c79a62' : '#d6a96f')]));
  // lan can ở cạnh hở (cạnh kề sàn, không kề tường hay cầu thang khác), cao 1 m trên mặt bậc
  const [axis, p0, p1, h0, h1] = st.ramp, hAt = p => h0 + (h1 - h0) * Math.max(0, Math.min(1, (p - p0) / (p1 - p0)));
  const lo = axis === 'x' ? st.x : st.y, hi = lo + (axis === 'x' ? st.w : st.h);
  const sides = axis === 'x' ? [[st.y, st.y - 1], [st.y + st.h, st.y + st.h]] : [[st.x, st.x - 1], [st.x + st.w, st.x + st.w]];
  for (const [e, nb] of sides) {
    const runs = []; // các đoạn liên tiếp có ô bên cạnh là sàn trống (chỗ nối với vế cầu thang khác thì để hở)
    for (let p = lo; p < hi; p++) { const t = axis === 'x' ? tileAt(p, nb) : tileAt(nb, p), open = t !== T.WALL && t !== T.STAIRS; if (!open) continue; const r = runs[runs.length - 1]; if (r && r[1] === p) r[1] = p + 1; else runs.push([p, p + 1]); }
    const pt = (p, dz) => axis === 'x' ? P(p, e, hAt(p) / 0.5 + dz) : P(e, p, hAt(p) / 0.5 + dz);
    for (const [a, b] of runs) {
      const d = axis === 'x' ? Math.max(depth(a, e), depth(b, e)) : Math.max(depth(e, a), depth(e, b));
      draws.push([d + 0.001, () => {
        ctx.strokeStyle = '#3a3a44'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath();
        for (let k = 0; k <= 8; k++) { const q = pt(a + (b - a) * k / 8, 2); k ? ctx.lineTo(...q) : ctx.moveTo(...q); }
        ctx.stroke(); ctx.lineWidth = 1.3; ctx.beginPath();
        const n = Math.max(1, Math.round(b - a)) * 2;
        for (let k = 0; k <= n; k++) { const p = a + 0.06 + (b - a - 0.12) * k / n; ctx.moveTo(...pt(p, 0)); ctx.lineTo(...pt(p, 2)); }
        ctx.stroke();
      }]);
    }
  }
  return true;
}
function P(x, y, z) { // thế giới -> màn hình (đơn vị điểm ảnh ảo)
  if (R3D.on) return R3D.project(x, y, z);
  if (pov.on) return povP(x, y, z);
  const dx = x - camera.x, dy = y - camera.y;
  return [(dx * YC - dy * YS) * TS + VW / 2, (dx * YS + dy * YC) * TS * KY - (z - camera.z) * LVL * KZ + VH / 2];
}
const depth = (x, y) => x * YS + y * YC;
// Vẽ một vật "đứng" (cây, nhà, nhân vật) có chân ở (x, y, z): dời nguyên khối tới vị trí chiếu.
// (bx, by): điểm trong hình vẽ gốc trùng với chân; kx: co ngang (nhà nhìn từ bên hông trông hẹp lại)
const up = (x, y, z, fn, bx = x, by = y, kx = 1) => () => {
  const [sx, sy] = P(x, y, z), ox = bx * TS - cam.x, oy = by * TS - cam.y;
  ctx.save(); ctx.translate(sx, sy); if (kx !== 1) ctx.scale(kx, 1); ctx.translate(-ox, -oy); fn(); ctx.restore();
};

$('btnZin').addEventListener('click', () => stepZoom(1));
$('btnZout').addEventListener('click', () => stepZoom(-1));
$('btnTilt').addEventListener('click', cycleTilt);
$('btnPov').addEventListener('click', () => setPov(!pov.on));
$('btnYaw').addEventListener('click', () => { resetYaw(); toast('🧭 Về hướng Bắc'); });
let wheelAcc = 0, wheelT = 0;
cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (e.shiftKey) { setTilt(camera.tiltT - Math.sign(e.deltaY) * 0.1); return; } // Shift + cuộn: đổi góc nhìn
  wheelAcc += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
  const t = performance.now();
  if (Math.abs(wheelAcc) >= 50 && t - wheelT > 150) { stepZoom(wheelAcc < 0 ? 1 : -1); wheelAcc = 0; wheelT = t; }
}, { passive: false });

// ---------------- Chuột / cảm ứng ----------------
// Chạm nhanh: chọn điểm đến · Giữ (hoặc kéo): đi theo con trỏ · Chạm đúp: lướt nhanh tới đó
// Hai ngón: zoom + xoay · Chuột phải kéo lên/xuống: nghiêng, kéo trái/phải: xoay quanh nhân vật
const ptrs = new Map(); let pinch = null, press = null, lastTap = null, tiltDrag = null;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!myId) return;
  if (e.pointerType === 'mouse' && e.button === 2) { tiltDrag = { x: e.clientX, y: e.clientY, t: camera.tiltT, a: camera.yawT, p: pov.pitch, room: !!roomAt(me.x) && !pov.on }; cv.classList.add('orbit'); hideTip(); return; }
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  try { cv.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), steer: false, touch: e.pointerType !== 'mouse', mc: pov.on && e.pointerType === 'mouse' && !roomAt(me.x) && !me.fly && !me.frozen };
  else { press = null; me.steer = null; const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: camera.zoomT, ang: Math.atan2(b.y - a.y, b.x - a.x), a: camera.yawT }; }
});
cv.addEventListener('pointermove', e => {
  if (tiltDrag) {
    if (pov.on) { setPitch(tiltDrag.p + (e.clientY - tiltDrag.y) / 420); camera.yawT = tiltDrag.a - (e.clientX - tiltDrag.x) / 260; return; } // nhìn quanh như game góc nhìn thứ nhất
    setTilt(tiltDrag.t + (tiltDrag.y - e.clientY) / 260, true);
    if (!tiltDrag.room) setYaw(tiltDrag.a + (e.clientX - tiltDrag.x) / 190, true);
    return;
  }
  const p = ptrs.get(e.pointerId);
  if (!p) { if (e.pointerType === 'mouse' && !e.buttons) hoverTip(e.clientX, e.clientY); return; }
  p.x = e.clientX; p.y = e.clientY;
  if (pinch && ptrs.size === 2) {
    const [a, b] = [...ptrs.values()]; setZoom(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, true);
    let da = Math.atan2(b.y - a.y, b.x - a.x) - pinch.ang; da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) > 0.18 && !roomAt(me.x)) setYaw(pinch.a + da - Math.sign(da) * 0.18, true); // vặn hai ngón để xoay
  }
  else if (press && e.pointerId === press.id) {
    if (press.touch && !press.steer && (pov.on || (R3D.on && !roomAt(me.x)))) { // cảm ứng: kéo một ngón để xoay camera (POV: nhìn quanh) — giữ yên >0,22s thì đi theo ngón tay
      if (!press.look && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) press.look = { x: e.clientX, y: e.clientY, a: camera.yawT, p: pov.pitch, t: camera.tiltT };
      if (press.look) {
        if (pov.on) { camera.yawT = press.look.a - (e.clientX - press.look.x) / 220; setPitch(press.look.p + (e.clientY - press.look.y) / 360); }
        else { setYaw(press.look.a + (e.clientX - press.look.x) / 170, true); setTilt(press.look.t + (press.look.y - e.clientY) / 300, true); }
      }
      return;
    }
    if (!press.steer && !press.mc && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) startSteer();
    if (press.steer) me.steer = { x: e.clientX, y: e.clientY };
  }
});
function startSteer() { press.steer = true; clearPath(); me.steer = { x: press.x, y: press.y }; }
function ptrUp(e) {
  if (tiltDrag && (e.pointerType !== 'mouse' || e.button === 2 || e.type === 'pointercancel')) { endOrbit(); return; }
  ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
  if (press && e.pointerId === press.id) {
    const was = press; press = null; me.steer = null;
    if (was.look) setYaw(camera.yawT, true);
    else if (was.mc) { // POV: nhả chuột — đủ lực (vùng đỏ sau vùng vàng) thì khinh công
      const p = Math.min(1, (performance.now() - was.t) / QC_MS); qcHide();
      if (e.type !== 'pointerup') return;
      if (p >= QC_RED) startGlide(); else if (p > QC_TAP) toast('💨 Chưa đủ lực — giữ chuột tới vùng ĐỎ rồi nhả'); else handleTap(e.clientX, e.clientY);
    }
    else if (!was.steer && e.type === 'pointerup') handleTap(e.clientX, e.clientY);
  }
}
cv.addEventListener('pointerup', ptrUp); cv.addEventListener('pointercancel', ptrUp);
addEventListener('pointerup', e => { if (tiltDrag && e.button === 2) endOrbit(); });
function endOrbit() { tiltDrag = null; cv.classList.remove('orbit'); setYaw(camera.yawT, true); }
cv.addEventListener('pointerleave', hideTip);
function handleTap(x, y) {
  const t = performance.now();
  const dq = doorRect; // chạm vào bảng "Vào <nhà>" phía trên cửa => vào luôn
  if (dq && t - dq.t < 200 && doorA > 0.5 && x / Z >= dq.x0 && x / Z <= dq.x1 && y / Z >= dq.y0 && y / Z <= dq.y1) { const dr = nearDoor(); if (dr) return enterDoor(dr); }
  if (lastTap && t - lastTap.t < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 40) {
    lastTap = null; const [wx, wy] = screenToWorld(x, y); dashToward(wx, wy); return;
  }
  lastTap = { t, x, y }; onTap(x, y);
}

function screenToWorld(sx, sy) { // đảo ngược phép chiếu (xoay + nghiêng + độ cao), lặp vài lần vì độ cao phụ thuộc vị trí
  if (R3D.on) return R3D.pick(sx, sy);
  if (pov.on) return povScreenToWorld(sx, sy);
  const rx = (sx / Z - VW / 2) / TS, vy = sy / Z - VH / 2;
  let wx = camera.x, wy = camera.y;
  for (let i = 0; i < 5; i++) {
    const ry = (vy + (zAt(wx, wy) - camera.z) * LVL * KZ) / (TS * KY);
    wx = camera.x + rx * YC + ry * YS; wy = camera.y - rx * YS + ry * YC;
  }
  return [wx, wy];
}
function onTap(sx, sy) {
  const [wx, wy] = screenToWorld(sx, sy), vx = sx / Z, vy = sy / Z;
  let best = pov.on && !R3D.on ? povHit(vx, vy) : null, bd = R3D.on ? 34 : 26;
  const cands = pov.on && !R3D.on ? [] : Object.entries(ents).map(([id, en]) => [id, en.x, en.y]).concat([[myId, me.x, me.y]]);
  for (const [id, x, y] of cands) {
    const [qx, qy] = P(x, y, zAt(x, y)), d = Math.hypot(qx - vx, qy - 22 - vy);
    if (d < bd) { bd = d; best = id; }
  }
  facingPick = { until: performance.now() + 3000, id: best && best !== myId && ents[best] ? best : null, x: wx, y: wy }; facingT = 0; // hiện tên thứ vừa chạm
  if (best && best !== myId && ents[best] && ents[best].npc) return goNpc(best); // người chơi: không mở hồ sơ, chỉ đi tới điểm chạm
  goTo(Math.floor(wx), Math.floor(wy));
}
mini.addEventListener('pointerdown', e => {
  if (!myId) return; e.preventDefault(); e.stopPropagation();
  if (roomAt(me.x)) return toast('🏠 Hãy ra khỏi nhà trước đã');
  const r = mini.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
  if (Math.hypot(u - 0.5, v - 0.5) > 0.5) return;
  goTo(Math.floor(u * W), Math.floor(v * H));
});

// ---------------- Tìm đường A* ----------------
// Chạy trên "khung" hiện tại: cả hòn đảo, hoặc căn phòng đang đứng trong đó
const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
const frameOf = x => { const r = roomAt(x); return r ? { ox: r.x0, oy: r.y0, w: r.w, h: r.h } : { ox: 0, oy: 0, w: W, h: H }; };
function findPath(sx, sy, goal, tx, ty) {
  const F = frameOf(sx), N = F.w * F.h;
  const inF = (x, y) => x >= F.ox && y >= F.oy && x < F.ox + F.w && y < F.oy + F.h;
  const okT = (x, y) => inF(x, y) && !SOLID.has(tileAt(x, y));
  const id = (x, y) => (y - F.oy) * F.w + (x - F.ox);
  if (!inF(sx, sy)) return null;
  const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N), heap = [];
  const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } }
    return top;
  };
  const hh = (x, y) => { const dx = Math.abs(x - tx), dy = Math.abs(y - ty); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const s = id(sx, sy); g[s] = 0; push(hh(sx, sy), s);
  while (heap.length) {
    const i = pop()[1]; if (done[i]) continue; done[i] = 1;
    const x = i % F.w + F.ox, y = ((i / F.w) | 0) + F.oy;
    if (goal(x, y)) { const out = []; for (let k = i; k !== s; k = from[k]) out.push([k % F.w + F.ox, ((k / F.w) | 0) + F.oy]); return out.reverse(); }
    for (const [dx, dy, c] of NB) {
      const nx = x + dx, ny = y + dy;
      if (!okT(nx, ny) || (dx && dy && (!okT(x + dx, y) || !okT(x, y + dy)))) continue;
      if (Math.abs(stairH(nx + 0.5, ny + 0.5) - stairH(x + 0.5, y + 0.5)) > 0.75) continue; // lên bậc thang chỉ theo lối chân cầu thang
      const j = id(nx, ny), ng = g[i] + c;
      if (ng < g[j]) { g[j] = ng; from[j] = i; push(ng + hh(nx, ny), j); }
    }
  }
  return null;
}
const myTile = () => [Math.floor(me.x), Math.floor(me.y - 0.15)];
function clearPath() { me.path = null; me.goal = null; me.dest = null; }
function bad(tx, ty) { fx.push({ x: tx + 0.5, y: ty + 0.5, k: 'bad', t: 0 }); }
function startPath(tiles, goal) {
  const [sx, sy] = myTile(), pts = [[sx, sy]]; let pdx = 0, pdy = 0, px = sx, py = sy;
  for (const [x, y] of tiles) { // gộp các bước cùng hướng thành một đoạn thẳng
    const dx = x - px, dy = y - py;
    if (pts.length > 1 && dx === pdx && dy === pdy) pts[pts.length - 1] = [x, y]; else pts.push([x, y]);
    pdx = dx; pdy = dy; px = x; py = y;
  }
  me.path = pts.map(([x, y]) => [x + 0.5, y + 0.5]); me.goal = goal; me.stuck = 0; me.dest = goal.dest || null;
  if (!tiles.length && !goal.npc && !goal.act) clearPath();
  else if (!tiles.length) { me.path = []; arrive(); }
}
function goTo(tx, ty) {
  const F = frameOf(me.x);
  if (tx < F.ox || ty < F.oy || tx >= F.ox + F.w || ty >= F.oy + F.h) return;
  const t = tileAt(tx, ty), solid = SOLID.has(t);
  if (solid && !HARVEST.has(t)) return bad(tx, ty);
  const [sx, sy] = myTile();
  const goal = solid ? (t === T.STAIRS ? (x, y) => Math.abs(x - tx) + Math.abs(y - ty) <= 2 : (x, y) => Math.abs(x - tx) + Math.abs(y - ty) === 1) : (x, y) => x === tx && y === ty; // cầu thang 2×2: chỉ cần đứng gần là được
  const path = findPath(sx, sy, goal, tx, ty);
  if (!path) return bad(tx, ty);
  if (!$('dialog').classList.contains('hidden')) $('dialog').classList.add('hidden');
  startPath(path, { tx, ty, act: HARVEST.has(t), dest: { x: tx + 0.5, y: ty + 0.5 } });
}
function goNpc(id, retry = 0) {
  const e = ents[id]; if (!e) return;
  const [sx, sy] = myTile();
  const path = findPath(sx, sy, (x, y) => Math.hypot(x + 0.5 - e.x, y + 0.6 - e.y) <= 2.2, Math.floor(e.x), Math.floor(e.y));
  if (!path) return bad(Math.floor(e.x), Math.floor(e.y));
  startPath(path, { npc: id, retry });
}
function face(tx, ty) {
  const dx = tx - me.x, dy = ty - (me.y - 0.15); me.fv = [dx, dy];
  me.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
}
function arrive() {
  const g = me.goal; clearPath(); me.vx = me.vy = 0; me.spd = 0;
  if (!g) return;
  net({ t: 'move', x: me.x, y: me.y, dir: me.dir, moving: false });
  if (g.npc) {
    const e = ents[g.npc];
    if (e && Math.hypot(e.x - me.x, e.y - me.y) < 2.6) { face(e.x, e.y); net({ t: 'talk', id: g.npc }); }
    else if (e && (g.retry || 0) < 2) goNpc(g.npc, (g.retry || 0) + 1); // NPC đã đi chỗ khác: đuổi theo
  } else if (g.act) { face(g.tx + 0.5, g.ty + 0.5); me.actT = 0.25; net({ t: 'act', x: g.tx, y: g.ty }); }
}

// ---------------- Nhảy, flash và tích lực ----------------
// Space: nhảy (đang giữ phím hướng thì bật xa theo hướng đó) · bấm một phím hướng 2 lần thật nhanh: flash theo hướng đó
// Giữ Space: tích lực, flash lúc đang giữ sẽ xa hơn (tối đa DASH.maxCharged ô); giữ tiếp thì tích lại cho cú flash sau.
// Chạm đúp màn hình / Shift: flash như cũ. Trên điện thoại: nút nhảy (giữ = tích lực), nút ⚡, gạt cần điều khiển 2 lần.
const JUMP_DUR = 0.52, JUMP_H = 26, JUMP_BOOST = 1.18; // giây bay, độ cao (px), hệ số tốc độ khi bật xa (server cho phép tới 1.2)
const DIRKEY = { w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right' };
const SCREENV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
let charge = null, lastDirTap = null, shake = 0;
const buzz = p => { if (!REDUCED && navigator.vibrate) try { navigator.vibrate(p); } catch { /* bỏ qua */ } }; // rung nhẹ (Android)
function chargePower() { return charge && DASH ? Math.min(1, (performance.now() - charge.t) / (DASH.chargeMs || 1200)) : 0; }
let lastJumpTap = 0, lastFlySpace = 0;
const jumpLbl = $('btnJump').querySelector('small'); // đang bay: nút NHẢY thành TĂNG TỐC
function spaceDown(ev) {
  if (!myId || me.frozen) return;
  const tt = ev && ev.timeStamp > 0 ? ev.timeStamp : performance.now(); // giờ của chính lần bấm (máy lag vẫn nhận đúng nhịp bấm 2 lần)
  if (me.fly) { // đang bay: chạm Space 2 lần liền = hạ cánh; giữ Space = bay cao và nhanh hơn
    if (tt - lastFlySpace < 380) { stopFly(); lastFlySpace = 0; return; }
    lastFlySpace = tt; me.fly.boost = true; return;
  }
  // bấm nhảy 2 lần liền (Space hoặc nút NHẢY) => lên mây bay lướt ngay, như nhau ở 2D, 3D và góc nhìn thứ nhất
  if (tt - lastJumpTap < 450 && !roomAt(me.x)) { lastJumpTap = 0; startFly(); return; }
  lastJumpTap = tt;
  if (!charge) { charge = { t: performance.now(), full: false }; net({ t: 'charge', on: 1 }); }
  jump();
}
function spaceUp() {
  if (me.fly) { me.fly.boost = false; $('btnJump').classList.remove('full'); }
  if (!charge) return;
  charge = null; net({ t: 'charge', on: 0 });
  $('btnJump').style.setProperty('--p', 0); $('btnJump').classList.remove('full');
}
function startFly() {
  if (roomAt(me.x) || me.fly || me.frozen) return;
  if (performance.now() - flyLandAt < 2600) return toast('☁️ Mây đang tụ lại, đợi chút rồi bay tiếp');
  charge = null; net({ t: 'charge', on: 0 }); clearPath(); me.steer = null; me.dash = null; me.trail = [];
  me.fly = { alt: 0, boost: false }; net({ t: 'fly', on: 1 });
  fx.push({ k: 'burst', x: me.x, y: me.y, t: 0, p: 0.8 }); fx.push({ k: 'dust', x: me.x, y: me.y, t: 0 });
  shake = Math.max(shake, 4); buzz([12, 30, 12]);
  toast('☁️ Lên mây! Giữ NHẢY: tăng tốc và bay cao dần · bấm nhảy 2 lần: hạ cánh');
}
// ---- Khinh công (POV): tụ lực bằng chuột -> vùng đỏ -> vọt lên 5 m rồi lướt xuống chậm; combo W+W, WD+WD... kéo dài và đẩy thêm ----
const FLY_MUL = 1.8, FLY_MUL_MAX = 3, FLY_ALT = 2.2, FLY_ALT_MAX = 6.5, FLY_RAMP = 1.1; // bay trên mây: tốc độ / độ cao thường và khi giữ NHẢY tối đa
const QC_MS = 1500, QC_RED = 0.7, QC_TAP = 0.2, GLIDE_UP = 0.55, GLIDE_DOWN = 4.2, GLIDE_H = 5;
let qcEl = null;
function qcShow(p) {
  if (!qcEl) { qcEl = document.createElement('div'); qcEl.id = 'qc'; qcEl.innerHTML = '<div class="qc-bar"><i class="g"></i><i class="y"></i><i class="r"></i><b></b></div><span></span>'; document.body.appendChild(qcEl); }
  qcEl.classList.add('show'); qcEl.firstChild.lastChild.style.width = (p * 100).toFixed(1) + '%';
  const z = p >= QC_RED ? 'r' : p >= 0.45 ? 'y' : 'g'; qcEl.dataset.z = z;
  qcEl.lastChild.textContent = z === 'r' ? 'NHẢ CHUỘT!' : z === 'y' ? 'Tụ thêm...' : 'Tụ lực';
}
function qcHide() { if (qcEl) qcEl.classList.remove('show'); }
function startGlide(soar) {
  if (roomAt(me.x) || me.fly || me.frozen) return;
  charge = null; net({ t: 'charge', on: 0 }); clearPath(); me.steer = null; me.dash = null; me.trail = [];
  me.fly = { alt: 0, boost: false, glide: { t: 0, combos: 0, soar: !!soar } }; net({ t: 'fly', on: 1 });
  fx.push({ k: 'burst', x: me.x, y: me.y, t: 0, p: 1 }); fx.push({ k: 'dust', x: me.x, y: me.y, t: 0 });
  shake = Math.max(shake, 6); buzz([14, 30, 14]);
  toast(soar ? '🕊️ Khinh công! Giữ nút để tăng tốc · chạm 2 lần để hạ cánh' : '🕊️ Khinh công! Vọt lên 5 m rồi lướt xuống · thêm combo W+W, WD+WD để lướt tiếp');
}
// tổ hợp phím hướng (nhấn cùng lúc rồi nhấn lại y như vậy trong 0,4 s)
let chordT = 0, lastChord = null;
const DIRSIG = { up: 'W', down: 'S', left: 'A', right: 'D' };
function chordCheck() {
  clearTimeout(chordT);
  chordT = setTimeout(() => {
    const held = ['up', 'down', 'left', 'right'].filter(d => Object.keys(DIRKEY).some(k => DIRKEY[k] === d && keys[k]));
    if (!held.length) return;
    const sig = held.join('+'), t = performance.now();
    if (lastChord && lastChord.sig === sig && t - lastChord.t < 420) { lastChord = null; glideCombo(held); } else lastChord = { sig, t };
  }, 45);
}
function glideCombo(dirs) {
  const g = me.fly && me.fly.glide; if (!g) return;
  if (g.combos >= 4) return toast('🕊️ Hết hơi — chỉ tối đa 4 combo mỗi lần bay');
  let sx = 0, sy = 0; for (const d of dirs) { sx += SCREENV[d][0]; sy += SCREENV[d][1]; }
  const [vx, vy] = toWorld(sx, sy), l = Math.hypot(vx, vy) || 1;
  g.combos++; g.t = Math.max(GLIDE_UP, g.t - 1.2); // lấy lại độ cao, kéo dài đường lướt
  me.fly.combo = { until: performance.now() + 750, vx: vx / l, vy: vy / l };
  fx.push({ k: 'burst', x: me.x, y: me.y, t: 0, p: 0.7 }); fx.push({ k: 'speed', t: 0, p: 0.8 });
  shake = Math.max(shake, 3); buzz(16);
  toast('💨 Combo ' + dirs.map(d => DIRSIG[d]).join('') + '×2 · ' + g.combos + '/4');
}
// "Biến ảo" theo dõi sự kiện phía trước: quét vài ô đối diện nhân vật, ghi vào facing và hiện ở thanh nhỏ
let facing = null, facingT = 0, facingEl = null, facingKey = '', facingPick = null;
// mô tả thứ nằm ở ô (tx, ty); px, py là điểm chính xác (để dò đèn đường), d là khoảng cách tới nhân vật
function describeTile(tx, ty, px, py, d, room) {
  if (room) {
    const f = room.furn.find(([, a, b, w, h]) => tx >= room.x0 + a && tx < room.x0 + a + w && ty >= room.y0 + b && ty < room.y0 + b + h);
    return f ? { kind: 'furn', title: FURN_NAME[f[0]] || '🪑 Đồ nội thất', hint: f[0] === 'stairs' ? 'bước lên bậc, đi hết là sang tầng kia' : room.theme === 'cafe' && CAFE_SEATS.has(f[0]) ? 'nhấn E / chạm để ngồi đợi đồ uống' : 'nhấn E khi đứng cạnh', d } : null;
  }
  const h = houses.find(h => tx >= h.x && tx < h.x + h.w && ty >= h.y && ty < h.y + h.h);
  if (h) { const dr = nearDoor(); return { kind: 'house', title: '🏠 ' + h.name, hint: dr && dr.h === h ? 'nhấn E để vào' : 'đi tới cửa để vào', d }; }
  if (lamps.some(lp => Math.hypot(lp.x - px, lp.y - py) < 0.8)) return { kind: 'lamp', title: '🏮 Đèn đường', hint: 'tự sáng khi trời tối', d };
  const t = tileAt(tx, ty);
  if (t === T.WATER) return { kind: 'water', title: '🌊 Biển', hint: me.fly ? 'bay lướt qua được' : 'không đi qua được — bay lướt hoặc đi cầu', d };
  if (t === T.SOIL) {
    const pl = plots.get(ty * W + tx), c = pl && CROPS[pl[1]], mine = pl && info[myId] && pl[4] === info[myId].name;
    if (!pl) return { kind: 'soil', title: '🟫 Ô ruộng trống', hint: (Object.keys(CROPS).some(k => (inv.inv[CROPS[k].seed] || 0) > 0) ? 'nhấn E để gieo hạt' : 'mua hạt ở Bác Nông'), d };
    const st = ['mầm non', 'đang lớn', 'sắp chín', 'chín rồi'][pl[2]] || '';
    return { kind: 'soil', title: `${pl[2] === 3 ? '🌾' : '🌱'} ${c ? c.name : 'Cây'} của ${mine ? 'bạn' : pl[4]} · ${st}`, hint: pl[2] === 3 ? (mine ? 'nhấn E để gặt' : 'chờ chủ ruộng gặt') : pl[3] ? 'đất còn ẩm' : 'nhấn E để tưới nước', d };
  }
  if (t === T.TREE || t === T.ROCK) return { kind: 'solid', title: t === T.TREE ? '🌳 Cây' : '🪨 Đá', hint: 'vật cản', d };
  return null;
}
function describeEnt(id, d) {
  const p = info[id]; if (!p) return null;
  return { kind: p.npc ? 'npc' : 'player', id, title: (p.npc ? '🧑‍🌾 ' : '🙂 ') + p.name, hint: p.npc ? (d < 2.2 ? 'nhấn E để trò chuyện' : 'lại gần để trò chuyện') : 'người chơi', d };
}
// "Biến ảo" theo dõi sự kiện phía trước: quét vài ô đối diện nhân vật, ghi vào facing (nút E thông minh dùng biến này).
// Thanh nhỏ trên màn hình chỉ hiện khi: vừa chạm chọn một thứ (3 giây), hoặc đang đứng thẳng mặt sát ngay nó.
function facingScan() {
  if (!myId) return;
  const [fx_, fy_] = me.fv || DIRV[me.dir] || [0, 1], l = Math.hypot(fx_, fy_) || 1, dx = fx_ / l, dy = fy_ / l, room = roomAt(me.x);
  let res = null, bd = 3.4;
  for (const id in ents) { // người / NPC phía trước (trong hình nón ~±35°)
    const en = ents[id], ex = en.x - me.x, ey = en.y - me.y, d = Math.hypot(ex, ey), c = (ex * dx + ey * dy) / d;
    if (!info[id] || d > bd || d < 0.1 || c < 0.82) continue;
    bd = d; res = describeEnt(id, d); res.cos = c;
  }
  for (let s = 0.7; s <= 3.2 && !res; s += 0.5) res = describeTile(Math.floor(me.x + dx * s), Math.floor(me.y + dy * s), me.x + dx * s, me.y + dy * s, s, room);
  facing = res; window.facing = res;
  let show = null;
  if (facingPick && performance.now() < facingPick.until) { // vừa chạm chọn
    const pk = facingPick;
    show = pk.id ? (ents[pk.id] ? describeEnt(pk.id, Math.hypot(ents[pk.id].x - me.x, ents[pk.id].y - me.y)) : null)
      : describeTile(Math.floor(pk.x), Math.floor(pk.y), pk.x, pk.y, Math.hypot(pk.x - me.x, pk.y - me.y), room);
  } else if (res && (res.cos ? res.cos > 0.94 && res.d < 2.4 : res.d <= 1.2)) show = res; // thẳng mặt, ngay trước mặt
  const key = show ? show.title + show.hint : '';
  if (key === facingKey) return; facingKey = key;
  if (!facingEl) {
    facingEl = document.createElement('div'); facingEl.id = 'facing'; document.body.appendChild(facingEl);
    facingEl.addEventListener('click', () => { const dr = nearDoor(); if (dr && facingEl.dataset.k === 'house') enterDoor(dr); else if (facingEl.dataset.act) interact(); });
  }
  facingEl.dataset.k = show ? show.kind : ''; facingEl.dataset.act = show && /nhấn E/.test(show.hint) ? '1' : '';
  if (!show) { facingEl.classList.remove('show'); return; }
  facingEl.replaceChildren(Object.assign(document.createElement('b'), { textContent: '👁 ' + show.title }), Object.assign(document.createElement('span'), { textContent: document.body.classList.contains('touch') ? show.hint.replace('nhấn E', 'chạm vào đây') : show.hint }));
  facingEl.classList.add('show');
}
let flyLandAt = 0; // server bắt nghỉ ~2,5 s sau mỗi lần hạ cánh
function stopFly() { if (!me.fly) return; me.fly = null; jumpLbl.textContent = 'NHẢY'; $('btnJump').style.setProperty('--p', 0); $('btnJump').classList.remove('full'); flyLandAt = performance.now(); net({ t: 'fly', on: 0 }); lastSent = ''; }
// Tạm ẩn chế độ 3D: chỉ dùng bộ vẽ 2D (và POV). Đổi thành true để bật lại nút 3D / phím G.
const ALLOW_3D = false;
function toggle3d() {
  if (!ALLOW_3D) return;
  if (!R3D.ok) return toast('Máy này không hỗ trợ 3D (WebGL)');
  R3D.setOn(!R3D.on); toast(R3D.on ? '🧊 Chế độ 3D' : '🖼️ Chế độ 2D');
}
function jump() {
  if (me.jump || me.frozen) return;
  if (roomAt(me.x) && tileAt(Math.floor(me.x), Math.floor(me.y - 0.15)) === T.MAT) return;
  me.jump = { t: 0, dur: JUMP_DUR, leap: !!(keys['a'] || keys['d'] || keys['w'] || keys['s'] || keys['arrowleft'] || keys['arrowright'] || keys['arrowup'] || keys['arrowdown']) };
  clearPath(); me.steer = null;
  net({ t: 'jump' });
  fx.push({ k: 'dust', x: me.x, y: me.y, t: 0 });
  buzz(10);
}
function dirTap(dir) {
  const t = performance.now();
  if (lastDirTap && lastDirTap.dir === dir && t - lastDirTap.t < 280) { lastDirTap = null; flashScreen(...SCREENV[dir]); return; }
  lastDirTap = { dir, t };
}
// flash theo một hướng trên màn hình (đổi sang hướng thế giới theo góc xoay camera)
function flashScreen(sx, sy) {
  if (!DASH) return;
  let [vx, vy] = toWorld(sx, sy); const l = Math.hypot(vx, vy) || 1; vx /= l; vy /= l;
  const reach = DASH.max + ((DASH.maxCharged || DASH.max) - DASH.max) * chargePower();
  dashToward(me.x + vx * reach, me.y + vy * reach);
}
function dashToward(wx, wy) {
  if (!DASH || me.dash || me.frozen || me.fly) return;
  if (performance.now() < (me.dashReady || 0)) return toast('⏳ Đang hồi sức flash...');
  let dx = wx - me.x, dy = wy - me.y; const d = Math.hypot(dx, dy);
  if (d < 0.4) return;
  dx /= d; dy /= d;
  const power = chargePower();
  const max = Math.min(DASH.max + ((DASH.maxCharged || DASH.max) - DASH.max) * power, d);
  let ex = me.x, ey = me.y;
  for (let s = 0.2; s <= max + 1e-6; s += 0.2) { const nx = me.x + dx * s, ny = me.y + dy * s; if (!canStep(ex, ey, nx, ny)) break; ex = nx; ey = ny; }
  if (Math.hypot(ex - me.x, ey - me.y) < 0.6) return bad(Math.floor(me.x + dx), Math.floor(me.y + dy));
  ex = Math.round(ex * 100) / 100; ey = Math.round(ey * 100) / 100;
  clearPath(); me.steer = null;
  net({ t: 'dash', x: ex, y: ey });
  me.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); me.fv = [dx, dy];
  me.dash = { x0: me.x, y0: me.y, x1: ex, y1: ey, t: 0, dur: 0.2 + 0.14 * power, p: power };
  me.dashReady = performance.now() + DASH.cd + 60;
  fx.push({ k: 'dash', x: me.x, y: me.y, x1: ex, y1: ey, t: 0, p: power, me: 1 });
  if (power > 0.3) { fx.push({ k: 'burst', x: me.x, y: me.y, t: 0, p: power }); fx.push({ k: 'speed', t: 0, p: power }); }
  shake = Math.max(shake, 2 + power * 6);
  buzz(power > 0.95 ? [18, 30, 26] : power > 0.3 ? 22 : 12);
  if (charge) { charge.t = performance.now(); charge.full = false; } // còn giữ Space: tích lại cho cú flash tiếp theo
}
function dashKey() {
  let vx = 0, vy = 0;
  if (keys['a'] || keys['arrowleft']) vx -= 1; if (keys['d'] || keys['arrowright']) vx += 1;
  if (keys['w'] || keys['arrowup']) vy -= 1; if (keys['s'] || keys['arrowdown']) vy += 1;
  if (vx || vy) flashScreen(vx, vy);
  else { const [wx, wy] = me.fv || DIRV[me.dir]; const l = Math.hypot(wx, wy) || 1, r = DASH.max + ((DASH.maxCharged || DASH.max) - DASH.max) * chargePower(); dashToward(me.x + wx / l * r, me.y + wy / l * r); }
}
// Chuyển cảnh vào/ra nhà: mờ dần + nhoè rồi hiện lại
function fadeSwap(fn) {
  me.frozen = true; hideTip(); $('fade').classList.add('on');
  setTimeout(() => { fn(); setTimeout(() => { $('fade').classList.remove('on'); me.frozen = false; }, 90); }, 330);
}

// Cửa nhà gần nhất (đứng trước bậc cửa) — dùng cho gợi ý phím E và cho phím E
function nearDoor() {
  if (roomAt(me.x) || !myId) return null;
  let best = null, bd = 1.45;
  for (const h of houses) { const d = Math.hypot(me.x - (h.doorX + 0.5), me.y - (h.doorY + 1.25)); if (d < bd) { bd = d; best = h; } }
  return best && { h: best, d: bd };
}
let doorH = null, doorA = 0, doorPush = 0, doorRect = null, lastIndoor = 0;
function enterDoor(dr) { // vào nhà: quay mặt về cửa rồi mở
  if (!dr || performance.now() - (dr.h.enterT || 0) < 900) return; dr.h.enterT = performance.now();
  face(dr.h.doorX + 0.5, dr.h.doorY + 0.5); me.actT = 0.25; doorA = 1.4; doorPush = 0;
  net({ t: 'act', x: dr.h.doorX, y: dr.h.doorY });
}
// đi thẳng vào cửa (đẩy cần / phím về phía cửa ~0,2 giây) => tự vào, không cần bấm E. Vừa ra khỏi nhà thì chờ 1,5 giây.
function doorWalkIn(dt) {
  const dr = nearDoor(), now = performance.now();
  if (roomAt(me.x)) { lastIndoor = now; doorPush = 0; return; }
  const want = stickId != null ? Math.hypot(...stickVec) > 0.3 : ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].some(k => keys[k]);
  if (!dr || dr.d > 1.1 || !want || me.fly || me.dash || now - lastIndoor < 1500) { doorPush = 0; return; }
  const [fx_, fy_] = me.fv || DIRV[me.dir], tx = dr.h.doorX + 0.5 - me.x, ty = dr.h.doorY + 0.5 - me.y;
  const c = (fx_ * tx + fy_ * ty) / ((Math.hypot(fx_, fy_) || 1) * (Math.hypot(tx, ty) || 1));
  if (c > 0.7) { doorPush += dt; if (doorPush > 0.2) enterDoor(dr); } else doorPush = 0;
}
function interact() {
  const dr = nearDoor();
  let best = null, bd = dr ? Math.min(2.2, dr.d) : 2.2;
  for (const id in ents) {
    const en = ents[id];
    if (!en.npc) continue;
    const d = Math.hypot(en.x - me.x, en.y - me.y);
    if (d < bd) { bd = d; best = id; }
  }
  if (best) return net({ t: 'talk', id: best });
  const mp = pets[myId];
  if (mp && Math.hypot(mp.x - me.x, mp.y - me.y) < 1.6 && !dr) return net({ t: 'petpat' }); // thú cưng ngay cạnh: vuốt ve
  if (dr) return enterDoor(dr);
  const [dx, dy] = DIRV[me.dir];
  const fx_ = Math.floor(me.x + dx * 0.8), fy_ = Math.floor(me.y - 0.15 + dy * 0.75);
  me.actT = 0.25;
  net({ t: 'act', x: fx_, y: fy_ });
}

// ---------------- Cafe 448: bảng menu (từ bộ slide) ----------------
let cmTab = 0, cmConfirm = false, cafeOrder = null;
const CAFE_SEATS = new Set(['bench', 'rtable', 'banq', 'stable', 'chair', 'ltable', 'ledge', 'csofa', 'sofa']);
const cart = new Map(); // "nhóm:món" -> số lượng (chỉ dùng khi đang ở trong quán)
const cartMax = () => (CAFE && CAFE.maxQty) || 6; // số ly tối đa mỗi đơn, quản trị viên chỉnh ở /quan-tri/object
const cartQty = () => [...cart.values()].reduce((a, q) => a + q, 0);
const cartTotal = () => [...cart].reduce((a, [k, q]) => { const [ci, i] = k.split(':').map(Number), it = CAFE.menu[ci] && CAFE.menu[ci].items[i]; return a + (it ? it[1] * q : 0); }, 0); // nghìn đồng
const inCafe = () => { const r = roomAt(me.x); return !!(r && r.theme === 'cafe'); };
function openCafeMenu(tab) {
  if (!CAFE) return;
  if (Number.isInteger(tab)) cmTab = tab;
  renderCafeMenu();
  $('cafeMenu').classList.remove('hidden');
}
function renderCafeMenu() {
  const C = CAFE, cat = C.menu[cmTab] || C.menu[0], here = inCafe();
  $('cmEst').textContent = C.est; $('cmTitle').textContent = C.name;
  $('cmTabs').innerHTML = C.menu.map((m, i) => `<button class="cm-tab${i === cmTab ? ' on' : ''}" role="tab" aria-selected="${i === cmTab}" data-tab="${i}">${esc(m.icon)} ${esc(m.title)}</button>`).join('');
  $('cmCat').innerHTML = `<span class="cm-no">${esc(cat.no)}</span><div><b>${esc(cat.title)}</b><small>${esc(cat.sub)}</small></div>`;
  $('cmPage').textContent = `${cmTab + 1}/${C.menu.length}`;
  const on = $('cmTabs').querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center', behavior: REDUCED ? 'auto' : 'smooth' });
  if (!here) cart.clear();
  const busy = cafeOrder && cafeOrder.status !== 'done';
  $('cmList').innerHTML = cat.items.map(([name, k, desc, tag, gold], i) => {
    const cost = k + (here ? 0 : C.fee * 10), q = cart.get(cmTab + ':' + i) || 0;
    const btn = here
      ? `<div class="cm-qty">${q ? `<button class="cm-minus" data-i="${i}" aria-label="Bớt 1 ${esc(name)}">−</button><b>${q}</b>` : ''}<button class="cm-order" data-i="${i}" ${busy || cartQty() >= cartMax() ? 'disabled' : ''} aria-label="Thêm ${esc(name)}">${q ? '+' : '+ Thêm'}</button></div>`
      : `<button class="cm-order" data-i="${i}" ${balK() < cost ? 'disabled' : ''} title="Đặt qua Linh, shipper giao tận nơi">🛵 Đặt · ${vndK(esc(cost))}</button>`;
    return `<div class="cm-item${q ? ' in-cart' : ''}"><div class="cm-txt"><div class="cm-name">${esc(name)}${tag ? ` <span class="cm-tag">${esc(tag)}</span>` : ''}</div><div class="cm-desc">${esc(desc)}</div></div>
      <div class="cm-price">${vndK(esc(k))}</div>${btn}</div>`;
  }).join('');
  $('cmWhere').textContent = here ? (busy ? `⏳ Đơn #${cafeOrder.id} đang được làm, nhận xong rồi gọi tiếp nha.` : '☕ Chọn món vào giỏ, rồi bấm Thanh toán. Trả tiền xong bạn chọn chỗ ngồi, nhân viên mang ra tận nơi.') : `🛵 Bạn đang ở xa: đặt món qua Linh, phí giao +${vnd(C.fee)}.`;
  const n = cartQty(), tot = n ? cartTotal() : 0;
  $('cmCart').classList.toggle('hidden', !here || !n);
  $('cmCartTxt').innerHTML = `🧺 <b>${n}</b> món · <b>${vndK(tot)}</b>`;
  $('cmPay').disabled = !n || busy;
  $('cmConfirm').classList.toggle('hidden', !cmConfirm || !n);
  if (cmConfirm && n) {
    const lines = [...cart].map(([k, q]) => { const [ci, i] = k.split(':').map(Number), it = C.menu[ci].items[i]; return `<div class="cc-row"><span>${esc(C.menu[ci].icon)} ${esc(it[0])} × ${q}</span><b>${vndK(it[1] * q)}</b></div>`; }).join('');
    const left = balK() - tot;
    $('ccList').innerHTML = lines + `<div class="cc-row cc-tot"><span>Tổng cộng</span><b>${vndK(tot)}</b></div><div class="cc-row cc-bal"><span>Số dư sau khi trả</span><b class="${left < 0 ? 'text-danger' : ''}">${vndK(Math.max(0, left))}</b></div>`;
    $('ccPay').disabled = left < 0; $('ccNote').textContent = left < 0 ? 'Bạn chưa đủ tiền. Bớt món hoặc bán đồ cho Bà Tư nhé.' : 'Trả tiền tại quầy, Linh sẽ pha ngay.';
  }
  $('cmInfo').textContent = `${C.hours} · ${C.topping} · ${C.note}`;
  $('cmCanva').href = C.canva;
}
// Chuyển nhóm đồ uống: nút ‹ ›, phím ← →, hoặc vuốt trái / phải trên danh sách (nội dung trượt theo ngón tay)
function cmGo(step) {
  if (!CAFE) return;
  const n = CAFE.menu.length; cmTab = (cmTab + step + n) % n;
  renderCafeMenu();
  const body = document.querySelector('#cafeMenu .cm-body');
  body.scrollTop = 0;
  if (!REDUCED) body.animate([{ transform: `translateX(${step > 0 ? 40 : -40}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' });
  buzz(6);
}
$('cmPrev').addEventListener('click', () => cmGo(-1));
$('cmNext').addEventListener('click', () => cmGo(1));
addEventListener('keydown', e => {
  if ($('cafeMenu').classList.contains('hidden') || document.activeElement === chatInput || document.activeElement === $('phInput')) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) cmGo(e.key === 'ArrowLeft' ? -1 : 1); }
}, true);
{
  const body = document.querySelector('#cafeMenu .cm-body'); let sw = null;
  body.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button) return; sw = { x: e.clientX, y: e.clientY, id: e.pointerId, h: null }; });
  body.addEventListener('pointermove', e => {
    if (!sw || e.pointerId !== sw.id) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    if (sw.h === null && Math.hypot(dx, dy) > 10) sw.h = Math.abs(dx) > Math.abs(dy) * 1.2; // vuốt ngang hay cuộn dọc?
    if (sw.h) { body.style.transition = 'none'; body.style.transform = `translateX(${dx * 0.6}px)`; body.style.opacity = String(1 - Math.min(0.5, Math.abs(dx) / 400)); }
  });
  const end = e => {
    if (!sw || e.pointerId !== sw.id) return;
    const dx = e.clientX - sw.x, h = sw.h; sw = null;
    body.style.transition = ''; body.style.transform = ''; body.style.opacity = '';
    if (h && Math.abs(dx) > 50) cmGo(dx < 0 ? 1 : -1);
  };
  body.addEventListener('pointerup', end); body.addEventListener('pointercancel', end);
  body.style.touchAction = 'pan-y';
}
$('cafeMenu').addEventListener('click', e => {
  const t = e.target.closest('[data-tab]'); if (t) { cmTab = +t.dataset.tab; renderCafeMenu(); return; }
  const mi = e.target.closest('.cm-minus'); if (mi) { const k = cmTab + ':' + mi.dataset.i, q = (cart.get(k) || 0) - 1; if (q > 0) cart.set(k, q); else cart.delete(k); renderCafeMenu(); return; }
  const o = e.target.closest('.cm-order'); if (o && !o.disabled) {
    if (inCafe()) { const k = cmTab + ':' + o.dataset.i; if (cartQty() < cartMax()) cart.set(k, (cart.get(k) || 0) + 1); buzz(6); renderCafeMenu(); return; }
    net({ t: 'order', cat: cmTab, i: +o.dataset.i }); o.disabled = true; setTimeout(renderCafeMenu, 900); return;
  }
  if (e.target.closest('#cmPay')) { cmConfirm = true; renderCafeMenu(); return; }
  if (e.target.closest('#ccBack')) { cmConfirm = false; renderCafeMenu(); return; }
  if (e.target.closest('#ccPay')) {
    net({ t: 'checkout', cart: [...cart].map(([k, q]) => [...k.split(':').map(Number), q]) });
    $('ccPay').disabled = true;
  }
});
// Theo dõi đơn: Đặt món → Thanh toán → Pha chế → Mang ra bàn → Trong túi đồ
function onCafeOrder(o) {
  const prev = cafeOrder; cafeOrder = o;
  if (o && (!prev || prev.id !== o.id)) { cart.clear(); cmConfirm = false; $('cafeMenu').classList.add('hidden'); toast(`✅ Đã thanh toán đơn #${o.id}: ${vndK(o.total)}`); }
  if (o && o.status === 'done' && prev && prev.status !== 'done') { toast('🎒 Đồ uống đã vào túi đồ'); buzz(20); }
  if (!$('cafeMenu').classList.contains('hidden')) renderCafeMenu();
  renderTrack();
}
function renderTrack() {
  const el = $('cafeTrack'), o = cafeOrder;
  if (!o || (o.status === 'done' && Date.now() - (o.doneAt || (o.doneAt = Date.now())) > 6000)) { el.classList.add('hidden'); return; }
  const st = { brewing: 2, ready: 3, serving: 3, done: 4 }[o.status] ?? 2;
  const steps = ['Đặt món', 'Thanh toán', 'Pha chế', 'Mang ra', 'Túi đồ'];
  const p = o.status === 'brewing' ? Math.max(0, Math.min(1, (now() - o.t0) / Math.max(1, o.readyAt - o.t0))) : 1;
  const msg = o.status === 'brewing' ? (o.seated ? '☕ Linh đang pha chế, bạn ngồi đợi chút nha' : '☕ Linh đang pha chế · chạm vào ghế/bàn để chọn chỗ ngồi')
    : o.status === 'ready' ? (o.seated ? '🛎️ Xong rồi! Tú sắp mang ra' : '🛎️ Pha xong! Chọn chỗ ngồi để Tú mang ra')
    : o.status === 'serving' ? '🚶 Tú đang mang đồ uống tới chỗ bạn' : '🎒 Đã vào túi đồ · mở Túi đồ để uống';
  el.innerHTML = `<div class="ct-head"><b>Đơn #${esc(o.id)}</b><span>${esc(o.items.map(x => x.icon + ' ' + x.q).join(' '))}</span></div>
    <ol class="ct-steps">${steps.map((s, i) => `<li class="${i < st || o.status === 'done' ? 'ok' : i === st ? 'now' : ''}">${s}</li>`).join('')}</ol>
    <div class="ct-bar"><i style="width:${(o.status === 'brewing' ? p : 1) * 100}%"></i></div><div class="ct-msg">${msg}</div>`;
  el.classList.remove('hidden');
}
setInterval(() => { if (cafeOrder) renderTrack(); }, 500);

// ---------------- Điện thoại: nhắn tin với trợ lý Linh ----------------
const LINH_LOOK = { skin: '#f6d6b8', hair: '#3b2a20', shirt: '#c8874a', pants: '#4e392c', hat: 'star' };
const QUICK = ['Quán ở đâu?', 'Gợi ý đồ uống', 'Đặt cà phê nâu', 'Mấy giờ rồi?', 'Tiền của tôi', 'Giúp'];
const phoneOpen = () => !$('phone').classList.contains('hidden');
// Màn hình: 'home' (các ứng dụng) · 'inbox' · 'contacts' · 'me' · 'linh' · 'report' · 'dm:<số máy>'
let phView = 'home', phReportData = null, phReportT = 0;
const fmtNo = n => (typeof n === 'string' && n.length === 10 ? `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}` : String(n || ''));
const dmNo = () => (phView.startsWith('dm:') ? phView.slice(3) : '');
const chatView = () => phView === 'linh' || !!dmNo();
const infoByPhone = no => Object.values(info).find(p => p && !p.npc && p.phone === no);
const dmUnread = () => [...dms.values()].reduce((a, t) => a + (t.u | 0), 0);
// Ứng dụng trên màn hình chính: [mã, biểu tượng, tên, việc làm khi chạm]
const APPS = [
  ['inbox', '💬', 'Tin nhắn', () => setView('inbox')],
  ['contacts', '📇', 'Danh bạ', () => setView('contacts')],
  ['linh', '🤖', 'Trợ lý Linh', () => setView('linh')],
  ['bag', '🎒', 'Túi đồ', () => openBag()],
  ['cafe', '☕', 'Cafe 448', () => openCafeMenu()],
  ['farm', '🌾', 'Trại', () => openFarmShop()],
  ['map', '🗺️', 'Bản đồ', () => { toggleMini(); toast(showMini ? '🗺️ Đã bật bản đồ nhỏ' : '🗺️ Đã tắt bản đồ nhỏ'); }],
  ['music', '🎵', 'Nhạc', () => { const b = $('musicBtn'); if (b) b.click(); }],
  ['help', '❓', 'Hướng dẫn', () => $('help').classList.remove('hidden')],
  ['me', '🪪', 'Hồ sơ', () => setView('me')],
  ['report', '📊', 'Báo cáo', () => setView('report'), true], // chỉ quản trị viên
];
function renderApps() {
  const unread = { inbox: dmUnread(), linh: phoneUnread };
  $('phApps').innerHTML = APPS.filter(a => !a[4] || isAdmin).map(([k, ic, name]) => `<button class="ph-app" data-app="${k}"><span class="ph-app-ic">${ic}${unread[k] ? `<i class="ph-dot">${unread[k]}</i>` : ''}</span><small>${esc(name)}</small></button>`).join('');
  $('phMyName').textContent = (info[myId] && info[myId].name) || $('hudName').textContent || 'Điện thoại';
  $('phMyNo').textContent = myPhone ? fmtNo(myPhone) : 'đang cấp số...';
}
function drawAva(look) { const g = $('phAva').getContext('2d'); g.clearRect(0, 0, 88, 88); if (look) drawChar(g, 44, 80, look, 'down', 0, false, 1.25); }
function setView(v) {
  phView = v; clearInterval(phReportT);
  const home = v === 'home', chat = chatView(), rep = v === 'report', list = v === 'inbox' || v === 'contacts' || v === 'me';
  $('phHome').classList.toggle('hidden', !home);
  document.querySelector('#phone .ph-head').classList.toggle('hidden', home);
  for (const id of ['phLog', 'phQuick']) $(id).classList.toggle('hidden', !chat);
  $('phQuick').classList.toggle('hidden', v !== 'linh');
  document.querySelector('#phone .ph-input').classList.toggle('hidden', !chat);
  $('phReport').classList.toggle('hidden', !rep); $('phList').classList.toggle('hidden', !list);
  const no = dmNo(), who = document.querySelector('#phone .ph-who b');
  $('phAva').classList.toggle('hidden', !chat);
  if (v === 'linh') { who.textContent = 'Linh'; drawAva(LINH_LOOK); phoneUnread = 0; $('phInput').placeholder = 'Nhắn cho Linh...'; }
  else if (no) { const p = infoByPhone(no), th = dms.get(no); who.textContent = (p && p.name) || (th && th.n) || fmtNo(no); drawAva(p && p.look); if (th) th.u = 0; $('phInput').placeholder = 'Nhắn tin...'; }
  else {
    who.textContent = { inbox: 'Tin nhắn', contacts: 'Danh bạ', me: 'Hồ sơ của tôi', report: 'Báo cáo quán' }[v] || 'Điện thoại';
    $('phState').textContent = { inbox: 'Linh và người chơi khác', contacts: 'Nhắn tin bằng số máy', me: 'Số máy gắn với nhân vật', report: 'Công việc & doanh thu · chỉ quản trị viên' }[v] || '';
  }
  if (rep) { net({ t: 'report' }); phReportT = setInterval(() => { if (phoneOpen() && phView === 'report') net({ t: 'report' }); }, 15000); renderReport(); }
  renderPhone();
  if (chat && !matchMedia('(pointer: coarse)').matches) $('phInput').focus();
}
function openPhone(view) {
  $('phone').classList.remove('hidden'); $('phClock').textContent = hhmm(Date.now());
  setView(view || 'home');
}
function closePhone() { $('phone').classList.add('hidden'); $('phInput').blur(); clearInterval(phReportT); renderPhone(); }
const hhmm = at => { const d = new Date(at); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function renderList() {
  const box = $('phList'); box.replaceChildren();
  const row = (ic, title, sub, onClick, badge) => {
    const b = phEl('button', 'ph-item'); b.append(phEl('span', 'ph-item-ic', ic));
    const t = phEl('span', 'ph-item-txt'); t.append(phEl('b', null, title), phEl('small', null, sub)); b.append(t);
    if (badge) b.append(phEl('i', 'ph-dot', badge));
    if (onClick) b.onclick = onClick; else b.disabled = true;
    box.append(b);
  };
  if (phView === 'inbox') {
    const lastLinh = phoneLog[phoneLog.length - 1];
    row('🤖', 'Linh · Trợ lý', lastLinh ? String(lastLinh.t).slice(0, 60) : 'Hỏi đường, gợi ý đồ uống, đặt món', () => setView('linh'), phoneUnread);
    const list = [...dms].sort((a, b) => ((b[1].l.at(-1) || {}).at || 0) - ((a[1].l.at(-1) || {}).at || 0));
    for (const [no, th] of list) { const last = th.l.at(-1); row('👤', th.n || fmtNo(no), last ? (last.f === 'm' ? 'Bạn: ' : '') + String(last.t).slice(0, 60) : fmtNo(no), () => setView('dm:' + no), th.u); }
    if (!list.length) box.append(phEl('p', 'ph-empty', 'Chưa có tin nhắn với người chơi nào. Mở Danh bạ để nhắn cho người đang online, hoặc nhập số máy của bạn bè.'));
  } else if (phView === 'contacts') {
    const f = phEl('form', 'ph-dial'), inp = phEl('input'); inp.placeholder = 'Nhập số máy 0448...'; inp.inputMode = 'numeric'; inp.maxLength = 13; inp.setAttribute('aria-label', 'Số máy');
    const go = phEl('button', 'ph-send'); go.type = 'submit'; go.setAttribute('aria-label', 'Nhắn tin'); go.innerHTML = '<i class="bi bi-chat-dots-fill"></i>';
    f.append(inp, go); box.append(f);
    f.onsubmit = e => { e.preventDefault(); const no = inp.value.replace(/\D/g, ''); if (!/^0448\d{6}$/.test(no)) return toast('Số máy gồm 10 chữ số, bắt đầu bằng 0448'); if (no === myPhone) return toast('Đây là số của bạn'); if (!dms.has(no)) dms.set(no, { n: (infoByPhone(no) || {}).name || '', l: [], u: 0 }); setView('dm:' + no); };
    const ppl = Object.entries(info).filter(([id, p]) => p && !p.npc && id !== myId && p.phone).sort((a, b) => a[1].name.localeCompare(b[1].name, 'vi'));
    box.append(phEl('div', 'ph-sec', `Đang online (${ppl.length})`));
    for (const [, p] of ppl) row('👤', p.name, fmtNo(p.phone), () => { if (!dms.has(p.phone)) dms.set(p.phone, { n: p.name, l: [], u: 0 }); setView('dm:' + p.phone); });
    if (!ppl.length) box.append(phEl('p', 'ph-empty', 'Chưa có người chơi nào khác đang online.'));
  } else if (phView === 'me') {
    const card = phEl('div', 'ph-card');
    card.append(phEl('div', 'ph-big', fmtNo(myPhone) || '----'), phEl('small', null, 'Số máy của bạn · gắn cố định với nhân vật này'));
    box.append(card);
    const me_ = info[myId] || {};
    row('🙂', me_.name || $('hudName').textContent, 'Tên nhân vật', null);
    row('🆔', myAccount || 'Khách', myAccount ? 'Tài khoản · số máy đi theo tài khoản khi đổi máy' : 'Chưa đăng ký · đăng ký để giữ số máy khi đổi máy', null);
    row('💰', vndK(balK()), 'Số dư', null);
    if (me_.status) row('💭', me_.status, 'Trạng thái', null);
    const share = phEl('button', 'ph-wide', '📋 Chép số máy để gửi bạn bè');
    share.onclick = () => { try { navigator.clipboard.writeText(myPhone).then(() => toast('Đã chép số ' + fmtNo(myPhone)), () => toast('Số của bạn: ' + fmtNo(myPhone))); } catch { toast('Số của bạn: ' + fmtNo(myPhone)); } };
    box.append(share);
  }
}
function renderPhone() {
  const total = phoneUnread + dmUnread(), b = $('phBadge'); b.textContent = total; b.classList.toggle('hidden', !total);
  if (!phoneOpen()) return;
  if (phView === 'home') return renderApps();
  if (!chatView()) { if (phView !== 'report') renderList(); return; }
  const no = dmNo(), th = no ? dms.get(no) : null, list = no ? (th ? th.l : []) : phoneLog;
  const log = $('phLog'); log.replaceChildren();
  let lastDay = '';
  for (const m of list) {
    const day = new Date(m.at).toLocaleDateString('vi-VN');
    if (day !== lastDay) { lastDay = day; log.appendChild(phEl('div', 'ph-day', day)); }
    const row = phEl('div', 'ph-row ' + (m.f === 'm' ? 'me' : 'her'));
    const bub = phEl('div', 'ph-bub', String(m.t)); // luôn hiển thị dạng chữ
    bub.appendChild(phEl('span', 'ph-time', hhmm(m.at))); row.appendChild(bub); log.appendChild(row);
  }
  if (no && !list.length) log.appendChild(phEl('p', 'ph-empty', `Bắt đầu nhắn tin với ${fmtNo(no)}. Người kia đang offline thì vào game sẽ thấy tin của bạn.`));
  if (!no && phTyping > Date.now()) { const t = phEl('div', 'ph-row her'); t.innerHTML = '<div class="ph-bub ph-typing"><i></i><i></i><i></i></div>'; log.appendChild(t); }
  if (no) { const p = infoByPhone(no); $('phState').textContent = `${fmtNo(no)} · ${p ? 'đang online' : 'offline'}`; }
  else $('phState').textContent = phTyping > Date.now() ? 'đang soạn tin...' : 'Trợ lý · đang hoạt động';
  $('phQuick').innerHTML = QUICK.map(q => `<button class="ph-chip">${esc(q)}</button>`).join('');
  log.scrollTop = log.scrollHeight;
}
function sendSms(text) {
  const v = (text ?? $('phInput').value).trim(); if (!v) return;
  const no = dmNo();
  if (no) { net({ t: 'dm', to: no, text: v }); $('phInput').value = ''; return; }
  if (phView !== 'linh') return;
  net({ t: 'sms', text: v }); $('phInput').value = '';
  phTyping = Date.now() + 4000; renderPhone(); setTimeout(renderPhone, 4100);
}
function onSms(m) {
  if (!m || typeof m.t !== 'string') return;
  phoneLog.push(m); if (phoneLog.length > 60) phoneLog.shift();
  const seen = phoneOpen() && phView === 'linh';
  if (m.f === 'a') {
    phTyping = 0;
    if (!seen) { phoneUnread++; toast('📱 Linh: ' + (m.t.length > 60 ? m.t.slice(0, 58) + '…' : m.t)); }
  } else if (m.f === 'r' && !seen) { phoneUnread++; toast('📊 ' + (m.t.length > 70 ? m.t.slice(0, 68) + '…' : m.t)); }
  renderPhone();
}
function onDm(m) {
  if (!m || typeof m.no !== 'string' || !m.m || typeof m.m.t !== 'string') return;
  const th = dms.get(m.no) || { n: '', l: [], u: 0 }; dms.set(m.no, th);
  if (m.n) th.n = String(m.n); th.l.push(m.m); if (th.l.length > 40) th.l.shift();
  if (m.m.f === 'o' && !(phoneOpen() && dmNo() === m.no)) { th.u = (th.u | 0) + 1; toast(`📱 ${th.n || fmtNo(m.no)}: ${m.m.t.length > 60 ? m.m.t.slice(0, 58) + '…' : m.m.t}`); buzz(15); }
  renderPhone();
}
function setPhoneAdmin() { if (phoneOpen() && phView === 'home') renderApps(); if (!isAdmin && phView === 'report') setView('home'); }
function setPhoneTab(tab) { setView(tab === 'report' ? 'report' : 'linh'); } // tên cũ, giữ cho các chỗ gọi cũ
const vndF = n => Math.round(n).toLocaleString('vi-VN') + '₫';
function phEl(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; } // luôn gán chữ bằng textContent
function renderReport() {
  const box = $('phReport'), r = phReportData; if (!box || phView !== 'report') return;
  box.replaceChildren();
  if (!r) { box.appendChild(phEl('div', 'rp-empty', 'Đang tải báo cáo...')); return; }
  const card = (title, cls) => { const c = phEl('section', 'rp-card' + (cls ? ' ' + cls : '')); c.appendChild(phEl('h6', null, title)); box.appendChild(c); return c; };
  const kpis = (c, list) => { const g = phEl('div', 'rp-kpis'); for (const [v, l] of list) { const k = phEl('div', 'rp-kpi'); k.appendChild(phEl('b', null, v)); k.appendChild(phEl('small', null, l)); g.appendChild(k); } c.appendChild(g); };
  const rows = (c, list) => { for (const [a, b] of list) { const row = phEl('div', 'rp-row'); row.appendChild(phEl('span', null, a)); row.appendChild(phEl('b', null, b)); c.appendChild(row); } };
  const vsYesterday = (rev, y) => (y ? `So với hôm qua: ${rev >= y ? '▲' : '▼'} ${Math.abs(Math.round((rev - y) / y * 100))}%` : 'Hôm qua chưa có đơn.');
  const weekCard = (title, week) => {
    const c = card(title), max = Math.max(1, ...week.map(d => d.revenue)), bars = phEl('div', 'rp-bars');
    for (const d of week) { const col = phEl('div', 'rp-bar'); col.title = `${d.day}: ${vndF(d.revenue)} · ${d.orders} đơn`; const f = phEl('i'); f.style.height = Math.max(2, d.revenue / max * 100) + '%'; col.appendChild(f); col.appendChild(phEl('small', null, d.day)); bars.appendChild(col); }
    c.appendChild(bars); c.appendChild(phEl('p', 'rp-note', `Tổng 7 ngày: ${vndF(week.reduce((s, d) => s + d.revenue, 0))} · ${week.reduce((s, d) => s + d.orders, 0)} đơn`));
  };
  const topCard = (title, top, unit) => { const c = card(title); if (!top.length) c.appendChild(phEl('p', 'rp-note', 'Chưa có đơn nào hôm nay.')); rows(c, top.map((it, i) => [`${i + 1}. ${it.item}`, `${it.qty} ${unit} · ${vndF(it.revenue)}`])); };
  // ---- Quán Mộc Nhiên: số thật từ MySQL (khi server có POS_MYSQL_URL) ----
  const P = r.pos;
  if (P) {
    box.appendChild(phEl('div', 'rp-head', '🏪 Mộc Nhiên · số liệu thật'));
    if (!P.data) { const c = card('⚠️ Chưa đọc được dữ liệu quán', 'warn'); c.appendChild(phEl('p', 'rp-note', P.error ? `Lỗi kết nối MySQL (mã ${P.error}). Kiểm tra POS_MYSQL_URL, mạng và quyền của tài khoản.` : 'Đang kết nối...')); }
    else {
      const d = P.data, openN = Object.values(d.open).reduce((s, n) => s + n, 0);
      if (P.error) { const c = card('⚠️ Mất kết nối, đang hiện số lần đọc trước', 'warn'); c.appendChild(phEl('p', 'rp-note', `Mã lỗi ${P.error} · đọc được lần cuối lúc ${hhmm(P.at)}.`)); }
      const c1 = card('💰 Doanh thu hôm nay (đơn hoàn tất)');
      kpis(c1, [[vndF(d.today.revenue), 'doanh thu'], [d.today.orders, 'đơn hoàn tất'], [vndF(d.today.avg), 'TB / đơn'], [openN, 'đơn đang xử lý']]);
      c1.appendChild(phEl('p', 'rp-note', vsYesterday(d.today.revenue, d.yesterday) + (d.today.cancelled ? ` · ${d.today.cancelled} đơn huỷ` : '')));
      if (d.margin) c1.appendChild(phEl('p', 'rp-note', `Giá vốn ${vndF(d.margin.cost)} trên ${d.margin.orders} đơn có tính giá vốn → lãi gộp ${vndF(d.margin.revenue - d.margin.cost)}`));
      const SRC = { counter: 'Tại quầy', web: 'Web', ocha: 'Ocha' }, PAY = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản', card: 'Thẻ', e_wallet: 'Ví điện tử' };
      if (d.sources.length || d.payments.length) { const c = card('🧾 Kênh bán & thanh toán hôm nay'); rows(c, d.sources.map(x => [SRC[x.source] || x.source, `${x.orders} đơn · ${vndF(x.revenue)}`])); rows(c, d.payments.map(x => [PAY[x.method] || x.method, vndF(x.amount)])); }
      if (d.low.length) { const c = card('📦 Nguyên liệu sắp hết', 'warn'); rows(c, d.low.map(l => [l.name, `còn ${l.qty.toLocaleString('vi-VN')} ${l.unit} / mức đặt ${l.lvl.toLocaleString('vi-VN')}`])); }
      weekCard('📈 Mộc Nhiên · 7 ngày', d.week);
      topCard('🏆 Mộc Nhiên · món bán chạy hôm nay', d.top, 'ly');
      if (d.cats.length) rows(card('🗂️ Mộc Nhiên · theo danh mục (7 ngày)'), d.cats.map(ct => [ct.name, vndF(ct.revenue)]));
      box.appendChild(phEl('p', 'rp-foot', `Đọc từ MySQL của quán lúc ${hhmm(P.at)} · tự làm mới mỗi phút.`));
    }
    box.appendChild(phEl('div', 'rp-head', '🎮 Trong game (Cafe 448)'));
  }
  // ---- Số trong game ----
  const t = r.today;
  const c1 = card(P ? '☕ Đơn gọi trong game hôm nay' : '☕ Doanh thu hôm nay');
  kpis(c1, [[vndF(t.revenue), 'doanh thu'], [t.orders, 'đơn'], [vndF(t.avg), 'TB / đơn'], [t.delivery, 'đơn giao']]);
  c1.appendChild(phEl('p', 'rp-note', vsYesterday(t.revenue, r.yesterday) + (t.peak != null ? ` · Giờ đông nhất: ${t.peak}h` : '')));
  weekCard('📈 7 ngày gần nhất', r.week);
  topCard('🏆 Món bán chạy hôm nay', r.top, 'ly');
  if (r.cats.length) rows(card('🗂️ Theo nhóm món (7 ngày)'), r.cats.map(ct => [ct.name, vndF(ct.revenue)]));
  const w = r.work, b = w.builder, c5 = card('🧰 Công việc');
  kpis(c5, [[w.online, 'đang online'], [w.visitorsToday, 'khách hôm nay'], [w.newAccounts, 'tài khoản mới'], [w.accounts, 'tổng tài khoản']]);
  const prog = phEl('div', 'rp-prog'), pf = phEl('i'); pf.style.width = b.pct + '%'; prog.appendChild(pf); c5.appendChild(prog);
  c5.appendChild(phEl('p', 'rp-note', b.project ? `Kỹ sư Bảo: ${b.project} (${b.part}/${b.parts}) · ${b.pct}% · còn ${b.leftText}` : 'Kỹ sư Bảo: đã hoàn thiện bản đồ 100%'));
  const src = Object.keys(r.sources).length ? Object.entries(r.sources).map(([k, n]) => `${k === 'game' ? 'trong game' : k}: ${n}`).join(', ') : 'chưa có';
  box.appendChild(phEl('p', 'rp-foot', `Đơn trong game (7 ngày): ${src}. ${P ? 'Đây là số trong game, tách riêng với số thật của quán ở trên.' : 'Chưa nối dữ liệu thật của quán (đặt POS_MYSQL_URL trên server), nên số trên là đơn gọi trong game theo giá menu.'} Cập nhật ${hhmm(r.at)}.`));
}
$('phApps').addEventListener('click', e => { const b = e.target.closest('[data-app]'); const a = b && APPS.find(x => x[0] === b.dataset.app); if (a) a[3](); });
$('phBack').addEventListener('click', () => setView(dmNo() ? 'inbox' : 'home'));
$('btnPhone').addEventListener('click', () => (phoneOpen() ? closePhone() : openPhone()));
$('phClose').addEventListener('click', closePhone);
$('phCloseHome').addEventListener('click', closePhone); // màn hình chính cũng có nút đóng
$('phHomeBar').addEventListener('click', closePhone); // chạm thanh dưới đáy như điện thoại thật
$('phone').addEventListener('click', e => { if (e.target === $('phone')) closePhone(); }); // điện thoại (màn hình nhỏ): chạm ra ngoài để đóng
$('phSend').addEventListener('click', () => sendSms());
$('phQuick').addEventListener('click', e => { const b = e.target.closest('.ph-chip'); if (b) sendSms(b.textContent); });
setInterval(() => { if (phoneOpen()) $('phClock').textContent = hhmm(Date.now()); }, 1000); // đồng hồ thật, khớp giờ của tin nhắn

// ---------------- Vòng lặp ----------------
let lastT = performance.now(), lastSend = 0, lastSent = '';
function loop(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  const r0 = performance.now();
  try { update(dt, t); camStep(dt); render(t / 1000); } catch (err) { console.error('Lỗi vòng lặp game', err); } // một lỗi vẽ không được làm đứng cả game
  if (!pov.on) { // vẽ chậm (máy yếu / màn hình rất nét) => hạ độ nét canvas một chút, nhanh lại thì nâng lên
    RS.ema += (performance.now() - r0 - RS.ema) * 0.08;
    if (t - RS.t > 1500) {
      if (RS.ema > 14 && RS.k > 0.6) { RS.k = Math.round((RS.k - 0.1) * 10) / 10; RS.t = t; }
      else if (RS.ema < 6 && RS.k < 1) { RS.k = Math.round((RS.k + 0.1) * 10) / 10; RS.t = t; }
    }
  }
  const sk = shake && !REDUCED ? `translate(${((Math.random() - 0.5) * shake).toFixed(1)}px, ${((Math.random() - 0.5) * shake).toFixed(1)}px)` : '';
  if (sk !== cv.style.transform) cv.style.transform = sk;
  requestAnimationFrame(loop);
}

function update(dt, t) {
  const e = r => 1 - Math.exp(-dt * r);
  if (press && !press.steer && !press.mc && !press.look && performance.now() - press.t > 220) startSteer(); // giữ chuột/ngón tay: đi theo con trỏ
  // trail (bóng mờ khi lướt) mờ dần
  for (let i = me.trail.length - 1; i >= 0; i--) if ((me.trail[i].life -= dt * 4.5) <= 0) me.trail.splice(i, 1);
  if (me.dash) { // đang lướt: nội suy mượt (ease-out), không gửi vị trí trung gian
    const D = me.dash; D.t += dt;
    const k = Math.min(1, D.t / D.dur), ee = 1 - Math.pow(1 - k, 3);
    me.x = D.x0 + (D.x1 - D.x0) * ee; me.y = D.y0 + (D.y1 - D.y0) * ee;
    me.trail.push({ x: me.x, y: me.y, dir: me.dir, life: 1 });
    me.moving = true; me.anim += dt * 2; me.vx = me.vy = 0;
    if (k >= 1) { me.dash = null; lastSent = ''; }
  } else if (!me.frozen) {
    let vx = 0, vy = 0;
    const boost = me.fly ? Math.max(FLY_MUL + (FLY_MUL_MAX - FLY_MUL) * (me.fly.pow || 0), me.fly.combo && performance.now() < me.fly.combo.until ? 2.1 : 0) : me.jump && me.jump.leap ? JUMP_BOOST : 1;
    if (keys['a'] || keys['arrowleft']) vx -= 1;
    if (keys['d'] || keys['arrowright']) vx += 1;
    if (keys['w'] || keys['arrowup']) vy -= 1;
    if (keys['s'] || keys['arrowdown']) vy += 1;
    let direct = false; // đi theo lộ trình: hướng chính xác, chỉ làm mượt tốc độ
    if (vx || vy) { [vx, vy] = toWorld(vx, vy); if (me.path) clearPath(); } // bàn phím / cần điều khiển luôn ưu tiên (theo hướng camera)
    else if (me.steer) {
      const [wx, wy] = screenToWorld(me.steer.x, me.steer.y), dx = wx - me.x, dy = wy - me.y, d = Math.hypot(dx, dy);
      if (d > 0.3) { vx = dx / d; vy = dy / d; }
    } else if (me.path && me.path.length) {
      direct = true;
      const wp = me.path[0], dx = wp[0] - me.x, dy = wp[1] - me.y, d = Math.hypot(dx, dy);
      if (d <= SPEED * dt + 0.02) {
        me.x = wp[0]; me.y = wp[1]; me.path.shift();
        if (!me.path.length) arrive();
        else { const n = me.path[0], ex = n[0] - me.x, ey = n[1] - me.y, ed = Math.hypot(ex, ey) || 1; vx = ex / ed; vy = ey / ed; }
      } else { vx = dx / d; vy = dy / d; }
    }
    if (!(vx || vy) && me.fly && me.fly.combo && performance.now() < me.fly.combo.until) { vx = me.fly.combo.vx; vy = me.fly.combo.vy; } // đà của combo
    const want = !!(vx || vy);
    if (want) { const l = Math.hypot(vx, vy); vx /= l; vy /= l; }
    if (direct && want) { me.spd = (me.spd || 0) + (SPEED - (me.spd || 0)) * e(14); me.vx = vx * me.spd; me.vy = vy * me.spd; }
    else { // tăng tốc / hãm mượt
      const air = me.jump ? 0.45 : 1; // trên không đổi hướng chậm hơn => cú nhảy có quán tính
      me.vx += (vx * SPEED * boost - me.vx) * e((want ? 14 : 22) * air); me.vy += (vy * SPEED * boost - me.vy) * e((want ? 14 : 22) * air);
      me.spd = Math.hypot(me.vx, me.vy);
      if (!want && me.spd < 0.2) { me.vx = me.vy = 0; me.spd = 0; }
    }
    const sp = Math.hypot(me.vx, me.vy);
    me.moving = sp > 0.4;
    if (sp > 0) {
      const ox = me.x, oy = me.y, nx = me.x + me.vx * dt, ny = me.y + me.vy * dt;
      const fl = !!me.fly, inB = (a, b) => a > 1.6 && b > 1.6 && a < W - 1.6 && b < H - 1.6; // đang bay: băng qua vật cản, chỉ giữ trong đảo
      if (fl ? inB(nx, me.y) : canStep(me.x, me.y, nx, me.y)) me.x = nx; else me.vx = 0;
      if (fl ? inB(me.x, ny) : canStep(me.x, me.y, me.x, ny)) me.y = ny; else me.vy = 0;
      if (want) { me.dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'down' : 'up'); me.fv = [vx, vy]; }
      if (me.moving) me.anim += dt * Math.min(1, sp / SPEED);
      if (me.path) { me.stuck = Math.hypot(me.x - ox, me.y - oy) < SPEED * dt * 0.25 ? (me.stuck || 0) + dt : 0; if (me.stuck > 0.5) clearPath(); } // kẹt thì huỷ lộ trình
    }
    if (me.moving) {
      if (!$('dialog').classList.contains('hidden')) $('dialog').classList.add('hidden');
      if (!$('shop').classList.contains('hidden')) $('shop').classList.add('hidden');
    }
    if (me.fly) { // độ cao khi bay + hiệu ứng tay lái
      const G = me.fly.glide, F = me.fly;
      // giữ NHẢY khi đang bay: lực đẩy tăng dần trong ~1 s (nhanh hơn + bay cao hơn), nhả ra thì giảm dần
      F.pow = Math.max(0, Math.min(1, (F.pow || 0) + (F.boost ? dt / FLY_RAMP : -dt / 0.9)));
      if (F.boost && F.pow >= 1 && !F.full) { F.full = true; $('btnJump').classList.add('full'); buzz([8, 30, 8]); shake = Math.max(shake, 3); fx.push({ k: 'burst', x: me.x, y: me.y, t: 0, p: 0.6 }); }
      if (!F.boost) F.full = false;
      if (jumpLbl.textContent !== 'TĂNG TỐC') jumpLbl.textContent = 'TĂNG TỐC';
      // (đã bỏ vệt bóng mờ khi bay: nó vẽ ở mặt đất nên trông như bóng mờ dưới chân)
      $('btnJump').style.setProperty('--p', F.pow.toFixed(3));
      if (G && G.soar && G.t >= GLIDE_UP + 0.2) { me.fly.glide = null; } // vọt lên xong thì bay luôn trên trời
      else if (G) { // khinh công: vọt lên GLIDE_H m (ease-out) rồi lướt xuống chậm tới khi chạm đất; giữ NHẢY thì lướt xuống chậm hơn
        G.t += G.t < GLIDE_UP ? dt : dt * (1 - 0.6 * F.pow);
        if (G.t < GLIDE_UP) me.fly.alt = GLIDE_H * (1 - Math.pow(1 - G.t / GLIDE_UP, 3));
        else { const k = (G.t - GLIDE_UP) / GLIDE_DOWN; me.fly.alt = GLIDE_H * Math.pow(Math.max(0, 1 - k), 1.15); if (k >= 1) { stopFly(); toast('🛬 Tiếp đất nhẹ nhàng'); fx.push({ k: 'land', x: me.x, y: me.y, t: 0 }); } }
      } else F.alt += (FLY_ALT + (FLY_ALT_MAX - FLY_ALT) * F.pow - F.alt) * e(F.boost ? 2.2 : 1.6);
      if (roomAt(me.x)) stopFly();
    } else if (!me.jump) { // va chạm: người chơi và NPC là vật thể rắn (bán kính ~0.28), đẩy nhau ra; nhảy lên thì bay qua đầu được
      for (const id in ents) {
        const en = ents[id]; if (en.fly) continue;
        const dx = me.x - en.x, dy = me.y - en.y, d = Math.hypot(dx, dy);
        if (d < 0.56 && d > 1e-4) { const k = (0.56 - d) * 0.6, nx = me.x + dx / d * k, ny = me.y + dy / d * k; if (canStep(me.x, me.y, nx, me.y)) me.x = nx; if (canStep(me.x, me.y, me.x, ny)) me.y = ny; me.vx *= 0.8; me.vy *= 0.8; }
      }
    }
    // bước lên thảm cửa => ra khỏi nhà
    if (roomAt(me.x) && !me.exiting && tileAt(Math.floor(me.x), Math.floor(me.y - 0.15)) === T.MAT) { me.exiting = true; clearPath(); net({ t: 'move', x: me.x, y: me.y, dir: me.dir, moving: false }); net({ t: 'exit' }); }
    // đi hết bậc thang => sang tầng kia (server kiểm tra lại vị trí)
    const st = roomAt(me.x) && stairAt(me.x, me.y - 0.15);
    if (st && st.to != null && rampT(st, me.x, me.y - 0.15) >= 0.8 && Date.now() - (me.stairsAt || 0) > 1500) { me.stairsAt = Date.now(); clearPath(); net({ t: 'move', x: me.x, y: me.y, dir: me.dir, moving: false }); net({ t: 'stairs' }); }
  }
  if (me.actT > 0) me.actT -= dt;
  if (me.jump && (me.jump.t += dt) >= me.jump.dur) { // tiếp đất: nhún + bụi
    me.jump = null; me.land = 0.16; fx.push({ k: 'land', x: me.x, y: me.y, t: 0 }); buzz(8); lastSent = '';
  }
  if (me.land > 0) me.land -= dt;
  for (const id in ents) { const en = ents[id]; if (en.fly) en.flyAlt = (en.flyAlt || 0) + (2.2 - (en.flyAlt || 0)) * Math.min(1, dt * 4); }
  for (const id in ents) { const en = ents[id]; if (en.jump && (en.jump.t += dt) >= en.jump.dur) { en.jump = null; en.land = 0.16; fx.push({ k: 'land', x: en.x, y: en.y, t: 0 }); } if (en.land > 0) en.land -= dt; }
  { const t0 = press && press.mc ? press.t : flyHold ? flyHold.t : 0; if (t0) { const p = Math.min(1, (performance.now() - t0) / QC_MS); if (p > QC_TAP) qcShow(p); } else if (qcEl) qcHide(); }
  if ((facingT -= dt) <= 0) { facingT = 0.15; facingScan(); smartAct(); }
  autoTick(dt);
  if (charge) { // thanh tích lực trên nút nhảy + rung khi đầy
    const p = chargePower(); $('btnJump').style.setProperty('--p', p.toFixed(3)); stick.style.setProperty('--p', p.toFixed(3));
    if (p >= 1 && !charge.full) { charge.full = true; $('btnJump').classList.add('full'); buzz([10, 40, 10]); fx.push({ k: 'burst', x: me.x, y: me.y, t: 0, p: 0.5 }); }
  }
  if (pov.on) { // POV: Q/X quay đầu; đứng yên thì nhân vật nhìn theo hướng camera (E tương tác phía trước)
    const tq = (keys['q'] ? 1 : 0) - (keys['x'] ? 1 : 0);
    if (tq) camera.yawT += tq * dt * 2.3;
    if (!me.moving && !me.dash) { me.fv = [-YS, -YC]; me.dir = Math.abs(YS) > Math.abs(YC) ? (YS < 0 ? 'right' : 'left') : (YC < 0 ? 'down' : 'up'); }
  }
  shake = shake > 0.05 ? shake * Math.exp(-dt * 9) : 0;
  doorWalkIn(dt); oneTick();
  { const dr = nearDoor(); if (dr) doorH = dr.h; doorA += ((dr ? 1 : 0) - doorA) * e(dr ? 9 : 6); if (doorA < 0.01) { doorA = 0; doorH = null; } $('btnE').classList.toggle('glow', !!dr); }
  const state = `${me.x.toFixed(2)},${me.y.toFixed(2)},${me.dir},${me.moving}`;
  if (!me.dash && !me.frozen && t - lastSend > 66 && state !== lastSent) {
    lastSend = t; lastSent = state;
    net({ t: 'move', x: me.x, y: me.y, dir: me.dir, moving: me.moving });
  }
  for (const id in ents) {
    const en = ents[id];
    if (Math.hypot(en.tx - en.x, en.ty - en.y) > 4) { en.x = en.tx; en.y = en.ty; }
    const k = e(12); en.x += (en.tx - en.x) * k; en.y += (en.ty - en.y) * k;
    if (en.moving) en.anim += dt;
  }
  for (const id in pets) {
    const pe = pets[id];
    if (Math.hypot(pe.tx - pe.x, pe.ty - pe.y) > 4) { pe.x = pe.tx; pe.y = pe.ty; }
    const k = e(12); pe.x += (pe.tx - pe.x) * k; pe.y += (pe.ty - pe.y) * k;
    if (pe.moving) pe.anim += dt;
  }
  for (let i = fx.length - 1; i >= 0; i--) if ((fx[i].t += dt) > fxDur(fx[i])) fx.splice(i, 1);
}

let lastOv = 0;
function renderOverlay(time) { // chế độ 3D: three.js vẽ cảnh, canvas 2D chỉ vẽ tên, bong bóng chat, hiệu ứng và HUD
  const dpr = Math.min(window.devicePixelRatio || 1, 2), dt = Math.min(0.1, time - lastOv); lastOv = time;
  VW = innerWidth; VH = innerHeight; Z = 1;
  const cw = Math.round(VW * dpr), ch = Math.round(VH * dpr);
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, VW, VH);
  R3D.frame(time, dt);
  const room = roomAt(me.x), mz = zAt(me.x, me.y), S = R3D.HS;
  const tag = (id, x, y, z, alt) => {
    const p = info[id]; if (!p || (id !== myId && R3D.nearCam(x, y))) return;
    const [hx, hy] = R3D.project(x, y, z + (1.75 + alt) / S); if (hx < -500 || hx > VW + 500 || hy < -100 || hy > VH + 100) return;
    const hat = p.look && p.look.hat, up_ = hat === 'wizard' ? 18 : hat === 'bunny' ? 14 : 0;
    if (p.npc) pill(ctx, hx, hy - 10 - up_, p.name, 'rgba(225,245,255,0.95)', '#2b6f9c', '#7ac4ee');
    else if (id === myId) pill(ctx, hx, hy - 10 - up_, p.name, 'rgba(255,240,200,0.97)', '#a55a00', '#ffb454');
    else pill(ctx, hx, hy - 10 - up_, p.name, 'rgba(255,255,255,0.93)', '#8a3b66', '#ffb3c9');
  };
  for (const id in ents) { const en = ents[id]; if (roomAt(en.x) === room) tag(id, en.x, en.y, zAt(en.x, en.y), en.fly ? (en.flyAlt || 0) : 0); }
  tag(myId, me.x, me.y, mz, me.fly ? me.fly.alt : 0);
  drawFxAll(time);
  for (const id in ents) { const en = ents[id]; if (roomAt(en.x) === room) up(en.x, en.y, zAt(en.x, en.y) + (en.fly ? (en.flyAlt || 0) / S : 0), () => drawBubble(id, en.x, en.y))(); }
  up(me.x, me.y, mz + (me.fly ? me.fly.alt / S : 0), () => drawBubble(myId, me.x, me.y))();
  if (doorH && doorA > 0) drawDoorPrompt(doorH, time, doorA);
  drawTalkHint(); drawAimGuide();
  hudTail(room, mz);
}
function fxDur(f) { return f.k === 'pop' || f.k === 'love' ? 1 : f.k === 'dash' ? 0.7 + 0.3 * (f.p || 0) : f.k === 'sleep' ? 1.6 : f.k === 'burst' ? 0.55 : f.k === 'speed' ? 0.45 : f.k === 'dust' || f.k === 'land' ? 0.45 : 0.6; }
// nhảy: độ cao (px) và co giãn (sx, sy) của nhân vật
const FLY_PX = 28; // 1 đơn vị độ cao bay (3D) = 28 px ở bộ vẽ 2D
function flyAltOf(o) { return o === me ? (me.fly ? me.fly.alt : 0) : (o.fly ? o.flyAlt || 0 : 0); }
function hopFly(o) { // như hopOf, cộng thêm độ cao khi đứng trên mây; phần tử thứ 4 = đang bay
  const h = hopOf(o), a = flyAltOf(o); if (!a) return h;
  return [h[0] + a * FLY_PX + Math.sin(performance.now() / 320 + o.x) * 2, h[1], h[2], 1];
}
function hopOf(o) {
  if (o.jump) { const k = o.jump.t / o.jump.dur, h = Math.sin(Math.PI * k) * JUMP_H, st = k < 0.3 ? 1 - k / 0.3 : 0; return [h, 1 - 0.08 * st, 1 + 0.12 * st]; }
  if (o.land > 0) { const q = o.land / 0.16; return [0, 1 + 0.16 * q, 1 - 0.16 * q]; }
  return [0, 1, 1];
}
function nightAmount() {
  const p = dayPhase();
  return Math.max(0, Math.min(1, Math.cos(p * Math.PI * 2) * 1.4 + 0.1));
}

// Mặt đứng của sườn dốc, theo bất kỳ cạnh nào của ô (vẽ trong không gian mặt đất đã xoay + nghiêng).
// (ax, ay)-(bx, by): cạnh ô (đơn vị ô); a, b: độ nâng của ô này và ô thấp bên cạnh; lum: độ sáng theo hướng mặt
function drawCliff(ax, ay, bx, by, t, a, b, lum) {
  const sandy = t === T.SAND || t === T.SHELL;
  const L = o => [-o * YS, -o * YC];
  const [p1x, p1y] = [ax * TS - cam.x, ay * TS - cam.y], [p2x, p2y] = [bx * TS - cam.x, by * TS - cam.y];
  const [ux, uy] = L(a), [dx, dy] = L(b);
  // làm dày 0.6px dọc theo cạnh để không hở đường nối
  const ex = (p2x - p1x) / TS * 0.6, ey = (p2y - p1y) / TS * 0.6;
  ctx.beginPath();
  ctx.moveTo(p1x + ux - ex, p1y + uy - ey); ctx.lineTo(p2x + ux + ex, p2y + uy + ey);
  ctx.lineTo(p2x + dx + ex, p2y + dy + ey); ctx.lineTo(p1x + dx - ex, p1y + dy - ey); ctx.closePath();
  ctx.fillStyle = cliffCol(sandy, 0, lum); ctx.fill();
  // vân đất: vài vạch ngang chạy theo cạnh
  const h = a - b;
  ctx.strokeStyle = cliffCol(sandy, 1, lum); ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let s = 0.35; s < 1; s += 0.33) { const o = a - h * s, [ox, oy] = L(o), j = (s * 7) % 1 * 0.3; ctx.moveTo(p1x + ox + (p2x - p1x) * (0.1 + j), p1y + oy + (p2y - p1y) * (0.1 + j)); ctx.lineTo(p1x + ox + (p2x - p1x) * (0.6 + j), p1y + oy + (p2y - p1y) * (0.6 + j)); }
  ctx.stroke();
  // mép cỏ/cát phía trên + chân vách tối hơn
  ctx.lineCap = 'round';
  ctx.strokeStyle = sandy ? '#f1e1ab' : '#8fd06a'; ctx.lineWidth = 3.2;
  const [lx, ly] = L(a - 1.6); ctx.beginPath(); ctx.moveTo(p1x + lx, p1y + ly); ctx.lineTo(p2x + lx, p2y + ly); ctx.stroke();
  ctx.strokeStyle = cliffCol(sandy, 2, lum); ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(p1x + dx, p1y + dy); ctx.lineTo(p2x + dx, p2y + dy); ctx.stroke();
}
const CLIFF_C = [['#c99c72', '#b08058', '#a8774f'], ['#e3cd8f', '#d3bb7a', '#cdb472']], cliffMemo = new Map();
function cliffCol(sandy, k, lum) { const key = (sandy ? 'S' : 'D') + k + lum; let c = cliffMemo.get(key); if (!c) { c = shade(CLIFF_C[sandy ? 1 : 0][k], lum); cliffMemo.set(key, c); } return c; }
// bóng tối nhẹ ở chân những ô cao hơn kề bên (ambient occlusion giả)
function groundAO(i, x, y, z) {
  const px = x * TS - cam.x, py = y * TS - cam.y;
  ctx.fillStyle = 'rgba(70,45,110,0.15)';
  if (y > 0 && ZM[i - W] > z) ctx.fillRect(px, py, TS + 0.75, 8);
  if (y < H - 1 && ZM[i + W] > z) ctx.fillRect(px, py + TS - 8, TS + 0.75, 8);
  if (x > 0 && ZM[i - 1] > z) ctx.fillRect(px, py, 8, TS + 0.75);
  if (x < W - 1 && ZM[i + 1] > z) ctx.fillRect(px + TS - 8, py, 8, TS + 0.75);
}
// Vầng sáng trên bậc cửa (vẽ trên mặt đất): vệt nắng hắt ra + vòng sáng lan dần
function drawDoorGlow(h, time, a) {
  const px = (h.doorX + 0.5) * TS - cam.x, py = (h.doorY + 1.1) * TS - cam.y, p = (time * 0.9) % 1;
  ctx.save(); ctx.globalAlpha = Math.min(1, a);
  const g = ctx.createRadialGradient(px, py, 2, px, py, 30);
  g.addColorStop(0, 'rgba(255,236,150,0.85)'); g.addColorStop(0.6, 'rgba(255,214,120,0.35)'); g.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(px, py, 30, 22, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(255,226,120,${(1 - p) * 0.9})`; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(px, py, 10 + p * 22, 7 + p * 15, 0, 0, TAU); ctx.stroke();
  ctx.restore();
}
// Thảm cửa trong nhà: mũi tên nhấp nháy "ra ngoài"
function drawMatHint(room, time) {
  const px = (room.mat[0] + 0.5) * TS - cam.x, py = (room.mat[1] + 0.5) * TS - cam.y, b = Math.sin(time * 4) * 2.5;
  ctx.save(); ctx.globalAlpha = 0.55 + Math.sin(time * 4) * 0.25;
  ctx.fillStyle = '#fff6c8'; ctx.strokeStyle = '#e08a1e'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(px - 7, py - 4 + b); ctx.lineTo(px + 7, py - 4 + b); ctx.lineTo(px, py + 5 + b); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
// Bảng phím "E" phát sáng phía trên cửa (vẽ đứng, sau lớp đêm để luôn sáng): [E] Vào <tên nhà>
function drawDoorPrompt(h, time, a) {
  const [sx, sy] = pov.on ? [VW / 2, VH * 0.66 + 96] : P(h.doorX + 0.5, h.doorY + 1, tz(h.doorX, h.doorY));
  const pop = Math.min(1, a), ease = 1 + 2.2 * Math.pow(pop - 1, 3) + 1.2 * Math.pow(pop - 1, 2); // easeOutBack
  const s = 0.55 + 0.45 * ease, touch = matchMedia('(pointer: coarse)').matches;
  ctx.save(); ctx.globalAlpha = Math.min(1, a * 1.2); ctx.translate(sx, sy - 96 - (1 - pop) * 14); ctx.scale(s, s);
  ctx.font = '800 13px "Nunito", system-ui';
  const txt = (touch ? 'Chạm vào đây · ' : '') + 'Vào ' + h.name, tw = ctx.measureText(txt).width, pw = tw + 62, kx = -pw / 2 + 21;
  doorRect = { h, x0: sx - pw * s / 2 - 10, x1: sx + pw * s / 2 + 10, y0: sy - 96 - 26 * s, y1: sy - 96 + 26 * s, t: performance.now() };
  // quầng sáng + tia sáng xoay chậm quanh phím
  const g = ctx.createRadialGradient(kx, 0, 4, kx, 0, 48);
  g.addColorStop(0, 'rgba(255,240,160,0.8)'); g.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = g; ctx.fillRect(kx - 48, -48, 96, 96);
  ctx.save(); ctx.translate(kx, 0); ctx.rotate(time * 0.8); ctx.fillStyle = 'rgba(255,236,150,0.32)';
  for (let i = 0; i < 8; i++) { ctx.rotate(TAU / 8); ctx.beginPath(); ctx.moveTo(-3, -18); ctx.lineTo(3, -18); ctx.lineTo(0, -40); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  // thân nhãn
  ctx.shadowColor = 'rgba(255,200,60,0.9)'; ctx.shadowBlur = 12 + Math.sin(time * 5) * 5;
  ctx.beginPath(); ctx.roundRect(-pw / 2, -15, pw, 30, 15); ctx.fillStyle = 'rgba(255,255,255,0.97)'; ctx.fill();
  ctx.shadowBlur = 0; ctx.lineWidth = 2.2; ctx.strokeStyle = '#ffcf6b'; ctx.stroke();
  // nắp phím E nổi khối, nhấp nháy theo nhịp
  const k = 1 + Math.sin(time * 5) * 0.06;
  ctx.save(); ctx.translate(kx, 0); ctx.scale(k, k);
  ctx.beginPath(); ctx.roundRect(-13, -11, 26, 25, 7); ctx.fillStyle = '#e8a93a'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(-13, -14, 26, 24, 7); ctx.fillStyle = '#fff6d6'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#e08a1e'; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-9, -11.5, 18, 6, 3); ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill();
  ctx.font = '900 16px "Nunito", system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#b85c00'; ctx.fillText('E', 0, 4.5);
  ctx.restore();
  for (let i = 0; i < 4; i++) { const an = time * 2 + i * TAU / 4; star(ctx, kx + Math.cos(an) * 22, Math.sin(an) * 18, 2.4 + Math.sin(time * 6 + i) * 0.8, i % 2 ? '#fff6a8' : '#ffd1e0'); }
  ctx.font = '800 13px "Nunito", system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = '#a55a00'; ctx.fillText(txt, kx + 23, 4.5);
  // mũi tên nhỏ chỉ xuống cửa
  ctx.fillStyle = '#ffcf6b'; ctx.beginPath(); ctx.moveTo(-6, 15); ctx.lineTo(6, 15); ctx.lineTo(0, 22 + Math.sin(time * 6) * 2); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawDest(d, time) { // dấu điểm đến (trên mặt đất)
  const px = d.x * TS - cam.x, py = d.y * TS - cam.y, p = (time * 1.3) % 1;
  ctx.lineWidth = 3; ctx.strokeStyle = `rgba(255,92,138,${1 - p * 0.7})`;
  ctx.beginPath(); ctx.ellipse(px, py, 8 + p * 9, 6 + p * 6, 0, 0, Math.PI * 2); ctx.stroke();
  heart(ctx, px, py - 6 - Math.abs(Math.sin(time * 5)) * 3, 7, '#ff5c8a');
}

// vòng tích lực dưới chân: cung tròn đầy dần, hạt sáng hút vào trong; đầy thì đổi màu vàng và nhấp nháy
function drawChargeCloud(x, y, p, time) { // mây tụ dưới chân khi giữ nút ở lần chạm thứ 2: to và dày dần theo 3 nhịp
  const beat = Math.min(3, 1 + Math.floor(p * 3)), r = 7 + p * 13, n = 3 + beat * 2;
  ctx.save();
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + time * (0.6 + p), rr = r * (0.55 + 0.45 * Math.sin(i * 2.3 + time * 2) ** 2);
    const px = x + Math.cos(a) * r * 1.1, py = y + 2 + Math.sin(a) * r * 0.38, rad = 4 + p * 7 + Math.sin(time * 5 + i) * 1.2;
    ctx.globalAlpha = 0.55 + 0.4 * p; ctx.fillStyle = beat === 3 ? '#fff7d6' : '#ffffff';
    ctx.beginPath(); ctx.arc(px, py, rad, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.25 * p; ctx.fillStyle = '#9fd8ff'; ctx.beginPath(); ctx.arc(px, py + rad * 0.35, rad * 0.8, 0, TAU); ctx.fill(); void rr;
  }
  ctx.globalAlpha = 0.9; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x, y + 2, r * 0.9, r * 0.32, 0, 0, TAU); ctx.fill();
  if (beat === 3) { ctx.globalAlpha = 0.5 + 0.3 * Math.sin(time * 20); ctx.strokeStyle = '#ffd65a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y + 2, r * 1.4, r * 0.5, 0, 0, TAU); ctx.stroke(); }
  ctx.restore();
}
function drawCharge(x, y, p, time) {
  const full = p >= 1, col = full ? '255,214,90' : p > 0.5 ? '110,215,255' : '255,140,180', r = 13 + 6 * p;
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.25 * p; ctx.fillStyle = `rgba(${col},0.35)`;
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.5, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = `rgba(${col},${full ? 0.75 + 0.25 * Math.sin(time * 18) : 0.95})`;
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.5, r * 0.62, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); ctx.stroke();
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + time * 3, q = (time * 1.6 + i / 8) % 1, rr = (1 - q) * r * 2.2; star(ctx, x + Math.cos(a) * rr * 1.4, y - 10 + Math.sin(a) * rr * 0.6 - q * 10, 2.4, i % 2 ? '#fff' : `rgb(${col})`); }
  ctx.restore();
}
// vệt gió toả từ giữa màn hình khi flash mạnh
function drawSpeedLines(f) {
  const k = f.t / fxDur(f), cx = VW / 2, cy = VH / 2, R = Math.hypot(VW, VH) / 2;
  ctx.save(); ctx.globalAlpha = (1 - k) * 0.55 * f.p; ctx.strokeStyle = '#fff'; ctx.lineCap = 'round';
  for (let i = 0; i < 28; i++) { const a = i * 2.39996 + f.p * 7, r0 = R * (0.45 + 0.25 * ((i * 37) % 10) / 10) + k * 40; ctx.lineWidth = 1.5 + (i % 3); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * (r0 + 60 + 60 * f.p), cy + Math.sin(a) * (r0 + 60 + 60 * f.p)); ctx.stroke(); }
  ctx.restore();
}
function render(time) {
  if (R3D.on) return renderOverlay(time);
  if (pov.on) return renderPov(time);
  const dpr = Math.min(window.devicePixelRatio || 1, 2) * RS.k;
  VW = innerWidth / Z; VH = innerHeight / Z;
  const cw = Math.round(innerWidth * dpr), ch = Math.round(innerHeight * dpr);
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  ctx.setTransform(Z * dpr, 0, 0, Z * dpr, 0, 0);
  cam.x = camera.x * TS - VW / 2; cam.y = camera.y * TS - VH / 2;
  const room = roomAt(me.x), mz = zAt(me.x, me.y);
  ctx.fillStyle = room ? '#4b3651' : '#6bc0ee'; ctx.fillRect(0, 0, VW, VH);
  const GZ = z => (z - camera.z) * LVL * KZ / KY; // độ dời theo độ cao, trong không gian mặt đất đã co
  const lift = off => ctx.translate(-off * YS, -off * YC); // nâng theo chiều "lên" của màn hình (trong không gian đã xoay)
  const halfRows = VH / (TS * KY) / 2, extra = 8 * LVL * KZ / (TS * KY);
  const hw = VW / 2 / TS + 1, hh = halfRows + extra + 1;
  const ex = Math.abs(YC) * hw + Math.abs(YS) * hh, ey = Math.abs(YS) * hw + Math.abs(YC) * hh; // khung nhìn đã xoay
  const x0 = Math.max(0, Math.floor(camera.x - ex) - 2), x1 = Math.min(W - 1, Math.ceil(camera.x + ex) + 2);
  const y0 = Math.max(0, Math.floor(camera.y - ey) - 2), y1 = Math.min(H - 1, Math.ceil(camera.y + ey) + 3);
  const draws = [];

  // ---- lớp mặt đất: xoay quanh tâm màn hình rồi co theo trục Y để tạo góc nghiêng ----
  ctx.save(); ctx.translate(VW / 2, VH / 2); ctx.scale(1, KY); ctx.rotate(camera.yaw); ctx.translate(-VW / 2, -VH / 2);
  if (room) {
    const off = GZ(0);
    lift(off);
    for (let ly = 0; ly < room.h; ly++) for (let lx = 0; lx < room.w; lx++) drawRoomTile(room.x0 + lx, room.y0 + ly, room.grid[ly * room.w + lx], lx, ly, room, time);
    drawMatHint(room, time);
    lift(-off);
    draws.push([depth(room.x0, room.y0 + 0.5), up(room.x0, room.y0 + 1, 0, () => drawBackWall(room, time, nightAmount()))]);
    for (const [kind, fx_, fy_, fw, fh, opt] of room.furn) {
      const ax = room.x0 + fx_;
      if (fw === 1 && fh > 1 && SEG_FURN.has(kind)) { // đồ dài theo chiều dọc phòng: vẽ từng ô để người đứng xen giữa được che đúng
        for (let i = 0; i < fh; i++) { const ay = room.y0 + fy_ + i + 1 - 0.02, seg = { i, n: fh, opt }; draws.push([depth(ax + 0.5, ay), up(ax, ay, 0, () => drawFurn(kind, ax * TS - cam.x, (room.y0 + fy_ + i) * TS - cam.y, TS, TS, time, room.theme, seg))]); }
        continue;
      }
      if (kind === 'stairs' && pushStairs(room, ax, room.y0 + fy_, draws)) continue; // cầu thang đi lên: dựng khối theo đúng độ cao chân nhân vật
      const ay = room.y0 + fy_ + fh - 0.02;
      draws.push([depth(ax + fw / 2, ay), up(ax, ay, 0, () => drawFurn(kind, ax * TS - cam.x, (room.y0 + fy_) * TS - cam.y, fw * TS, fh * TS, time, room.theme, { i: 0, n: 1, opt }))]);
    }
  } else {
    // chỉ lấy các ô thật sự nằm trong màn hình (khung nhìn đã xoay), kèm khoá chiều sâu để vẽ từ xa tới gần
    const tiles = [], keys = [], mx = VW / 2 + 40, top = -VH / 2 - 9 * LVL * KZ, bot = VH / 2 + 70, rot = YS !== 0 || YC !== 1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - camera.x, dy = y + 0.5 - camera.y, rx = (dx * YC - dy * YS) * TS, ry = dx * YS + dy * YC;
      const sy = ry * TS * KY - (ZM[y * W + x] - camera.z) * LVL * KZ;
      if (rx < -mx || rx > mx || sy < top || sy > bot) continue;
      tiles.push(y * W + x); keys.push(ry);
    }
    if (rot) { const ord = tiles.map((_, i) => i).sort((a, b) => keys[a] - keys[b]); for (let i = 0; i < ord.length; i++) ord[i] = tiles[ord[i]]; tiles.length = 0; tiles.push(...ord); }
    // các mặt vách dốc nhìn thấy được: pháp tuyến hướng về phía camera
    const faces = [[0, 1, 0, 1, 1, 1, 1], [0, -1, 0, 0, 1, 0, 0.86], [1, 0, 1, 0, 1, 1, 0.8], [-1, 0, 0, 0, 0, 1, 0.92]]
      .filter(([nx, ny]) => nx * YS + ny * YC > 0.02);
    for (const i of tiles) {
      const x = i % W, y = (i / W) | 0, t = map[i], z = ZM[i], off = GZ(z);
      lift(off);
      drawGround(x, y, t, time);
      if (z) { ctx.fillStyle = `rgba(255,255,255,${z * 0.02})`; ctx.fillRect(x * TS - cam.x, y * TS - cam.y, TS + 0.75, TS + 0.75); } // càng cao càng sáng
      groundAO(i, x, y, z);
      lift(-off);
      for (const [nx, ny, ax, ay, bx, by, lum] of faces) {
        const qx = x + nx, qy = y + ny, zn = (qx < 0 || qy < 0 || qx >= W || qy >= H) ? 0 : ZM[qy * W + qx];
        if (z > zn) drawCliff(x + ax, y + ay, x + bx, y + by, t, off, GZ(zn), lum);
      }
      if (t === T.TREE) draws.push([depth(x + 0.5, y + 0.9), up(x + 0.5, y + 0.9, z, () => drawTree(x, y, time))]);
      else if (t === T.ROCK) draws.push([depth(x + 0.5, y + 0.85), up(x + 0.5, y + 0.85, z, () => drawRock(x, y))]);
      else if (t === T.BUSH) draws.push([depth(x + 0.5, y + 0.85), up(x + 0.5, y + 0.85, z, () => drawBush(x, y, time))]);
      else if (t === T.SOIL) { const pl = plots.get(i); if (pl) draws.push([depth(x + 0.5, y + 0.8), up(x + 0.5, y + 0.8, z, () => drawCrop(x, y, pl[1], pl[2], time))]); }
    }
    for (const h of houses) if (h.x + h.w >= x0 - 4 && h.x <= x1 + 4 && h.y + h.h >= y0 - 4 && h.y <= y1 + 4) {
      // nhà là khối 3D thật (tường + mái chóp), sắp theo tâm nền nhà; bóng đổ nằm trên mặt đất
      const hz = tz(h.x, h.y + h.h - 1), off = GZ(hz);
      lift(off); drawHouseShadow(h); lift(-off);
      draws.push([depth(h.x + h.w / 2, h.y + h.h / 2), () => drawHouse(h, time, hz)]);
    }
    for (const l of lamps) draws.push([depth(l.x, l.y), up(l.x, l.y, zAt(l.x, l.y), () => drawLamp(l, time))]);
  }
  if (me.dest) { const off = GZ(tz(Math.floor(me.dest.x), Math.floor(me.dest.y))); lift(off); drawDest(me.dest, time); lift(-off); }
  if (doorH && doorA > 0) { const off = GZ(tz(doorH.doorX, doorH.doorY + 1)); lift(off); drawDoorGlow(doorH, time, doorA); lift(-off); }
  ctx.restore();

  // ---- các vật đứng, sắp theo chiều sâu ----
  for (const id in ents) { const en = ents[id]; draws.push([depth(en.x, en.y), up(en.x, en.y, zAt(en.x, en.y), () => drawEntity(id, en.x, en.y, sdir(en.dir), en.anim, en.moving, hopFly(en)))]); }
  for (const id in pets) { const pe = pets[id]; if (!room || roomAt(pe.x) === room) draws.push([depth(pe.x, pe.y), up(pe.x, pe.y, zAt(pe.x, pe.y), () => drawPet(id, pe.x, pe.y, sdir(pe.dir), pe.anim, pe.moving))]); }
  const myLook = info[myId] && info[myId].look, myDir = me.fv && (YS !== 0 || YC !== 1) ? sdirV(me.fv[0], me.fv[1]) : sdir(me.dir);
  if (myLook) for (const g of me.trail) draws.push([depth(g.x, g.y) - 0.01, up(g.x, g.y, zAt(g.x, g.y), () => { ctx.globalAlpha = g.life * 0.22; drawChar(ctx, g.x * TS - cam.x, g.y * TS - cam.y, myLook, myDir, 0.1, true); ctx.globalAlpha = 1; })]);
  if (me.cloud > 0) draws.push([depth(me.x, me.y) - 0.025, up(me.x, me.y, mz, () => drawChargeCloud(me.x * TS - cam.x, me.y * TS - cam.y, me.cloud, time))]);
  if (charge && chargePower() > 0.08) draws.push([depth(me.x, me.y) - 0.02, up(me.x, me.y, mz, () => drawCharge(me.x * TS - cam.x, me.y * TS - cam.y, chargePower(), time))]);
  draws.push([depth(me.x, me.y), up(me.x, me.y, mz, () => drawEntity(myId, me.x, me.y, myDir, me.anim, me.moving, hopFly(me)))]);
  draws.sort((a, b) => a[0] - b[0]);
  for (const d of draws) d[1]();

  // ---- sương xa: phía trên màn hình là "xa" camera, càng nghiêng càng mờ sương => cảm giác sâu ----
  if (!room && camera.tilt > 0.03) {
    const n = nightAmount(), k = camera.tilt, sky = n > 0.5 ? '120,110,190' : '222,240,255';
    const hz = ctx.createLinearGradient(0, 0, 0, VH * 0.6);
    hz.addColorStop(0, `rgba(${sky},${0.7 * k})`); hz.addColorStop(0.35, `rgba(${sky},${0.28 * k})`); hz.addColorStop(1, `rgba(${sky},0)`);
    ctx.fillStyle = hz; ctx.fillRect(0, 0, VW, VH * 0.6);
    const fg = ctx.createLinearGradient(0, VH * 0.78, 0, VH); // tiền cảnh tối nhẹ, như ống kính
    fg.addColorStop(0, 'rgba(70,40,90,0)'); fg.addColorStop(1, `rgba(70,40,90,${0.16 * k})`);
    ctx.fillStyle = fg; ctx.fillRect(0, VH * 0.78, VW, VH * 0.22);
  }

  drawFxAll(time);

  if (room) { // ánh đèn ấm trong nhà
    const g = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.2, VW / 2, VH / 2, Math.max(VW, VH) * 0.7);
    g.addColorStop(0, 'rgba(255,214,170,0)'); g.addColorStop(1, 'rgba(70,35,60,0.45)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  } else {
    drawPetals(time, VW, VH);
    // ngày / đêm (tím mộng mơ)
    const n = nightAmount();
    if (n > 0.01) {
      const vw = Math.ceil(VW), vh = Math.ceil(VH);
      if (dark.width !== vw || dark.height !== vh) { dark.width = vw; dark.height = vh; }
      dctx.globalCompositeOperation = 'source-over'; dctx.clearRect(0, 0, vw, vh);
      dctx.fillStyle = `rgba(38,28,92,${0.66 * n})`; dctx.fillRect(0, 0, vw, vh);
      dctx.globalCompositeOperation = 'destination-out';
      const light = (x, y, r, dy = 0) => {
        const [px, p0] = P(x, y, zAt(x, y)), py = p0 + dy;
        const g = dctx.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        dctx.fillStyle = g; dctx.fillRect(px - r, py - r, r * 2, r * 2);
      };
      light(me.x, me.y - 0.6, 150);
      for (const id in ents) light(ents[id].x, ents[id].y - 0.6, 90);
      for (const l of lamps) light(l.x, l.y - 1, 260);
      for (const h of houses) for (const wx of [1, 4]) light(h.x + wx + 0.5, h.y + h.h, 70, YC > 0 ? -54 : 0);
      dctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(dark, 0, 0);
    }
  }

  // bong bóng chat (trên lớp tối)
  for (const id in ents) { const en = ents[id]; up(en.x, en.y, zAt(en.x, en.y), () => drawBubble(id, en.x, en.y))(); }
  up(me.x, me.y, mz, () => drawBubble(myId, me.x, me.y))();
  if (doorH && doorA > 0) drawDoorPrompt(doorH, time, doorA);

  drawTalkHint(); drawAimGuide();

  hudTail(room, mz);
}
let hudPos = '';
// ---- hiệu ứng (dùng chung cho cả hai chế độ nhìn) ----
function drawFxAll(time) {
  for (const f of fx) {
    if (f.k === 'speed') { drawSpeedLines(f); continue; }
    if (pov.on && f.me && f.k === 'dash') { drawPovFlash(f); continue; } // POV: loé sáng quanh mắt thay cho vệt lướt
    const k = f.t / fxDur(f), [px, py] = P(f.x, f.y, zAt(f.x, f.y));
    ctx.globalAlpha = Math.min(1, (1 - k) * 1.6);
    if (f.k === 'pop') {
      ctx.font = '800 17px "Nunito", system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round';
      const txt = '+1 ' + (f.i || '✨'), yy = py - 18 - k * 34;
      ctx.strokeText(txt, px, yy); ctx.fillStyle = '#ff5c8a'; ctx.fillText(txt, px, yy);
    } else if (f.k === 'love') { if (k >= 0) heart(ctx, px + Math.sin(f.t * 7) * 5, py - 22 - k * 30, 5, '#ff5c8a'); }
    else if (f.k === 'splash') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(px, py, 4 + k * 14, 0, Math.PI * 2); ctx.stroke(); }
    else if (f.k === 'sleep') { ctx.font = '800 16px "Nunito", system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#7a6cff'; for (let i = 0; i < 3; i++) ctx.fillText('z', px + 6 + i * 8 + Math.sin(f.t * 6 + i) * 3, py - 18 - i * 10 - k * 26); }
    else if (f.k === 'bad') { ctx.strokeStyle = '#ff4d6d'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(px - 7, py - 7); ctx.lineTo(px + 7, py + 7); ctx.moveTo(px + 7, py - 7); ctx.lineTo(px - 7, py + 7); ctx.stroke(); }
    else if (f.k === 'dash') { // vệt sáng + sao lấp lánh dọc đường lướt, vòng toả ở điểm đến
      const [qx, qy] = P(f.x1, f.y1, zAt(f.x1, f.y1));
      if (pov.on && (px < -9000 || qx < -9000)) { ctx.globalAlpha = 1; continue; } // POV: một đầu ở sau lưng camera
      const gr = ctx.createLinearGradient(px, py - 14, qx, qy - 14), pw = f.p || 0;
      gr.addColorStop(0, pw > 0.5 ? 'rgba(120,230,255,0)' : 'rgba(255,179,201,0)'); gr.addColorStop(1, pw > 0.95 ? 'rgba(255,214,90,0.95)' : pw > 0.5 ? 'rgba(90,200,255,0.9)' : 'rgba(255,92,138,0.85)');
      ctx.strokeStyle = gr; ctx.lineCap = 'round'; ctx.lineWidth = (14 + 12 * pw) * (1 - k) + 2;
      ctx.beginPath(); ctx.moveTo(px, py - 14); ctx.lineTo(qx, qy - 14); ctx.stroke();
      for (let i = 0; i < 7; i++) { const u = (i + 0.5) / 7, wob = Math.sin(i * 2.3 + f.t * 20) * 8; star(ctx, px + (qx - px) * u, py - 14 + (qy - py) * u + wob - k * 14, 4 * (1 - k) + 1.5, i % 2 ? '#fff6a8' : '#ffd1e0'); }
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(qx, qy, 6 + k * 26, 4 + k * 14, 0, 0, Math.PI * 2); ctx.stroke();
    }
    else if (f.k === 'burst') { // sóng xung kích khi flash có tích lực
      const r = 10 + k * (40 + 40 * f.p);
      ctx.lineWidth = 5 * (1 - k) + 1; ctx.strokeStyle = f.p > 0.95 ? '#ffd65a' : '#7fe0ff';
      ctx.beginPath(); ctx.ellipse(px, py - 4, r, r * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; star(ctx, px + Math.cos(a) * r * 1.1, py - 4 + Math.sin(a) * r * 0.6, 3 * (1 - k) + 1, i % 2 ? '#fff' : '#bff1ff'); }
    } else if (f.k === 'dust' || f.k === 'land') { // bụi khi bật nhảy / tiếp đất
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI + (f.k === 'land' ? 0 : Math.PI), r = 4 + k * 16; ctx.beginPath(); ctx.ellipse(px + Math.cos(a) * r * 1.4, py + Math.sin(a) * r * 0.3 - k * 4, 4 * (1 - k) + 1, 3 * (1 - k) + 0.8, 0, 0, Math.PI * 2); ctx.fill(); }
      if (f.k === 'land') { ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(px, py, 6 + k * 18, 3 + k * 7, 0, 0, Math.PI * 2); ctx.stroke(); }
    } else { for (let i = 0; i < 5; i++) { const a = i * 1.3; star(ctx, px + Math.cos(a) * k * 20, py - 10 + Math.sin(a) * k * 18 - k * 8, 3.4, f.k === 'chop' ? '#ffe9a8' : '#e4ddff'); } }
    ctx.globalAlpha = 1;
  }
}
function drawAimGuide() { // đang giữ NHẢY tích lực và vuốt chọn hướng: vẽ mũi tên flash ngay dưới chân nhân vật (giữa màn hình)
  const a = jumpAim; if (!a || !charge || me.fly || !DASH) return;
  const p = chargePower(), [mx, my] = P(me.x, me.y, zAt(me.x, me.y)), col = p >= 1 ? '#ff3d6e' : p > 0.5 ? '#ffb020' : '#19c3ff';
  ctx.save(); ctx.lineCap = 'round';
  ctx.globalAlpha = 0.9; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(mx, my, 26, 0, 7); ctx.stroke();
  ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(mx, my, 26, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke(); // vòng lực
  if (a.v) {
    let [vx, vy] = toWorld(a.v[0], a.v[1]); const l = Math.hypot(vx, vy) || 1, reach = DASH.max + ((DASH.maxCharged || DASH.max) - DASH.max) * p;
    vx /= l; vy /= l; const tx = me.x + vx * reach, ty = me.y + vy * reach, [ex, ey] = P(tx, ty, zAt(tx, ty));
    if (ex > -5000) {
      const ang = Math.atan2(ey - my, ex - mx);
      ctx.setLineDash([10, 8]); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.moveTo(mx + Math.cos(ang) * 30, my + Math.sin(ang) * 30); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(ex + Math.cos(ang) * 12, ey + Math.sin(ang) * 12); ctx.lineTo(ex + Math.cos(ang + 2.5) * 12, ey + Math.sin(ang + 2.5) * 12); ctx.lineTo(ex + Math.cos(ang - 2.5) * 12, ey + Math.sin(ang - 2.5) * 12); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    }
  } else if (matchMedia('(pointer: coarse)').matches) {
    ctx.font = '800 12px "Nunito", system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(20,10,40,0.7)'; ctx.lineWidth = 3;
    ctx.strokeText('vuốt để chọn hướng', mx, my + 44); ctx.fillText('vuốt để chọn hướng', mx, my + 44);
  }
  ctx.restore();
}
function drawTalkHint() { // gợi ý nói chuyện với NPC ở gần
  let near = null;
  for (const id in ents) if (ents[id].npc && Math.hypot(ents[id].x - me.x, ents[id].y - me.y) < 2.2) near = id;
  if (near && doorH && doorA > 0.5) near = null; // đang đứng trước cửa: ưu tiên gợi ý vào nhà
  if (typing || matchMedia('(pointer: coarse)').matches) near = null; // điện thoại đã có dòng gợi ý phía trên và nút E đổi thành 💬; đang gõ chat: không vẽ gợi ý đè lên khung chat
  if (near) {
    ctx.font = '800 13px "Nunito", system-ui'; ctx.textAlign = 'center';
    const txt = `💬 Nói chuyện với ${info[near].name}`, tw = ctx.measureText(txt).width + 22, yy = VH - 150 - (matchMedia('(pointer: coarse)').matches ? 40 : -30);
    ctx.beginPath(); ctx.roundRect(VW / 2 - tw / 2, yy, tw, 28, 14); ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#ffb3c9'; ctx.stroke();
    ctx.fillStyle = '#c2255c'; ctx.fillText(txt, VW / 2, yy + 19);
  }
}
function hudTail(room, mz) {
  // đồng hồ (trục T) + tọa độ (X, Y, Z)
  const hours = dayPhase() * 24;
  const clk = `T ${String(Math.floor(hours)).padStart(2, '0')}:${String(Math.floor((hours % 1) * 60)).padStart(2, '0')} ${hours >= 6 && hours < 18 ? '☀️' : '🌙'}`;
  if (clk !== hudTail.clk) { hudTail.clk = clk; $('hudClock').textContent = clk; } // chỉ chạm DOM khi đổi phút
  const pos = room ? `🏠|–|0.0` : `${me.x.toFixed(1)}|${me.y.toFixed(1)}|${mz.toFixed(1)}`;
  if (pos !== hudPos) { hudPos = pos; const p = pos.split('|'); $('hX').textContent = p[0]; $('hY').textContent = p[1]; $('hZ').textContent = p[2]; }
  if (showMini) drawMinimap(room);
}

// ---------------- Chú thích đồ vật khi rê chuột (máy tính) ----------------
const TILE_TIP = () => ({
  [T.TREE]: ['🌳 Cây xanh', 'Gỗ tốt để làm đồ. Chặt (E) được gỗ, thỉnh thoảng rơi táo.'],
  [T.ROCK]: ['🪨 Tảng đá', 'Đập (E) để lấy đá; đá có tinh thể xanh thì lấp lánh hơn.'],
  [T.BUSH]: ['🫐 Bụi dâu', 'Hái (E) để lấy quả mọng ngọt lịm.'],
  [T.FLOWER]: ['🌸 Thảm hoa', 'Hái (E) một bông hoa — quà tặng ai cũng thích.'],
  [T.MUSHROOM]: ['🍄 Nấm đỏ', 'Mọc ở chỗ râm mát. Hái (E) được.'],
  [T.SHELL]: ['🐚 Vỏ sò', 'Sóng đánh dạt vào bờ. Nhặt (E) làm kỷ niệm.'],
  [T.STUMP]: ['🪵 Gốc cây', 'Cây sẽ mọc lại sau một lúc.'],
  [T.WATER]: ['🌊 Biển', 'Nước trong veo. Đứng cạnh và nhấn E để câu cá.'],
  [T.BRIDGE]: ['🌉 Cầu gỗ', 'Ván gỗ kêu cót két dưới chân.'],
  [T.SAND]: ['🏖️ Bãi cát', 'Cát mịn, ấm nắng.'], [T.ROAD]: ['🛤️ Đường đất', 'Dẫn về quảng trường trung tâm.'],
  [T.PLAZA]: ['⛲ Quảng trường', 'Nơi mọi người tụ họp, trò chuyện.'], [T.GRASS]: ['🌿 Bãi cỏ', ''],
  [T.SOIL]: ['🌾 Ruộng Trại Gió Lành', 'Gieo hạt, tưới nước, chờ chín rồi gặt (E). Hạt giống mua ở Bác Nông.'],
  [T.FLOOR]: ['🪵 Sàn gỗ', ''], [T.MAT]: ['🚪 Thảm cửa', 'Bước lên đây để ra ngoài.'],
});
const SEG_FURN = new Set(['bench', 'banq', 'bar', 'backbar', 'fridge', 'stable']);
const FURN_NAME = {
  beans: '🫘 Kệ hạt cà phê', bar: '☕ Quầy bar Cafe 448', menuboard: '📋 Bảng menu', pastry: '🥐 Tủ bánh', ctable: '🪑 Bàn cà phê', csofa: '🛋️ Sofa da', bench: '🛋️ Ghế tựa dọc tường', rtable: '☕ Bàn tròn nhỏ', fridge: '🧊 Tủ mát', backbar: '☕ Quầy pha chế', altar: '🙏 Bàn thờ Thần Tài', banq: '🛋️ Sofa nệm', stable: '🪑 Bàn vuông nhỏ', chair: '🪑 Ghế tròn', ltable: '🍽️ Bàn dài 4 ghế', glass: '🚪 Cửa kính ban công', ledge: '🌇 Quầy tựa ban công',
  bed: '🛏️ Giường', table: '🍽️ Bàn ăn', counter: '🧾 Quầy', shelf: '🗄️ Kệ đồ', books: '📚 Giá sách', potions: '🧪 Kệ thuốc',
  barrel: '🛢️ Thùng gỗ', plant: '🪴 Chậu cây', furnace: '🔥 Lò nung', anvil: '⚒️ Đe rèn', rack: '🗡️ Giá vũ khí', desk: '🖋️ Bàn làm việc',
  wardrobe: '👗 Tủ áo', fireplace: '🔥 Lò sưởi', dummy: '🎯 Hình nộm tập', reception: '🛎️ Quầy lễ tân', coatrack: '🧥 Giá treo áo',
  stairs: '🪜 Cầu thang', tvcab: '📺 Kệ gỗ + TV', wc: '🚻 Nhà vệ sinh', vach: '🪵 Vách ngăn', carton: '📦 Thùng hàng',
  clock: '🕰️ Đồng hồ quả lắc', nightstand: '💡 Tủ đầu giường', screen: '🌸 Bình phong', sofa: '🛋️ Ghế sofa', coffeetable: '☕ Bàn trà', suitcase: '🧳 Va li',
};
let tipT = null, tipKey = '';
function hideTip() { const el = $('tip'); if (el) el.classList.remove('show'); tipKey = ''; }
function hoverTip(cx, cy) {
  clearTimeout(hoverTip.t);
  hoverTip.t = setTimeout(() => showTip(cx, cy), 90);
}
function showTip(cx, cy) {
  return hideTip(); // đã bỏ chú thích khi trỏ chuột: thay bằng thanh "Trước mặt" (facingScan)
  if (!myId || tiltDrag) return hideTip();
  if (!tipT) tipT = TILE_TIP();
  const [wx, wy] = screenToWorld(cx, cy), tx = Math.floor(wx), ty = Math.floor(wy);
  let title = '', body = '';
  // nhân vật dưới con trỏ
  const vx = cx / Z, vy = cy / Z;
  const ph = pov.on && !R3D.on ? povHit(vx, vy) : null;
  if (false && ph && info[ph]) { const p = info[ph]; title = (p.npc ? '🧑‍🌾 ' : '🙂 ') + p.name; body = p.npc ? (p.title || 'Dân làng') + ' · nhấp để trò chuyện' : 'Người chơi · nhấp để xem hồ sơ'; }
  else if (false) for (const id in ents) { const en = ents[id], [qx, qy] = P(en.x, en.y, zAt(en.x, en.y)); if (Math.abs(qx - vx) < 13 && vy < qy + 4 && vy > qy - 46) { const p = info[id]; if (p) { title = (p.npc ? '🧑‍🌾 ' : '🙂 ') + p.name; body = p.npc ? (p.title || 'Dân làng') + ' · nhấp để trò chuyện' : 'Người chơi · nhấp để xem hồ sơ'; } break; } }
  const room = roomAt(me.x);
  if (!title && room) {
    const f = room.furn.find(([, fx_, fy_, fw, fh]) => tx >= room.x0 + fx_ && tx < room.x0 + fx_ + fw && ty >= room.y0 + fy_ && ty < room.y0 + fy_ + fh);
    if (f) { title = FURN_NAME[f[0]] || '🪑 Đồ nội thất'; body = f[0] === 'stairs' ? 'Đi bộ lên bậc thang (từ chân cầu thang), đi hết các bậc là sang tầng kia. Chạm vào bậc trên cùng để tự đi lên.' : f[0] === 'bed' && room.theme === 'motel' ? 'Ngủ một giấc: 20.000₫ (nhấn E bên cạnh)' : room.theme === 'cafe' && (f[0] === 'bar' || f[0] === 'backbar' || f[0] === 'menuboard') ? 'Nhấn E khi đứng cạnh để xem menu và gọi món.' : 'Nhấn E khi đứng cạnh để xem.'; }
  }
  if (!title && !room) {
    const h = houses.find(h => tx >= h.x && tx < h.x + h.w && ty >= h.y && ty < h.y + h.h);
    if (h) { title = '🏠 ' + h.name; body = (h.desc || '') + ' Đến trước cửa và nhấn E để vào.'; }
    else if (lamps.some(l => Math.hypot(l.x - wx, l.y - wy) < 0.7)) { title = '🏮 Đèn đường'; body = 'Tự sáng khi trời tối.'; }
  }
  if (!title) { const t = tileAt(tx, ty), d = tipT[t]; if (d && d[1]) { [title, body] = d; if (!room && ZM && tx >= 0 && ty >= 0 && tx < W && ty < H && ZM[ty * W + tx] >= 3) body += ` (độ cao ${ZM[ty * W + tx]} m)`; } }
  const el = $('tip');
  if (!title) return hideTip();
  const key = title + body;
  if (key !== tipKey) { tipKey = key; el.replaceChildren(Object.assign(document.createElement('b'), { textContent: title }), Object.assign(document.createElement('span'), { textContent: body })); }
  el.style.transform = `translate(${Math.min(cx + 16, innerWidth - el.offsetWidth - 8)}px, ${Math.min(cy + 18, innerHeight - el.offsetHeight - 8)}px)`;
  el.classList.add('show');
}

// ---------------- Bản đồ nhỏ ----------------
const MINI_COL = ['#6bc0ee', '#fbebb8', '#a6e07f', '#4fb36a', '#b57a4a', '#b5aedc', '#f0d3a8', '#f0dcd9', '#ff8fb1', '#c58a5a', '#ffb3c9', '#d9a066', '#ff6b81', '#2f9e5a', '#ffc9dc'];
MINI_COL[T.SOIL] = '#a8743f';
function buildMinimap() {
  miniBase = document.createElement('canvas'); miniBase.width = W; miniBase.height = H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) paintMiniTile(x, y);
}
function paintMiniTile(x, y) {
  if (!miniBase) return;
  const g = miniBase.getContext('2d'), i = y * W + x, t = map[i];
  g.fillStyle = (t === T.WATER || t === T.BRIDGE || !ZM) ? MINI_COL[t] : shade(MINI_COL[t], 0.88 + ZM[i] * 0.045); // đồi cao hiện sáng hơn
  g.fillRect(x, y, 1, 1);
}
function drawMinimap(room) {
  mctx.imageSmoothingEnabled = false;
  mctx.drawImage(miniBase, 0, 0, 160, 160);
  const s = 160 / W;
  if (me.dest && !room) { mctx.fillStyle = '#ffd43b'; mctx.strokeStyle = '#c2255c'; mctx.lineWidth = 1.5; mctx.beginPath(); mctx.arc(me.dest.x * s, me.dest.y * s, 3.2, 0, Math.PI * 2); mctx.fill(); mctx.stroke(); }
  for (const id in ents) { const en = ents[id]; if (en.x < W) { mctx.fillStyle = en.npc ? '#9fe0ff' : '#fff'; mctx.fillRect(en.x * s - 1.5, en.y * s - 1.5, 3, 3); } }
  for (const h of houses) if (h.theme === 'cafe') { // đánh dấu Cafe 448
    const cx = (h.x + h.w / 2) * s, cy = (h.y + h.h / 2) * s;
    mctx.fillStyle = '#c8874a'; mctx.strokeStyle = '#fffaf3'; mctx.lineWidth = 1.5; mctx.beginPath(); mctx.arc(cx, cy, 4, 0, Math.PI * 2); mctx.fill(); mctx.stroke();
  }
  const [mx, my] = room ? [room.door[0] + 0.5, room.door[1] + 0.5] : [me.x, me.y];
  if (!room) { // hình nón tầm nhìn theo hướng camera
    const a = Math.atan2(-YC, -YS), r = 22;
    mctx.fillStyle = 'rgba(255,255,255,0.35)'; mctx.beginPath(); mctx.moveTo(mx * s, my * s);
    mctx.arc(mx * s, my * s, r, a - 0.55, a + 0.55); mctx.closePath(); mctx.fill();
  }
  mctx.fillStyle = '#ff3b3b'; mctx.fillRect(mx * s - 2, my * s - 2, 4, 4);
}

// ---------------- Điều khiển cảm ứng ----------------
// Cần điều khiển ảo (joystick) cho điện thoại
const stick = $('stick'), knob = $('knob'); let stickId = null;
function stickMove(e) {
  const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy; const max = r.width / 2 - 20, d = Math.hypot(dx, dy);
  if (d > max) { dx *= max / d; dy *= max / d; }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  const th = 14; keys['a'] = dx < -th; keys['d'] = dx > th; // POV: gạt ngang là đi ngang; nhìn quanh bằng ngón kia (kéo nửa phải màn hình) keys['w'] = dy < -th; keys['s'] = dy > th; // POV: gạt ngang để quay đầu thay vì đi ngang
  stickVec = [dx / max, dy / max];
  // gạt cần 2 lần liên tiếp cùng hướng (thả về giữa rồi gạt lại trong ~0.35 giây) => flash
  const on = Math.hypot(dx, dy) > max * 0.6, t = performance.now(), a = Math.atan2(dy, dx);
  if (on && !stickOn) {
    if (lastFlick && t - lastFlick.t < 360 && Math.abs(Math.atan2(Math.sin(a - lastFlick.a), Math.cos(a - lastFlick.a))) < 0.8) { lastFlick = null; flashScreen(dx, dy); knob.classList.add('zap'); setTimeout(() => knob.classList.remove('zap'), 260); }
    else lastFlick = { t, a };
  }
  stickOn = on;
}
let stickVec = [0, 0], stickOn = false, lastFlick = null;
function stickEnd() { stickId = null; stickOn = false; stickVec = [0, 0]; stickFull = 0; knob.style.transform = ''; knob.classList.remove('drag'); stick.classList.remove('float'); stick.style.left = stick.style.top = stick.style.bottom = ''; for (const k of 'wasd') keys[k] = false; if (autoRun) keys['w'] = true; }
// ---- Tự động hoá di chuyển (nút ✨ trong menu): chạy liên tục, camera xoay theo hướng rẽ, nút tương tác thông minh ----
let autoMode = readJSON('dgl_auto') !== false, autoRun = false, stickFull = 0, runStill = 0;
function setAuto(on) { autoMode = on; localStorage.setItem('dgl_auto', JSON.stringify(on)); $('btnAuto').classList.toggle('on', on); if (!on) cancelAutoRun(); toast(on ? '✨ Tự động: BẬT — gạt cần lên hết ~1 giây để tự chạy, camera tự xoay khi rẽ' : '✨ Tự động: TẮT'); }
function cancelAutoRun() { if (!autoRun) return; autoRun = false; runStill = 0; knob.classList.remove('lock'); if (stickId == null) for (const k of 'wasd') keys[k] = false; }
$('btnAuto').classList.toggle('on', autoMode);
$('btnAuto').addEventListener('click', () => setAuto(!autoMode));
function autoTick(dt) { // gọi mỗi khung hình
  if (!R3D.on) { if (autoRun) cancelAutoRun(); povTurn(dt); return; } // nút ✨ chỉ hiện và chỉ có tác dụng ở màn hình 3D
  const m = Math.hypot(...stickVec);
  if (autoMode && stickId != null && !autoRun) { // giữ cần lên hết ~0,8s => khoá chạy tự động, nhấc tay ra vẫn chạy
    if (m > 0.9 && stickVec[1] < -0.45) { stickFull = stickFull || performance.now(); if (performance.now() - stickFull > 800) { autoRun = true; knob.classList.add('lock'); buzz(18); toast('🏃 Tự chạy — chạm cần điều khiển để dừng'); } } else stickFull = 0;
  }
  if (autoRun) { if (me.frozen || roomAt(me.x) || me.fly) cancelAutoRun(); else if (!me.moving) { runStill += dt; if (runStill > 0.6) { cancelAutoRun(); toast('🛑 Dừng tự chạy'); } } else runStill = 0; }
  // rẽ: gạt cần lên + sang bên => camera xoay theo hướng rẽ (như game góc nhìn sau lưng)
  if (pov.on) povTurn(dt);
  else if (autoMode && stickId != null && !roomAt(me.x) && stickVec[1] < -0.3 && Math.abs(stickVec[0]) > 0.28) camera.yawT -= stickVec[0] * dt * 1.1 * AUTOTURN;
}
const AUTOTURN = 1;
function povTurn(dt) { // POV: nhìn quanh tách khỏi cần đi (kéo nửa phải màn hình), chỉ còn quay theo cần khi đang bay
  if (!pov.on || stickId == null || !me.fly) return;
  const sx = stickVec[0], m = Math.abs(sx); if (m > 0.12) camera.yawT -= Math.sign(sx) * (m - 0.12) * dt * 3.2;
}
stick.addEventListener('pointerdown', e => { e.preventDefault(); cancelAutoRun(); stickId = e.pointerId; stick.setPointerCapture(stickId); knob.classList.add('drag'); stickMove(e); });
// Cần điều khiển nổi: chạm vào nửa trái màn hình là cần xuất hiện ngay dưới ngón tay (không cần nhắm vào nút). Chạm nhanh vẫn là "đi tới điểm đó".
// ===== Điều khiển bằng cử chỉ (màn hình không cần nút di chuyển) =====
// kéo: cần nổi hiện dưới ngón tay · chạm: đi tới / nói chuyện / vào cửa · chạm 2 lần: flash tới đó
// vuốt nhanh rồi nhấc: nhảy (vuốt 2 lần liền: lên mây) · giữ yên ~0,45 s: tích lực, kéo chọn hướng, nhả: flash xa
// đang kéo mà chạm thêm ngón thứ hai: nhảy
const joyZone = $('joyZone'); let joyDown = null, joy2 = null;
function floatStick(x, y) {
  const sw = stick.offsetWidth, cx = Math.max(sw / 2 + 8, Math.min(innerWidth - sw / 2 - 8, x)), cy = Math.max(sw / 2 + 8, Math.min(innerHeight - sw / 2 - 8, y));
  stick.classList.add('float'); stick.style.bottom = 'auto'; stick.style.left = (cx - sw / 2) + 'px'; stick.style.top = (cy - sw / 2) + 'px';
}
function gestureJump(e) { spaceDown(e); spaceUp(); }
// POV trên điện thoại: ngón chạm nửa phải màn hình (hoặc ngón thứ hai khi đang đi) = kéo để nhìn quanh 360°, ngẩng / cúi; không phụ thuộc cần đi
let povLook = null;
joyZone.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' || !myId) return;
  e.preventDefault();
  if (pov.on && !povLook && (joyDown || stickId != null || e.clientX > innerWidth * 0.45)) {
    try { joyZone.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
    povLook = { id: e.pointerId, x: e.clientX, y: e.clientY, a: camera.yawT, p: pov.pitch, t: performance.now(), moved: false, solo: !joyDown && stickId == null }; return;
  }
  if (joyDown || stickId != null) { joy2 = { id: e.pointerId, t: performance.now() }; return; } // ngón thứ hai
  cancelAutoRun(); try { joyZone.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
  const d = joyDown = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), on: false, hold: false };
  d.timer = setTimeout(() => { // giữ yên: tích lực flash
    if (joyDown !== d || d.on || me.fly || me.frozen || !DASH) return;
    d.hold = true; jumpAim = { id: d.id, x: d.x, y: d.y, v: null };
    if (!charge) { charge = { t: performance.now(), full: false }; net({ t: 'charge', on: 1 }); }
    floatStick(d.x, d.y); stick.classList.add('aiming'); buzz(12);
  }, 450);
});
joyZone.addEventListener('pointermove', e => {
  const L = povLook; if (L && e.pointerId === L.id) {
    if (!L.moved && Math.hypot(e.clientX - L.x, e.clientY - L.y) < 8) return;
    L.moved = true; camera.yawT = L.a - (e.clientX - L.x) / 200; setPitch(L.p + (e.clientY - L.y) / 340); return;
  }
  const d = joyDown; if (!d || e.pointerId !== d.id) return;
  if (d.hold) { // đang tích lực: kéo để chọn hướng
    const a = jumpAim, dx = e.clientX - a.x, dy = e.clientY - a.y, l = Math.hypot(dx, dy);
    if (l < 18) return;
    a.v = [dx / l, dy / l]; a.x = e.clientX; a.y = e.clientY;
    const R = stick.offsetWidth / 2 - 20; knob.style.transform = `translate(${(a.v[0] * R).toFixed(1)}px, ${(a.v[1] * R).toFixed(1)}px)`;
    return;
  }
  if (!d.on) {
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 12) return;
    clearTimeout(d.timer); d.on = true; stickId = e.pointerId; floatStick(d.x, d.y); knob.classList.add('drag');
  }
  stickMove(e);
});
const joyUp = e => {
  const L = povLook; if (L && e.pointerId === L.id) { povLook = null; if (e.type === 'pointerup' && L.solo && !L.moved && performance.now() - L.t < 350) handleTap(L.x, L.y); return; }
  if (joy2 && e.pointerId === joy2.id) { if (e.type === 'pointerup' && performance.now() - joy2.t < 300) gestureJump(e); joy2 = null; return; }
  const d = joyDown; if (!d || e.pointerId !== d.id) return;
  joyDown = null; clearTimeout(d.timer);
  const dt = performance.now() - d.t, dist = Math.hypot(e.clientX - d.x, e.clientY - d.y);
  if (d.hold) { // nhả sau khi tích lực
    const a = jumpAim; jumpAim = null; stick.classList.remove('aiming');
    if (a && a.v && charge && !me.fly) flashScreen(a.v[0], a.v[1]);
    spaceUp(); stickEnd(); return;
  }
  if (d.on) { stickEnd(); if (e.type === 'pointerup' && dt < 320 && dist > 45 && dist / dt > 0.3) gestureJump(e); return; } // vuốt nhanh => nhảy
  if (e.type === 'pointerup' && dt < 350) handleTap(d.x, d.y);
};
joyZone.addEventListener('pointerup', joyUp); joyZone.addEventListener('pointercancel', joyUp);


// Nút nhảy (= Space): chạm để nhảy, giữ để tích lực · Nút ⚡: flash theo hướng cần điều khiển (hoặc hướng đang nhìn).
// Mỗi nút giữ ngón tay riêng (pointer capture), nên vừa giữ cần điều khiển vừa nhảy / flash được cùng lúc.
function holdButton(el, down, up) {
  el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ } el.classList.add('pressed'); down(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, () => { if (!el.classList.contains('pressed')) return; el.classList.remove('pressed'); if (up) up(); });
  el.addEventListener('contextmenu', e => e.preventDefault());
}
// Đang giữ nút NHẢY (tụ lực) mà vuốt ngón tay: hướng vuốt cuối cùng là hướng flash khi nhả, không cần cần điều khiển bên trái
let jumpAim = null;
const jumpBtn = $('btnJump');
// MỘT NÚT cho mọi kiểu di chuyển:
//  chạm: nhảy ngay · giữ: tụ lực (vòng sáng quanh nút), vuốt ngón tay để chọn hướng rồi nhả => flash xa theo hướng đó
//  (giữ mà không vuốt nhưng đang đẩy cần điều khiển: nhả ra flash theo hướng cần; không có hướng nào: nhả ra không làm gì thêm)
//  chạm 2 lần: cưỡi mây bay ngay · chạm 2 lần và GIỮ: mây tụ dưới chân qua 3 nhịp (nhịp 1 mây nhỏ, nhịp 2 mây dày) — tới nhịp 3: khinh công vọt lên rồi bay luôn trên trời
//  đang bay: giữ = tăng tốc, chạm 2 lần = hạ cánh
const ONE = { BEAT: 0.45, last: 0, hold: null };
function oneReset() { jumpBtn.classList.remove('cloud', 'b1', 'b2', 'b3'); jumpBtn.style.setProperty('--p', 0); if (!me.fly) jumpLbl.textContent = 'NHẢY'; me.cloud = 0; }
function aimReset() { jumpAim = null; jumpBtn.classList.remove('aim'); stick.classList.remove('aiming'); if (stickId == null) knob.style.transform = ''; }
holdButton(jumpBtn, e => {
  if (me.fly) return spaceDown(e);
  if (!myId || me.frozen) return;
  const now = performance.now();
  if (now - ONE.last < 400 && !roomAt(me.x)) { // lần chạm thứ 2 (và giữ): tụ mây
    ONE.last = 0; aimReset(); spaceUp();
    ONE.hold = { t: now, beat: 0 }; jumpBtn.classList.add('cloud'); clearPath(); me.steer = null; return;
  }
  ONE.last = now;
  // chạm: nhảy ngay, đồng thời bắt đầu tụ lực (giữ càng lâu flash càng xa)
  if (!charge) { charge = { t: now, full: false }; net({ t: 'charge', on: 1 }); }
  jumpAim = { id: e.pointerId, x: e.clientX, y: e.clientY, v: null };
  jump();
}, () => {
  if (me.fly) { if (ONE.hold) { ONE.hold = null; oneReset(); } return spaceUp(); }
  if (ONE.hold) { const h = ONE.hold; ONE.hold = null; oneReset(); if (!h.done) startFly(); return; } // nhả trước nhịp 3 (chạm 2 lần): cưỡi mây
  const a = jumpAim, held = charge ? performance.now() - charge.t : 0; aimReset();
  if (charge && held > 300 && !me.fly) { // đã giữ để tụ lực: nhả ra thì flash
    if (a && a.v) flashScreen(a.v[0], a.v[1]);
    else if (Math.hypot(...stickVec) > 0.25) flashScreen(...stickVec);
  }
  spaceUp();
});
function oneTick() { // gọi mỗi khung hình: mây tụ theo nhịp
  const h = ONE.hold; if (!h || h.done) return;
  const el = (performance.now() - h.t) / 1000, beat = Math.min(3, 1 + Math.floor(el / ONE.BEAT)), p = Math.min(1, el / (ONE.BEAT * 3));
  me.cloud = p; jumpBtn.style.setProperty('--p', p.toFixed(3));
  if (beat !== h.beat) {
    h.beat = beat; jumpBtn.classList.remove('b1', 'b2', 'b3'); jumpBtn.classList.add('b' + beat); buzz(beat === 3 ? [12, 30, 12] : 10);
    jumpLbl.textContent = beat === 3 ? 'KHINH CÔNG' : 'MÂY ' + beat;
    fx.push({ k: 'dust', x: me.x, y: me.y, t: 0 });
  }
  if (el >= ONE.BEAT * 3) { h.done = true; me.cloud = 0; startGlide(true); }
}
jumpBtn.addEventListener('pointermove', e => {
  const a = jumpAim; if (!a || e.pointerId !== a.id || me.fly) return;
  const dx = e.clientX - a.x, dy = e.clientY - a.y, d = Math.hypot(dx, dy);
  if (d < 22) return; // mỗi đoạn vuốt đủ dài mới đổi hướng, để ngón tay rung nhẹ không làm lệch
  a.v = [dx / d, dy / d]; a.x = e.clientX; a.y = e.clientY;
  jumpBtn.style.setProperty('--aim', Math.atan2(dy, dx).toFixed(3) + 'rad'); jumpBtn.classList.add('aim');
  if (stickId == null) { const R = stick.offsetWidth / 2 - 20; knob.style.transform = `translate(${(a.v[0] * R).toFixed(1)}px, ${(a.v[1] * R).toFixed(1)}px)`; stick.classList.add('aiming'); } // nút giữa cần điều khiển chỉ theo hướng flash
});
// Nút 🕊️ BAY: giữ để tụ lực (xanh → vàng → ĐỎ) rồi nhả => khinh công; đang bay thì chạm để hạ cánh
let flyHold = null;
holdButton($('btnFly'), () => { if (me.fly) { stopFly(); toast('🛬 Hạ cánh'); return; } if (roomAt(me.x) || me.frozen) return toast('🏠 Ra ngoài trời mới bay được'); flyHold = { t: performance.now() }; }, () => {
  if (!flyHold) return; const p = Math.min(1, (performance.now() - flyHold.t) / QC_MS); flyHold = null; qcHide();
  if (p >= QC_RED) startGlide(); else toast('💨 Giữ nút tới vùng ĐỎ rồi nhả để bay');
});
// Nút E thông minh: đổi biểu tượng theo thứ đang đối diện / ở gần
function smartAct() {
  const b = $('btnE'), ico = b.firstChild; if (!b || !ico) return;
  const dr = nearDoor(); let icon = 'E', on = false;
  if (dr) { icon = '🚪'; on = true; }
  else if (facing && /nhấn E/.test(facing.hint)) { on = true; icon = facing.kind === 'npc' ? '💬' : facing.title.includes('Cầu thang') ? '🪜' : '✋'; }
  else { let nearNpc = false; for (const id in ents) if (ents[id].npc && Math.hypot(ents[id].x - me.x, ents[id].y - me.y) < 2.2) { nearNpc = true; break; } if (nearNpc) { icon = '💬'; on = true; } }
  if (ico.textContent !== icon) ico.textContent = icon;
  b.classList.toggle('ready', on);
}
holdButton($('btnFlash'), () => { if (Math.hypot(...stickVec) > 0.25) flashScreen(...stickVec); else dashKey(); });
stick.addEventListener('pointermove', e => { if (e.pointerId === stickId) stickMove(e); });
for (const ev of ['pointerup', 'pointercancel']) stick.addEventListener(ev, e => { if (e.pointerId === stickId) stickEnd(); });
$('btnHelp').addEventListener('click', () => $('help').classList.toggle('hidden'));

// ---------------- Trang giới thiệu, điều hướng và đăng xuất ----------------
// #home (mặc định): website tĩnh giới thiệu game · #play: tạo nhân vật / vào game
let leaving = false;
// Chạy trên server thật thì trang chủ (/) là website quán Cafe 448 và game ở /dao-gio-lanh: mở thẳng màn hình vào game,
// còn "về trang giới thiệu" / đăng xuất (#home) đưa về mục Trò chơi của website quán. Bản chơi thử (demo) giữ trang giới thiệu cũ.
const CAFE_SITE = !window.__process && location.pathname === '/dao-gio-lanh';
function route() {
  if (leaving) return;
  const play = location.hash === '#play' || (CAFE_SITE && location.hash !== '#home');
  if (CAFE_SITE && !play && !myId) { location.replace('/#tro-choi'); return; }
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
// Hoạt cảnh trang giới thiệu: xem hero.js
route();
$('btnMap').addEventListener('click', toggleMini);
$('btn3d').addEventListener('click', toggle3d);
function toggleBuild() { // xây dựng cần cảnh 3D: khi 3D đang tạm ẩn thì chỉ quản trị viên mới dựng cảnh 3D lúc bấm Xây dựng
  if (!ALLOW_3D && isAdmin && !R3D.ok) try { R3D.init(); } catch (e) { console.warn(e); }
  R3D.toggleBuild();
  if (!ALLOW_3D && R3D.ok && !R3D.build && R3D.on) R3D.setOn(false);
}
$('btnBuild').addEventListener('click', toggleBuild);
$('btnE').addEventListener('click', interact);
$('btnChat').addEventListener('click', () => { if (chatCollapsed()) setChat(false); chatInput.focus(); });
