// =============================================================
//  GÓC NHÌN THỨ NHẤT (POV) — nhìn đảo qua mắt nhân vật
//  Kỹ thuật "voxel space": mỗi cột màn hình bắn một tia từ mắt ra xa, lấy mẫu
//  bản đồ độ cao (địa hình bậc thang + khối nhà mái chóp) và vẽ từ gần tới xa,
//  nhớ điểm cao nhất đã vẽ của cột (y-buffer) nên mỗi điểm ảnh chỉ tô một lần.
//  Ảnh được vẽ vào khung độ phân giải thấp (ImageData) rồi phóng lên màn hình;
//  độ phân giải tự hạ / nâng theo thời gian vẽ để luôn mượt.
//  Cây, đá, bụi, đèn: tấm hình đứng (billboard) lấy từ hình vẽ sẵn của art.js,
//  kiểm tra chiều sâu từng điểm ảnh. Nhân vật: vẽ bằng drawChar, cắt theo chiều sâu.
//  Toạ độ: tia đi theo "khoảng cách phía trước" t, nên chiều sâu = t cho mọi thứ.
// =============================================================
const PV = {
  PLV: 0.5,       // một bậc độ cao = nửa ô
  EYE: 1.3,       // mắt cao hơn chân 1.3 ô
  R: 8,           // số điểm ảnh vân (texel) mỗi cạnh ô
  WALL: 2.2, RISE: 1.7, // nhà: tường cao, mái chóp nhô thêm
  q: 0, ema: 6, qT: 0, far: 70, stepK: 0.012,
  bw: 0, bh: 0, buf: null, bctx: null, img: null, U: null, D: null,
  tex: null, hgt: null, hidx: null, hs: [], map: null, zm: null, objs: null, maxH: 1,
  spr: new Map(), rooms: new Map(), hits: [],
  ex: 0, ey: 0, fx: 0, fy: -1, rx: 1, ry: 0, sc: 1, hor: 0, eyeH: 1.3, vq: 1, pitchS: 0.06, kick: 0, fogC: 0, fogCss: '#fff',
};

// ---- màu: '#rrggbb' -> số 32 bit theo thứ tự byte của ImageData (0xAABBGGRR) ----
function pc(col, k = 1) { // nhận cả '#rrggbb' lẫn 'rgb(r,g,b)' (kết quả của shade())
  let r0, g0, b0;
  if (col[0] === '#') { const n = parseInt(col.slice(1, 7), 16); r0 = (n >> 16) & 255; g0 = (n >> 8) & 255; b0 = n & 255; } else [r0, g0, b0] = col.match(/\d+/g).map(Number);
  const r = Math.min(255, r0 * k) | 0, g = Math.min(255, g0 * k) | 0, b = Math.min(255, b0 * k) | 0;
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}
function pmul(c, k) {
  const r = Math.min(255, (c & 255) * k) | 0, g = Math.min(255, ((c >> 8) & 255) * k) | 0, b = Math.min(255, ((c >> 16) & 255) * k) | 0;
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}
const pavg = (a, b) => ((((a & 0xfefefe) >>> 1) + ((b & 0xfefefe) >>> 1)) | 0xff000000) >>> 0;
const rgbOf = hex => { const n = parseInt(hex.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mixRgb = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;

const PAL = {
  grass: [pc('#a6e07f'), pc('#9cd876')], grass2: pc('#93cf6d'), blade: pc('#7cbf5c'), bladeHi: pc('#c6f0a2'),
  sand: [pc('#fbebb8'), pc('#f6e3a6')], sandDot: pc('#e2c98b'),
  road: [pc('#f3d9b1'), pc('#eed0a5')], pebble: pc('#d8bd96'),
  soil: [pc('#b98a5e'), pc('#b3845a')], furrow: pc('#9a6c44'),
  plaza: [pc('#f6e7e3'), pc('#efdcd9')], grout: pc('#dcc6c1'),
  water: [pc('#6bc0ee'), pc('#74c8f2')], deep: [pc('#58b0e6'), pc('#5db4e9')], foam: pc('#f2fbff'), shore: pc('#a5def8'),
  plank: [pc('#d9a066'), pc('#cf9658')], plankGap: pc('#9c6a40'),
  stump: pc('#c58a5a'), ring: pc('#8a5a34'),
  flowers: ['#ff8fb1', '#ffd23f', '#ffffff', '#b79cf2', '#ff9f5a'].map(h => pc(h)), fcenter: pc('#ffe066'),
  mush: pc('#ff6b81'), white: pc('#ffffff'), shell: pc('#ffc9dc'),
};
// vách đất (mặt bên của bậc địa hình): [đất | cát | gỗ cầu] × 4 hướng mặt × 2 vân
const FACE_LUM = [0.8, 0.95, 0.72, 1.0];
const CLIFF = [['#c99c72', '#b8895f'], ['#e3cd8f', '#d6bf80'], ['#b07a4c', '#9c6a40']].map(p => FACE_LUM.map(l => p.map(h => pc(h, l))));
const LIP = FACE_LUM.map(l => pc('#86c766', l));
// mẫu sóng nước lấp lánh (lặp 64×64 điểm vân)
const WPAT = new Uint8Array(64 * 64);
for (let v = 0; v < 64; v++) for (let u = 0; u < 64; u++) {
  const s = Math.sin(u * 0.39 + Math.sin(v * 0.21) * 2.2) + Math.sin(v * 0.47 - u * 0.13);
  WPAT[v * 64 + u] = s > 1.8 ? 2 : s > 1.45 ? 1 : 0;
}

// ---------------- Dựng dữ liệu đảo: vân mặt đất, độ cao, nhà ----------------
const NB8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
function povPaintTile(x, y) {
  const R = PV.R, TW = W * R, i = y * W + x, t = map[i], z = ZM ? ZM[i] : 0, tex = PV.tex;
  PV.hgt[i] = t === T.WATER ? -0.14 : t === T.BRIDGE ? 0.08 : z * PV.PLV;
  const lum = 1 + z * 0.03, ck = (x + y) & 1;
  let land = 0, deep = false, horiz = false;
  if (t === T.WATER) { // ô đất kề bên => bọt sóng phía đó; xa bờ => nước sâu
    for (let k = 0; k < 8; k++) { const v = tileAt(x + NB8[k][0], y + NB8[k][1]); if (v !== T.WATER && v !== T.BRIDGE) land |= 1 << k; }
    if (!land) { deep = true; for (let dy = -3; dy <= 3 && deep; dy++) for (let dx = -3; dx <= 3; dx++) if (tileAt(x + dx, y + dy) !== T.WATER) { deep = false; break; } }
  }
  if (t === T.BRIDGE) horiz = tileAt(x - 1, y) !== T.WATER || tileAt(x + 1, y) !== T.WATER;
  const put = (u, v, c) => { if (u >= 0 && v >= 0 && u < R && v < R) tex[(y * R + v) * TW + x * R + u] = lum !== 1 && t !== T.WATER ? pmul(c, lum) : c; };
  for (let v = 0; v < R; v++) for (let u = 0; u < R; u++) {
    const n = hash(x * R + u + 7, y * R + v + 3);
    let c;
    if (t === T.WATER) {
      c = (deep ? PAL.deep : PAL.water)[ck];
      let fd = 9; const e = R - 1;
      if (land & 1) fd = Math.min(fd, e - u); if (land & 2) fd = Math.min(fd, u);
      if (land & 4) fd = Math.min(fd, e - v); if (land & 8) fd = Math.min(fd, v);
      if (land & 16) fd = Math.min(fd, Math.max(e - u, e - v)); if (land & 32) fd = Math.min(fd, Math.max(u, e - v));
      if (land & 64) fd = Math.min(fd, Math.max(e - u, v)); if (land & 128) fd = Math.min(fd, Math.max(u, v));
      if (fd === 0) c = PAL.foam; else if (fd === 1) c = n < 0.55 ? PAL.foam : PAL.shore; else if (fd === 2 && n < 0.6) c = PAL.shore;
    } else if (t === T.SAND || t === T.SHELL) c = n < 0.1 ? PAL.sandDot : PAL.sand[n < 0.5 ? ck : 1 - ck];
    else if (t === T.ROAD) c = n < 0.07 ? PAL.pebble : PAL.road[n < 0.6 ? ck : 1 - ck];
    else if (t === T.PLAZA) c = u === 0 || v === 0 ? PAL.grout : PAL.plaza[ck];
    else if (t === T.BRIDGE) c = (horiz ? u % 3 : v % 3) === 2 ? PAL.plankGap : PAL.plank[n < 0.5 ? 0 : 1];
    else if (t === T.SOIL) c = v % 3 === 1 ? PAL.furrow : PAL.soil[n < 0.5 ? ck : 1 - ck]; // luống cày
    else { // cỏ và mọi thứ mọc trên cỏ
      c = n < 0.07 ? PAL.blade : n > 0.965 ? PAL.bladeHi : n < 0.3 ? PAL.grass2 : PAL.grass[ck];
      const cx = u - 3.5, cy = v - 4;
      if (t === T.TREE && cx * cx + cy * cy < 10) c = pmul(c, 0.76); // bóng tán cây
      else if ((t === T.ROCK || t === T.BUSH) && cx * cx + cy * cy < 6) c = pmul(c, 0.84);
    }
    put(u, v, c);
  }
  // điểm xuyết
  if (t === T.FLOWER) for (let k = 0; k < 6; k++) { const r = hash(x * 7 + k, y * 3 + k); put(1 + ((r * 6) | 0), 1 + ((hash(x + k, y * 5 + k) * 6) | 0), PAL.flowers[(r * 5 * 7 | 0) % 5]); }
  else if (t === T.STUMP) { for (let v = 2; v < 6; v++) for (let u = 2; u < 6; u++) put(u, v, (u === 2 || u === 5 || v === 2 || v === 5) ? PAL.ring : PAL.stump); put(3, 3, PAL.ring); }
  else if (t === T.MUSHROOM) { const a = 1 + ((hash(x, y + 9) * 4) | 0); put(a, 3, PAL.mush); put(a + 1, 3, PAL.mush); put(a, 4, PAL.white); put(a + 3, 5, PAL.mush); }
  else if (t === T.SHELL) { const a = 2 + ((hash(x + 3, y) * 3) | 0); put(a, 3, PAL.shell); put(a + 1, 3, PAL.shell); put(a, 4, PAL.shell); }
}
function povHouse(h) {
  const st = h.st || (h.theme === 'cafe' ? CAFE_HOUSE : HOUSE_STYLES[[...h.name].reduce((a, c) => a + c.charCodeAt(0), 0) % HOUSE_STYLES.length]);
  const base = tz(h.x, h.y + h.h - 1) * PV.PLV, L = [1, 0.8, 0.9, 1.04]; // mặt: 0 nam (trước), 1 bắc, 2 đông, 3 tây
  const set = l => ({
    wall: pc(st.wall, l * 0.97), wall2: pc(st.wall, l * 0.87), trim: pc(st.trim, l), stone0: pc('#cfc6dc', l), stone1: pc('#b9afc9', l),
    door: pc('#b07a4c', l), door2: pc('#9c6a40', l), knob: pc('#ffd23f'), frame: pc('#ffffff', l * 0.96),
    glass: pc('#bfe6ff', l), glassHi: pc('#f4fcff'), glow: pc('#ffd98a'), shutter: pc(st.roof, l * 0.95),
  });
  return {
    X0: h.x, X1: h.x + h.w, Y0: h.y, Y1: h.y + h.h, xc: h.x + h.w / 2, yc: h.y + h.h / 2, ihw: 2 / h.w, ihd: 2 / h.h, w: h.w, d: h.h,
    base, top: base + PV.WALL, rise: PV.RISE, du0: h.doorX - h.x + 0.1, du1: h.doorX - h.x + 0.9,
    wf: [1.5, h.w - 1.5], wb: [1.5, h.w - 1.5], ws: [h.h / 2],
    cf: L.map(set), roof: L.map(l => [pc(st.roof, l), pc(st.roofHi, l * 0.97)]), ridge: L.map(l => pc(st.trim, l * 0.9)),
  };
}
function povBuild() {
  const R = PV.R;
  PV.tex = new Uint32Array(W * H * R * R); PV.hgt = new Float32Array(W * H); PV.hidx = new Int16Array(W * H).fill(-1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) povPaintTile(x, y);
  PV.hs = houses.map(povHouse);
  houses.forEach((h, n) => { for (let y = h.y; y < h.y + h.h; y++) for (let x = h.x; x < h.x + h.w; x++) if (x >= 0 && y >= 0 && x < W && y < H) PV.hidx[y * W + x] = n; });
  let mh = 0; for (let i = 0; i < PV.hgt.length; i++) if (PV.hgt[i] > mh) mh = PV.hgt[i];
  for (const o of PV.hs) mh = Math.max(mh, o.top + o.rise);
  PV.maxH = mh + 0.05; PV.map = map; PV.zm = ZM; PV.objs = null;
}
function povTileChanged(x, y) { if (PV.tex && PV.map === map && x >= 0 && y >= 0 && x < W && y < H) { povPaintTile(x, y); PV.objs = null; } }

// ---------------- Hình đứng (billboard): lấy điểm ảnh từ hình vẽ của art.js ----------------
function povSprite(key, w, h, ox, oy, art) {
  let s = PV.spr.get(key);
  if (s) return s;
  const res = 2, c = document.createElement('canvas'); c.width = w * res; c.height = h * res;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.scale(res, res); g.translate(ox, oy); g.lineJoin = 'round'; g.lineCap = 'round'; art(g);
  const d = g.getImageData(0, 0, c.width, c.height);
  s = { w: c.width, h: c.height, ax: ox * res, ay: oy * res, res, px: new Uint32Array(d.data.buffer) };
  PV.spr.set(key, s); return s;
}
function lampArt(g, lit) { // cột đèn lồng (giống drawLamp nhưng vẽ vào hình riêng)
  g.beginPath(); g.moveTo(-6, 0); g.lineTo(-4, -5); g.lineTo(4, -5); g.lineTo(6, 0); g.closePath();
  g.fillStyle = '#d9d3ea'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = OUT; g.stroke();
  blob(g, -2, -34, 4, 30, 2, '#8d6e8f', OUT, 1.2);
  for (const yy of [-12, -26]) blob(g, -3, yy, 6, 2.4, 1, '#a88aa9', OUT, 0.9);
  g.strokeStyle = '#6ccb7e'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-2, -5); g.bezierCurveTo(4, -10, -4, -16, 2, -22); g.stroke();
  leaf(g, 3, -10, 1.8, '#6ccb7e', 0.8); leaf(g, -3, -17, 1.8, '#6ccb7e', -0.8); petalFlower(g, 2, -22, 1.2, '#ff8fb1');
  g.beginPath(); g.moveTo(-8, -47); g.lineTo(0, -54); g.lineTo(8, -47); g.closePath(); g.fillStyle = '#7b5e7c'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = OUT; g.stroke();
  disc(g, 0, -55.5, 1.6, '#ffd84d', OUT, 0.9);
  blob(g, -6, -47, 12, 12, 2, lit ? '#ffe58a' : '#fff6d8', OUT, 1.4);
  if (lit) { oval(g, 0, -40, 1.8, 3, '#ff9f43'); oval(g, 0, -39.5, 0.9, 1.6, '#fff6c8'); }
  blob(g, -7, -36, 14, 2.6, 1, '#7b5e7c', OUT, 1);
}
function povObjs() {
  const out = [], PL = PV.PLV;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, t = map[i];
    if (t === T.SOIL) { const pl = plots.get(i); if (pl) out.push({ x: x + 0.5, y: y + 0.6, z: ZM[i] * PL, s: 1, sp: povSprite(`c${pl[1]}${pl[2]}`, 32, 30, 16, 26, g => cropArt(g, pl[1], pl[2], 0, false)) }); continue; }
    if (t !== T.TREE && t !== T.ROCK && t !== T.BUSH) continue;
    const r = hash(x, y), z = ZM[i] * PL;
    if (t === T.TREE) {
      const sakura = hash(x + 91, y + 17) > 0.8, alt = ZM[i];
      if (!sakura && alt >= 4) { const a = Math.min(alt, 6), hi = r > 0.7 ? 1 : 0; out.push({ x: x + 0.5, y: y + 0.6, z, s: 1.8, sp: povSprite(`p${a}${hi}`, 40, 54, 20, 48, g => pineArt(g, hi ? 0.8 : 0.2, a)) }); }
      else { const rb = Math.floor(r * 12), rq = (rb + 0.5) / 12; out.push({ x: x + 0.5, y: y + 0.6, z, s: 1.7, sp: povSprite(`t${sakura ? 1 : 0}${rb}`, 52, 60, 26, 53, g => { treeBaseArt(g, rq); treeCanopyArt(g, rq, sakura); }) }); }
    } else if (t === T.ROCK) { const rb = Math.floor(r * 10); out.push({ x: x + 0.5, y: y + 0.6, z, s: 1.25, sp: povSprite(`r${rb}`, 40, 34, 20, 28, g => rockArt(g, (rb + 0.5) / 10)) }); }
    else { const rb = Math.floor(r * 10); out.push({ x: x + 0.5, y: y + 0.6, z, s: 1.25, sp: povSprite(`b${rb}`, 38, 34, 19, 28, g => bushArt(g, (rb + 0.5) / 10)) }); }
  }
  for (const l of lamps) out.push({ x: l.x, y: l.y + 0.3, z: zAt(l.x, l.y) * PL, s: 1.35, lamp: true });
  PV.lampOff = povSprite('lamp0', 24, 64, 12, 60, g => lampArt(g, false)); PV.lampOn = povSprite('lamp1', 24, 64, 12, 60, g => lampArt(g, true));
  PV.objs = out;
}

// ---------------- Nội thất: mỗi phòng có vân sàn, tường và đồ đạc riêng ----------------
const FURN_POV = { // [mặt trên, mặt bên, chiều cao (ô)]
  bed: ['#ffffff', '#ff8fb1', 0.55], table: ['#d9a066', '#a97c55', 0.75], counter: ['#c9a27a', '#8a6248', 1.0], shelf: ['#b07a4c', '#8a5a34', 1.9],
  books: ['#b07a4c', '#8a5a34', 2.0], potions: ['#b07a4c', '#8a5a34', 1.9], barrel: ['#b5703f', '#8a5a34', 0.9], plant: ['#5fbf72', '#c97a4a', 1.1],
  furnace: ['#8d8496', '#6b6478', 1.4], anvil: ['#6b6b78', '#4a4a55', 0.7], rack: ['#a97c55', '#8a8a9a', 1.5], desk: ['#c9a27a', '#8a6248', 0.8],
  wardrobe: ['#c58a5a', '#a06a40', 2.1], fireplace: ['#c9b8c8', '#a898a8', 1.3], dummy: ['#e9d6a8', '#b5a070', 1.6], reception: ['#c9a27a', '#e8577a', 1.05],
  coatrack: ['#8a5a34', '#6b4a2a', 1.7], clock: ['#a06a40', '#7a4f2e', 2.2], nightstand: ['#d9a066', '#b07a4c', 0.55], screen: ['#ffe3ee', '#ff8fb1', 1.7],
  sofa: ['#7fcfc0', '#5aa89a', 0.75], coffeetable: ['#d9a066', '#a97c55', 0.45], suitcase: ['#c97a4a', '#8a5a34', 0.5],
  beans: ['#6b4a36', '#4e392c', 1.8], bar: ['#4e392c', '#3b2a20', 1.1], menuboard: ['#3b2a20', '#2f3a33', 2.0], pastry: ['#fffaf3', '#d9c2a7', 1.2],
  ctable: ['#c8874a', '#8a6248', 0.75], csofa: ['#8a6248', '#6b4a36', 0.75],
  bench: ['#9a6643', '#5e3c26', 0.55], banq: ['#9fb8aa', '#6f8a7c', 0.55], rtable: ['#e9d4b6', '#4e392c', 0.72], stable: ['#d9a066', '#4e392c', 0.7],
  chair: ['#e9d4b6', '#8a6248', 0.48], ltable: ['#d9a066', '#a97c55', 0.75], fridge: ['#d9dde3', '#aab0b9', 1.9], backbar: ['#e9d4b6', '#4e392c', 1.0],
  altar: ['#e0b040', '#b0302a', 0.9], glass: ['#cfe8f2', '#9cc7d8', 2.3], ledge: ['#7a5a46', '#b5a090', 1.0], vach: ['#c59360', '#6b4a36', 2.3],
};
const SHELF_KINDS = new Set(['shelf', 'books', 'potions', 'beans', 'pastry']);
const SHELF_ITEMS = ['#ff8fb1', '#6fb7f2', '#ffd23f', '#7fd18b', '#b79cf2', '#ff9f5a'].map(h => pc(h));
function povRoomData(r) {
  let d = PV.rooms.get(r.x0);
  if (d) return d;
  const R = PV.R, w = r.w, hh = r.h, TW = w * R, tex = new Uint32Array(w * hh * R * R), hgt = new Float32Array(w * hh), kind = new Array(w * hh).fill(null);
  const pal = r.theme === 'motel' ? { paper: MOTEL.paper, stripe: MOTEL.paper2, floor: MOTEL.floor[0], floor2: MOTEL.floor[1], wood: MOTEL.wood, wood2: MOTEL.wood2, mat: MOTEL.runner }
    : r.theme === 'cafe' ? { paper: CAFE_C.cream, stripe: CAFE_C.latte, floor: '#a8785a', floor2: '#9a6c50', wood: CAFE_C.dark2, wood2: CAFE_C.dark, mat: CAFE_C.caramel }
      : (([a, b, f]) => ({ paper: a, stripe: b, floor: f, floor2: shade(f, 0.92), wood: '#c9a27a', wood2: '#a97c55', mat: '#e8577a' }))(roomStyle(r));
  for (const [k, fx_, fy_, fw, fh] of r.furn) for (let y = fy_; y < fy_ + fh; y++) for (let x = fx_; x < fx_ + fw; x++) kind[y * w + x] = k;
  const fl = [pc(pal.floor), pc(pal.floor2)], seam = pc(pal.floor, 0.8); // ô thảm cửa là khung cửa cao như tường nên mặt trên mang màu tường
  for (let ly = 0; ly < hh; ly++) for (let lx = 0; lx < w; lx++) {
    const i = ly * w + lx, t = r.grid[i], k = kind[i], F = k && FURN_POV[k];
    hgt[i] = t === T.WALL || t === T.MAT ? 2.9 : t === T.FURN ? (F ? F[2] : 0.9) : 0;
    if (t === T.MAT) kind[i] = 'door'; // ô thảm cửa = khung cửa mở ra ngoài
    for (let v = 0; v < R; v++) for (let u = 0; u < R; u++) {
      const gy = ly * R + v, gx = lx * R + u, n = hash(gx + r.x0, gy + 5);
      let c;
      if (t === T.WALL || t === T.MAT) c = pc('#8a6a78');
      else if (t === T.FURN) { const edge = u === 0 || v === 0 || u === R - 1 || v === R - 1; c = pc(F ? F[0] : '#c9a27a', edge ? 0.86 : n < 0.15 ? 0.95 : 1); }
      else { const row = gy >> 1; c = ((gx + row * 3) % 9 === 0 || (gy % 2 === 0 && n < 0.04)) ? seam : fl[row & 1]; } // ván sàn so le
      tex[gy * TW + gx] = c;
    }
  }
  const side = FACE_LUM.map(l => ({ paper: pc(pal.paper, l), stripe: pc(pal.stripe, l), wood: pc(pal.wood, l), wood2: pc(pal.wood2, l), trim: pc('#ffffff', l * 0.95) }));
  d = { r, w, h: hh, TW, tex, hgt, kind, side, top: 2.9 };
  PV.rooms.set(r.x0, d); return d;
}
function povRoomWall(S, u, v) { // giấy dán tường sọc, ốp gỗ chân tường, phào trần
  if (v < 0.12) return S.wood2;
  if (v < 0.92) return (u * 3) % 1 < 0.06 ? S.wood2 : S.wood;
  if (v < 1.0) return S.trim;
  if (v > 2.72) return v > 2.8 ? S.trim : S.wood;
  return ((u * 4) | 0) & 1 ? S.stripe : S.paper;
}
function povRoomDoor(S, u, v) { // cửa đôi bằng gỗ: ô kính phía trên (thấy trời), ô gỗ phía dưới, tay nắm vàng
  const a = Math.abs((u % 1) - 0.5);
  if (v > 2.12 || a > 0.46) return povRoomWall(S, u, v);
  if (v > 2.02 || a > 0.4) return S.wood2;
  if (a < 0.016) return DOORC.gap;
  if (a < 0.07 && v > 0.93 && v < 1.07) return DOORC.knob;
  const b = a - 0.016, inX = b > 0.06 && b < 0.32;
  if (inX && v > 1.12 && v < 1.88) { // kính: trời xanh nhạt + vệt sáng chéo
    if (b < 0.075 || b > 0.305 || v < 1.135 || v > 1.865) return DOORC.dark;
    const d = b * 1.4 + (v - 1.12); return d > 0.5 && d < 0.6 ? DOORC.hi : DOORC.glass[Math.min(2, ((1.88 - v) * 4) | 0)];
  }
  if (inX && v > 0.22 && v < 0.88) return b < 0.075 || b > 0.305 || v < 0.235 || v > 0.865 ? DOORC.dark : DOORC.panel;
  return DOORC.wood;
}
const DOORC = { gap: pc('#6b4a2a'), knob: pc('#ffd23f'), dark: pc('#a06a40'), wood: pc('#c58a5a'), panel: pc('#b97d4e'), hi: pc('#f4fcff'), glass: ['#a9dcf8', '#c3e8fb', '#dff3ff'].map(h => pc(h)) };
function povFurnSide(k, lumI, u, v, topH) {
  const F = FURN_POV[k] || ['#c9a27a', '#a97c55'];
  if (topH - v < 0.06) return pc(F[0], FACE_LUM[lumI] * 0.92);
  if (v < 0.06) return pc(F[1], FACE_LUM[lumI] * 0.6);
  if (SHELF_KINDS.has(k)) { // kệ: các tầng gỗ, trên mỗi tầng một hàng đồ màu
    const lvl = v / 0.42, fr = lvl % 1;
    if (fr < 0.14) return pc(F[1], FACE_LUM[lumI]);
    if (fr > 0.85) return pc(F[1], FACE_LUM[lumI] * 0.55);
    return pmul(SHELF_ITEMS[(((u * 9) | 0) + ((lvl | 0) * 3)) % SHELF_ITEMS.length], FACE_LUM[lumI]);
  }
  if (k === 'bed' && v > 0.32) return pc('#ffffff', FACE_LUM[lumI]);
  if (k === 'furnace' && v > 0.25 && v < 0.85 && (u % 1) > 0.2 && (u % 1) < 0.8) return pc(v < 0.5 ? '#ffb347' : v < 0.7 ? '#ff7a3a' : '#3b2a33');
  if (k === 'fireplace' && v < 0.8 && (u % 1) > 0.25 && (u % 1) < 0.75) return pc(v < 0.35 ? '#ff9f43' : '#3b2a33');
  return pc(F[1], FACE_LUM[lumI] * ((v * 6) % 1 < 0.08 ? 0.85 : 1));
}

// ---------------- Tường nhà nhìn từ ngoài (u dọc mặt tường, v tính từ chân tường) ----------------
let EMIT = false; // điểm ảnh tự phát sáng (cửa sổ ban đêm) => không bị làm tối
function povWall(o, f, u, v, n) {
  const C = o.cf[f];
  EMIT = false;
  if (v < 0.2) return ((((u * 3) | 0) + ((v * 10) | 0)) & 1) ? C.stone0 : C.stone1;
  if (v > PV.WALL - 0.13) return C.trim;
  const len = f < 2 ? o.w : o.d;
  if (u < 0.09 || u > len - 0.09) return C.trim;
  if (f === 0 && u > o.du0 && u < o.du1 && v < 1.45) { // cửa ra vào
    if (u < o.du0 + 0.07 || u > o.du1 - 0.07 || v > 1.38) return C.trim;
    if (Math.abs(u - (o.du1 - 0.18)) < 0.045 && Math.abs(v - 0.74) < 0.05) return C.knob;
    return ((((u - o.du0) * 7) | 0) & 1) ? C.door : C.door2;
  }
  const wins = f === 0 ? o.wf : f === 1 ? o.wb : o.ws;
  for (let j = 0; j < wins.length; j++) {
    const du = u - wins[j];
    if (v > 0.72 && v < 1.52) {
      const a = du < 0 ? -du : du;
      if (a < 0.38) {
        if (a > 0.31 || v < 0.79 || v > 1.45 || a < 0.025 || Math.abs(v - 1.12) < 0.025) return C.frame;
        if (n > 0.2) { EMIT = true; return C.glow; }
        const s = du + (v - 1.1) * 0.6; return s > 0.1 && s < 0.19 ? C.glassHi : C.glass;
      }
      if (a < 0.52) return C.shutter;
    }
  }
  return (v * 4.5) % 1 < 0.1 ? C.wall2 : C.wall;
}

// ---------------- Quét tia: ngoài đảo ----------------
function povTerrain(time, n) {
  const bw = PV.bw, bh = PV.bh, U = PV.U, D = PV.D, sc = PV.sc, isc = 1 / sc, hor = PV.hor, eyeH = PV.eyeH;
  const ex = PV.ex, ey = PV.ey, fx = PV.fx, fy = PV.fy, rx = PV.rx, ry = PV.ry;
  const tex = PV.tex, hgt = PV.hgt, hidx = PV.hidx, hs = PV.hs, R = PV.R, TW = W * R, FAR = PV.far, maxH = PV.maxH, stepK = PV.stepK;
  const NR = 1 - 0.56 * n, NG = 1 - 0.6 * n, NB = 1 - 0.34 * n;
  const fog = PV.fogC, FR = fog & 255, FG = (fog >> 8) & 255, FB = (fog >> 16) & 255;
  const wt = (time * 5) | 0, foam = PAL.foam, ocean = PAL.deep[0], fogStart = FAR * 0.28, fogLen = FAR - fogStart;
  for (let c = 0; c < bw; c++) {
    const u = (c + 0.5 - bw / 2) * isc, dx = fx + rx * u, dy = fy + ry * u;
    let yb = bh, t = 0.15, tp = 0.15, pi = -2, ph = 1e9, phi = -1, pIx = -1, sideI = 0, cl = 0;
    let wo = null, wf = 0, wu = 0;
    while (t < FAR) {
      if ((eyeH < maxH ? hor + (eyeH - maxH) * sc / t : hor) >= yb) break; // không còn gì cao đủ để lộ ra phía trên (mắt cao hơn mọi thứ: dừng ở đường chân trời)
      const x = ex + dx * t, y = ey + dy * t;
      let h, col, i = -1, hi = -1, ix = -1;
      if (x >= 0 && y >= 0 && x < W && y < H) {
        ix = x | 0; const iy = y | 0; i = iy * W + ix; hi = hidx[i];
        if (hi >= 0) { // mái chóp: cao dần vào giữa, 4 mặt sáng tối khác nhau, gờ mái và diềm
          const o = hs[hi], ax = (x > o.xc ? x - o.xc : o.xc - x) * o.ihw, ay = (y > o.yc ? y - o.yc : o.yc - y) * o.ihd, m = ax > ay ? ax : ay;
          h = o.top + o.rise * (1 - m);
          const f = ax > ay ? (x > o.xc ? 2 : 3) : (y > o.yc ? 0 : 1), dd = ax - ay;
          col = (dd < 0.03 && dd > -0.03) || m > 0.95 ? o.ridge[f] : o.roof[f][((1 - m) * o.rise * 7 | 0) & 1];
        } else {
          h = hgt[i]; col = tex[((y * R) | 0) * TW + ((x * R) | 0)];
          if (h < 0) { const w = WPAT[((((y * 8) | 0) - wt) & 63) * 64 + ((((x * 8) | 0) + wt) & 63)]; if (w === 2) col = pavg(col, foam); else if (w === 1) col = pavg(pavg(col, foam), col); }
        }
      } else { h = -0.14; col = ocean; const w = WPAT[((((y * 8) | 0) - wt) & 63) * 64 + ((((x * 8) | 0) + wt) & 63)]; if (w === 2) col = pavg(col, foam); }
      if (i !== pi) { // sang ô mới: ghi nhận mặt vách bị tia chạm (để tô mặt bên)
        sideI = ix !== pIx ? (dx > 0 ? 0 : 1) : (dy > 0 ? 2 : 3);
        if (hi >= 0) {
          if (hi !== phi) {
            const o = hs[hi], qx = ex + dx * tp, qy = ey + dy * tp; wo = o;
            if (qx < o.X0) { wf = 3; wu = o.Y1 - y; } else if (qx >= o.X1) { wf = 2; wu = y - o.Y0; } else if (qy < o.Y0) { wf = 1; wu = o.X1 - x; } else { wf = 0; wu = x - o.X0; }
          }
        } else { wo = null; const tt = i >= 0 ? map[i] : T.WATER; cl = tt === T.BRIDGE ? 2 : (tt === T.SAND || tt === T.SHELL || tt === T.WATER) ? 1 : 0; }
        pi = i; phi = hi; pIx = ix;
      }
      const sy = hor + (eyeH - h) * sc / t;
      if (sy < yb) {
        const ys = sy > 0 ? sy | 0 : 0;
        let f = t > fogStart ? (t - fogStart) / fogLen : 0; f = f * f * (3 - 2 * f);
        const g1 = 1 - f, kr = NR * g1, kg = NG * g1, kb = NB * g1, fr = FR * f, fg = FG * f, fb = FB * f;
        const dh = tp * isc, rise = h - ph > 0.004, C2 = CLIFF[cl][sideI], lip = LIP[sideI];
        let hp = eyeH - (yb - 0.5 - hor) * dh, p = (yb - 1) * bw + c;
        for (let py = yb - 1; py >= ys; py--, p -= bw, hp += dh) {
          let cc = col, aR = kr, aG = kg, aB = kb;
          if (rise && hp < h - 0.003) {
            if (wo) { if (hp < wo.top) { cc = povWall(wo, wf, wu, hp - wo.base, n); if (EMIT) { aR = aG = aB = g1; } } }
            else cc = h - hp < 0.06 && cl === 0 ? lip : C2[((hp * 5) | 0) & 1];
          }
          U[p] = 0xff000000 | (((cc >> 16 & 255) * aB + fb) << 16) | (((cc >> 8 & 255) * aG + fg) << 8) | ((cc & 255) * aR + fr);
          D[p] = t;
        }
        yb = ys;
        if (yb <= 0) break;
      }
      ph = h; tp = t; t += 0.01 + t * stepK;
    }
    for (let py = 0, p = c; py < yb; py++, p += bw) { U[p] = 0; D[p] = 1e9; }
  }
}

// ---------------- Quét tia: trong nhà ----------------
function povTerrainRoom(rd) {
  const bw = PV.bw, bh = PV.bh, U = PV.U, D = PV.D, sc = PV.sc, isc = 1 / sc, hor = PV.hor, eyeH = PV.eyeH;
  const ex = PV.ex, ey = PV.ey, fx = PV.fx, fy = PV.fy, rx = PV.rx, ry = PV.ry, R = PV.R;
  const { r, w, h: hh, TW, tex, hgt, kind, side } = rd, x0 = r.x0, y0 = r.y0, FAR = 34;
  for (let c = 0; c < bw; c++) {
    const u = (c + 0.5 - bw / 2) * isc, dx = fx + rx * u, dy = fy + ry * u;
    let yb = bh, t = 0.12, tp = 0.12, pi = -2, ph = 1e9, pIx = -1, sideI = 0, wu = 0;
    while (t < FAR) {
      if (hor + (eyeH - 2.95) * sc / t >= yb) break;
      const lx = ex + dx * t - x0, ly = ey + dy * t - y0;
      if (lx < 0 || ly < 0 || lx >= w || ly >= hh) break;
      const ix = lx | 0, i = (ly | 0) * w + ix, h = hgt[i], col = tex[((ly * R) | 0) * TW + ((lx * R) | 0)];
      if (i !== pi) { sideI = ix !== pIx ? (dx > 0 ? 0 : 1) : (dy > 0 ? 2 : 3); wu = sideI < 2 ? ly : lx; pi = i; pIx = ix; }
      const sy = hor + (eyeH - h) * sc / t;
      if (sy < yb) {
        const ys = sy > 0 ? sy | 0 : 0, dh = tp * isc, rise = h - ph > 0.004, k = kind[i], door = k === 'door', wall = h > 2.5, S = side[sideI];
        const dim = 1 - Math.min(0.35, t * 0.018); // xa thì tối dần như ánh đèn
        let hp = eyeH - (yb - 0.5 - hor) * dh, p = (yb - 1) * bw + c;
        for (let py = yb - 1; py >= ys; py--, p -= bw, hp += dh) {
          let cc = col;
          if (rise && hp < h - 0.003) cc = door ? povRoomDoor(S, wu, hp) : wall ? povRoomWall(S, wu, hp) : k ? povFurnSide(k, sideI, wu, hp, h) : S.wood2;
          U[p] = 0xff000000 | (((cc >> 16 & 255) * dim) << 16) | (((cc >> 8 & 255) * dim) << 8) | ((cc & 255) * dim);
          D[p] = t;
        }
        yb = ys;
        if (yb <= 0) break;
      }
      ph = h; tp = t; t += 0.008 + t * 0.01;
    }
    for (let py = 0, p = c; py < yb; py++, p += bw) { U[p] = 0; D[p] = 1e9; }
  }
}

// ---------------- Hình đứng có kiểm tra chiều sâu ----------------
function povBillboards(n) {
  if (!PV.objs) povObjs();
  const bw = PV.bw, bh = PV.bh, U = PV.U, D = PV.D, sc = PV.sc, hor = PV.hor, eyeH = PV.eyeH;
  const ex = PV.ex, ey = PV.ey, fx = PV.fx, fy = PV.fy, rx = PV.rx, ry = PV.ry, FAR = PV.far, tanH = bw / 2 / sc + 0.25;
  const NR = 1 - 0.56 * n, NG = 1 - 0.6 * n, NB = 1 - 0.34 * n, fog = PV.fogC, FR = fog & 255, FG = (fog >> 8) & 255, FB = (fog >> 16) & 255;
  const fogStart = FAR * 0.28, fogLen = FAR - fogStart, lit = n > 0.15, objs = PV.objs;
  for (let j = 0; j < objs.length; j++) {
    const o = objs[j], vx = o.x - ex, vy = o.y - ey, t = vx * fx + vy * fy;
    if (t < 0.3 || t > FAR) continue;
    const s = vx * rx + vy * ry;
    if ((s < 0 ? -s : s) > t * tanH + 1.5) continue;
    const sp = o.lamp ? (lit ? PV.lampOn : PV.lampOff) : o.sp, k = sc / t, m = k * o.s / (32 * sp.res);
    const x0 = bw / 2 + s * k - sp.ax * m, y0 = hor + (eyeH - o.z) * k - sp.ay * m, x1 = x0 + sp.w * m, y1 = y0 + sp.h * m;
    if (x1 <= 0 || x0 >= bw || y1 <= 0 || y0 >= bh) continue;
    let f = t > fogStart ? (t - fogStart) / fogLen : 0; f = f * f * (3 - 2 * f);
    const g1 = 1 - f, glow = o.lamp && lit, kr = (glow ? 1 - 0.3 * n : NR) * g1, kg = (glow ? 1 - 0.3 * n : NG) * g1, kb = (glow ? 1 - 0.2 * n : NB) * g1, fr = FR * f, fg = FG * f, fb = FB * f;
    const c0 = Math.max(0, Math.ceil(x0 - 0.5)), c1 = Math.min(bw, Math.ceil(x1 - 0.5)), r0 = Math.max(0, Math.ceil(y0 - 0.5)), r1 = Math.min(bh, Math.ceil(y1 - 0.5));
    const im = 1 / m, sw = sp.w, px = sp.px;
    for (let c = c0; c < c1; c++) {
      const su = ((c + 0.5 - x0) * im) | 0;
      if (su < 0 || su >= sw) continue;
      for (let r = r0, p = r0 * bw + c; r < r1; r++, p += bw) {
        if (D[p] <= t) continue;
        const cc = px[(((r + 0.5 - y0) * im) | 0) * sw + su];
        if ((cc >>> 24) < 128) continue;
        U[p] = 0xff000000 | (((cc >> 16 & 255) * kb + fb) << 16) | (((cc >> 8 & 255) * kg + fg) << 8) | ((cc & 255) * kr + fr);
        D[p] = t;
      }
    }
  }
}

// ---------------- Phép chiếu cho lớp vẽ phía trên (đơn vị điểm ảnh ảo, như P()) ----------------
function povP(x, y, z) {
  const vx = x - PV.ex, vy = y - PV.ey, t = vx * PV.fx + vy * PV.fy;
  if (t < 0.12) return [-9999, -9999];
  const k = PV.sc / t, s = vx * PV.rx + vy * PV.ry;
  return [(PV.bw / 2 + s * k) * PV.vq, (PV.hor + (PV.eyeH - z * PV.PLV) * k) * PV.vq];
}
function povScreenToWorld(sx, sy) { // điểm ảnh CSS -> điểm trên mặt đất / vật dưới con trỏ (dùng bộ đệm chiều sâu)
  if (!PV.D) return [me.x, me.y];
  const q = PV.q, c = Math.max(0, Math.min(PV.bw - 1, (sx / q) | 0)), r = Math.max(0, Math.min(PV.bh - 1, (sy / q) | 0));
  let t = PV.D[r * PV.bw + c];
  if (!(t < 1e8)) { const dv = (r + 0.5 - PV.hor) / PV.sc; t = dv > 0.02 ? Math.min(PV.far * 0.6, (PV.eyeH - camera.z * PV.PLV) / dv) : 12; }
  const u = (c + 0.5 - PV.bw / 2) / PV.sc;
  return [PV.ex + (PV.fx + PV.rx * u) * t, PV.ey + (PV.fy + PV.ry * u) * t];
}
function povHit(vx, vy) { // nhân vật dưới con trỏ (điểm ảnh ảo), gần nhất trước
  let best = null;
  for (const h of PV.hits) if (vx >= h[1] && vx <= h[3] && vy >= h[2] && vy <= h[4] && (!best || h[5] < best[5])) best = h;
  return best && best[0];
}

// ---------------- Bầu trời: chuyển màu ngày/đêm, mặt trời, mây, sao ----------------
const SKY_STARS = Array.from({ length: 80 }, (_, i) => [hash(i, 7) * TAU, 0.05 + hash(i, 11) * 0.85, 0.5 + hash(i, 13)]);
function povDir(az, el) { // hướng (phương vị, góc ngẩng) -> điểm trên khung đệm, null nếu sau lưng
  const ce = Math.cos(el), dx = Math.cos(az) * ce, dy = Math.sin(az) * ce, F = dx * PV.fx + dy * PV.fy;
  if (F < 0.06) return null;
  return [PV.bw / 2 + (dx * PV.rx + dy * PV.ry) / F * PV.sc, PV.hor - Math.sin(el) / F * PV.sc, F];
}
function povSky(time, n) {
  const vq = PV.vq, hy = PV.hor * vq, dusk = Math.sin(Math.min(1, n) * Math.PI);
  let zen = mixRgb([95, 180, 240], [27, 22, 70], n), hz = mixRgb([214, 239, 255], [59, 50, 114], n);
  zen = mixRgb(zen, [150, 120, 200], dusk * 0.35); hz = mixRgb(hz, [255, 179, 138], dusk * 0.55);
  PV.fogC = pc('#' + hz.map(v => v.toString(16).padStart(2, '0')).join('')); PV.fogCss = css(hz);
  ctx.fillStyle = PV.fogCss; ctx.fillRect(0, 0, VW, VH);
  if (hy <= 0) return;
  const g = ctx.createLinearGradient(0, Math.min(0, hy - VH), 0, hy);
  g.addColorStop(0, css(zen)); g.addColorStop(0.75, css(mixRgb(zen, hz, 0.55))); g.addColorStop(1, css(hz));
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, hy + 1);
  if (n > 0.3) { // sao
    ctx.fillStyle = '#fff';
    for (const [az, el, s] of SKY_STARS) { const p = povDir(az, el); if (!p) continue; ctx.globalAlpha = (n - 0.3) / 0.7 * (0.5 + 0.5 * Math.sin(time * 2 + az * 9)); ctx.fillRect(p[0] * vq, p[1] * vq, s * 1.4, s * 1.4); }
    ctx.globalAlpha = 1;
  }
  const a = (dayPhase() - 0.25) * TAU; // 0 = bình minh (Đông), π/2 = trưa (Nam), π = hoàng hôn (Tây)
  for (const [ang, moon] of [[a, false], [a + Math.PI, true]]) {
    const el = Math.sin(ang) * 1.05;
    if (el < -0.08) continue;
    const p = povDir(ang, el); // phương vị: Đông (0) -> Nam (π/2) -> Tây (π)
    if (!p) continue;
    const x = p[0] * vq, y = p[1] * vq, r = moon ? 16 : 22;
    const gl = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 4);
    gl.addColorStop(0, moon ? 'rgba(220,220,255,0.45)' : 'rgba(255,240,190,0.7)'); gl.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = gl; ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
    ctx.fillStyle = moon ? '#f4f1ff' : '#fff6d0'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    if (moon) { ctx.fillStyle = 'rgba(180,170,220,0.5)'; ctx.beginPath(); ctx.arc(x - 5, y - 3, 3.5, 0, TAU); ctx.arc(x + 6, y + 5, 2.5, 0, TAU); ctx.fill(); }
  }
  for (let i = 0; i < 9; i++) { // mây trôi chậm
    const az = i * 0.71 + hash(i, 3) * 0.5 + time * 0.004, el = 0.05 + hash(i, 5) * 0.16, p = povDir(az, el);
    if (!p) continue;
    const x = p[0] * vq, y = p[1] * vq, w = (0.1 + hash(i, 9) * 0.1) * PV.sc / p[2] * vq;
    ctx.fillStyle = n > 0.5 ? 'rgba(150,140,210,0.35)' : `rgba(255,255,255,${0.85 - dusk * 0.2})`;
    ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.32, 0, 0, TAU); ctx.ellipse(x - w * 0.45, y + w * 0.06, w * 0.5, w * 0.26, 0, 0, TAU); ctx.ellipse(x + w * 0.2, y - w * 0.16, w * 0.42, w * 0.3, 0, 0, TAU); ctx.fill();
  }
}

// ---------------- Nhân vật: vẽ bằng drawChar, cắt theo bộ đệm chiều sâu ----------------
function povChars(time, n) {
  const bw = PV.bw, bh = PV.bh, D = PV.D, sc = PV.sc, vq = PV.vq, list = [];
  PV.hits.length = 0;
  for (const id in ents) {
    const en = ents[id], vx = en.x - PV.ex, vy = en.y - PV.ey, t = vx * PV.fx + vy * PV.fy;
    if (t < 0.8 || t > PV.far * 0.75 || !info[id]) continue;
    list.push([t, id, en, vx * PV.rx + vy * PV.ry]);
  }
  for (const id in pets) { // thú cưng: đi cùng danh sách để che khuất đúng thứ tự
    const pe = pets[id], vx = pe.x - PV.ex, vy = pe.y - PV.ey, t = vx * PV.fx + vy * PV.fy;
    if (t < 0.8 || t > PV.far * 0.5 || !info[id] || !info[id].pet) continue;
    list.push([t, id, pe, vx * PV.rx + vy * PV.ry, true]);
  }
  list.sort((a, b) => b[0] - a[0]); // xa trước, gần sau
  for (const [t, id, en, s, isPet] of list) {
    const k = sc / t, cx = bw / 2 + s * k, [hop] = isPet ? [0] : hopFly(en), base = zAt(en.x, en.y) * PV.PLV + hop / TS, foot = PV.hor + (PV.eyeH - base) * k;
    const c0 = Math.max(0, Math.floor(cx - 0.5 * k)), c1 = Math.min(bw - 1, Math.ceil(cx + 0.5 * k)), r0 = Math.max(0, Math.floor(foot - 2.3 * k)), r1 = Math.min(bh - 1, Math.ceil(foot + 0.15 * k));
    if (c0 > c1 || r0 > r1) continue;
    // các đoạn nhìn thấy trên từng cột (không bị đồi, cây, nhà ở gần hơn che)
    const runs = [], lim = t - 0.25 - t * 0.02; let hid = 0, tot = 0;
    for (let c = c0; c <= c1; c++) {
      let st = -1;
      for (let r = r0; r <= r1; r++) {
        const vis = D[r * bw + c] > lim; tot++;
        if (!vis) { hid++; if (st >= 0) { runs.push(c, st, r - st); st = -1; } } else if (st < 0) st = r;
      }
      if (st >= 0) runs.push(c, st, r1 + 1 - st);
    }
    if (hid === tot) continue;
    const p = info[id], sx = cx * vq, sy = foot * vq, cs = k * vq / TS;
    ctx.save();
    if (hid) { ctx.beginPath(); for (let j = 0; j < runs.length; j += 3) ctx.rect(runs[j] * vq, runs[j + 1] * vq, vq + 0.5, runs[j + 2] * vq); ctx.clip(); }
    if (n > 0.05) ctx.filter = `brightness(${(1 - 0.42 * n).toFixed(2)}) saturate(${(1 - 0.2 * n).toFixed(2)})`;
    if (t < 1.6) ctx.globalAlpha = (t - 0.8) / 0.8; // lại gần thì mờ dần thay vì phóng to che kín màn hình
    ctx.translate(sx, sy); ctx.scale(cs, cs);
    if (isPet) { drawPetArt(ctx, p.pet.kind, sdirV(...(DIRV[en.dir] || DIRV.down)), en.anim || 0, en.moving); ctx.restore(); continue; }
    CHAR_SHADOW = hop < 1; drawChar(ctx, 0, 0, p.look, sdirV(...(DIRV[en.dir] || DIRV.down)), en.anim, en.moving); CHAR_SHADOW = true;
    ctx.restore();
    const top = (p.look.hat === 'wizard' ? 70 : p.look.hat === 'bunny' ? 62 : 55) * cs;
    if (t < 18 && t > 1.2) { ctx.globalAlpha = Math.min(1, (18 - t) / 4); pill(ctx, sx, sy - top - 4, p.name, p.npc ? 'rgba(225,245,255,0.95)' : 'rgba(255,255,255,0.93)', p.npc ? '#2b6f9c' : '#8a3b66', p.npc ? '#7ac4ee' : '#ffb3c9'); ctx.globalAlpha = 1; }
    PV.hits.push([id, sx - 0.5 * k * vq, sy - top, sx + 0.5 * k * vq, sy + 4, t]);
  }
  return list;
}

// ---------------- Khung hình POV ----------------
function renderPov(time) {
  const t0 = performance.now(), dpr = Math.min(window.devicePixelRatio || 1, 2);
  VW = innerWidth / Z; VH = innerHeight / Z;
  const cw = Math.round(innerWidth * dpr), ch = Math.round(innerHeight * dpr);
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  ctx.setTransform(Z * dpr, 0, 0, Z * dpr, 0, 0);
  if (!map || !ZM) return;
  if (!PV.tex || PV.map !== map || PV.zm !== ZM) povBuild();
  const room = roomAt(me.x), mz = zAt(me.x, me.y), n = room ? 0 : nightAmount();
  // độ phân giải khung đệm: tự điều chỉnh, giữ 240–760 cột
  if (!PV.q) PV.q = matchMedia('(pointer: coarse)').matches ? 2 : 2;
  PV.q = Math.max(innerWidth / 760, Math.min(innerWidth / 240, PV.q));
  const bw = Math.ceil(innerWidth / PV.q), bh = Math.ceil(innerHeight / PV.q);
  if (PV.bw !== bw || PV.bh !== bh || !PV.buf) {
    PV.bw = bw; PV.bh = bh; PV.buf = PV.buf || document.createElement('canvas'); PV.buf.width = bw; PV.buf.height = bh;
    PV.bctx = PV.buf.getContext('2d'); PV.img = PV.bctx.createImageData(bw, bh); PV.U = new Uint32Array(PV.img.data.buffer); PV.D = new Float32Array(bw * bh);
  }
  // camera: mắt nhân vật, nhìn theo hướng "phía trên màn hình" của chế độ thường
  PV.kick *= 0.9; if (me.dash) PV.kick = Math.max(PV.kick, 1 - me.dash.t / me.dash.dur);
  const fov = (92 - (camera.zoom - ZMIN) / (ZMAX - ZMIN) * 40 + 16 * PV.kick - 6 * chargePower()) * Math.PI / 180;
  PV.sc = bw / 2 / Math.tan(fov / 2);
  PV.fx = -YS; PV.fy = -YC; PV.rx = YC; PV.ry = -YS;
  PV.ex = me.x; PV.ey = me.y - 0.16;
  const [hop] = hopFly(me), bob = me.moving && !me.dash && !me.jump ? Math.abs(Math.sin(me.anim * 12)) * 0.035 : 0;
  PV.eyeH = camera.z * PV.PLV + PV.EYE + hop / TS + bob;
  PV.pitchS += (pov.pitch - PV.pitchS) * 0.3;
  PV.hor = bh * (0.5 - PV.pitchS); PV.vq = PV.q / Z;
  PV.far = room ? 34 : camera.high ? 84 : 70; PV.stepK = 0.006 + 0.003 * PV.q;
  // trời / trần nhà
  if (room) {
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#2c2030'); g.addColorStop(0.5, '#4a3644'); g.addColorStop(1, '#5b4452');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    const lg = ctx.createRadialGradient(VW / 2, 0, 10, VW / 2, 0, VW * 0.5); lg.addColorStop(0, 'rgba(255,214,150,0.45)'); lg.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = lg; ctx.fillRect(0, 0, VW, VH * 0.6);
    povTerrainRoom(povRoomData(room));
  } else {
    povSky(time, n);
    povTerrain(time, n);
    povBillboards(n);
  }
  PV.bctx.putImageData(PV.img, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
  ctx.drawImage(PV.buf, 0, 0, bw * PV.vq, bh * PV.vq);
  // quầng sáng đèn đường ban đêm
  if (!room && n > 0.15) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const l of lamps) {
      const vx = l.x - PV.ex, vy = l.y - PV.ey, t = vx * PV.fx + vy * PV.fy;
      if (t < 0.4 || t > 40) continue;
      const [x, y] = povP(l.x, l.y + 0.3, zAt(l.x, l.y) + 1.72 / PV.PLV), r = 1.3 * PV.sc / t * PV.vq;
      if (x < -r || x > VW + r) continue;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,214,130,${0.55 * n})`); g.addColorStop(1, 'rgba(255,214,130,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
  }
  const seen = povChars(time, n);
  if (me.dest) { const [x, y] = povP(me.dest.x, me.dest.y, tz(Math.floor(me.dest.x), Math.floor(me.dest.y))); if (x > -50) heart(ctx, x, y - 8 - Math.abs(Math.sin(time * 5)) * 4, 9, '#ff5c8a'); }
  drawFxAll(time);
  if (room) { // ánh đèn ấm trong nhà
    const g = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.25, VW / 2, VH / 2, Math.max(VW, VH) * 0.75);
    g.addColorStop(0, 'rgba(255,214,170,0)'); g.addColorStop(1, 'rgba(70,35,60,0.4)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  } else drawPetals(time, VW, VH);
  // bong bóng chat: người khác trên đầu, của mình ở cuối màn hình
  for (const [t, id, en, , isPet] of seen) if (t < 26 && !isPet) up(en.x, en.y, zAt(en.x, en.y) + (1.55 + hopFly(en)[0] / TS) / PV.PLV, () => drawBubble(id, en.x, en.y), en.x, en.y - 62 / TS)();
  if (bubbles[myId]) { ctx.save(); ctx.translate(VW / 2 - (me.x * TS - cam.x), VH - 96 - (me.y * TS - cam.y) + 69); drawBubble(myId, me.x, me.y); ctx.restore(); }
  // tâm ngắm nhỏ + vòng tích lực
  ctx.globalAlpha = 0.55; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(VW / 2, VH / 2, 5, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
  const cp = chargePower();
  if (charge && cp > 0.05) {
    const col = cp >= 1 ? '#ffd65a' : cp > 0.5 ? '#6ed7ff' : '#ff8cb4';
    ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(VW / 2, VH / 2, 22, 0, TAU); ctx.stroke();
    ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(VW / 2, VH / 2, 22, -Math.PI / 2, -Math.PI / 2 + TAU * cp); ctx.stroke();
  }
  if (doorH && doorA > 0) drawDoorPrompt(doorH, time, doorA);
  drawTalkHint();
  hudTail(room, mz);
  // tự chỉnh độ phân giải: chậm thì hạ, nhanh thì nâng (đổi tối đa 1 lần / 0,8 giây)
  const ms = performance.now() - t0;
  PV.ema += (ms - PV.ema) * 0.1;
  if (time - PV.qT > 0.8) {
    if (PV.ema > 11 && PV.q < 3) { PV.q = Math.min(3, PV.q + 0.25); PV.qT = time; }
    else if (PV.ema < 5 && PV.q > 1.5) { PV.q = Math.max(1.5, PV.q - 0.25); PV.qT = time; }
  }
}
// hiệu ứng flash của chính mình trong POV: viền sáng loé quanh màn hình
function drawPovFlash(f) {
  const k = f.t / fxDur(f), p = f.p || 0, col = p > 0.95 ? '255,214,90' : p > 0.5 ? '110,215,255' : '255,140,180';
  const g = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * (0.25 + 0.2 * k), VW / 2, VH / 2, Math.max(VW, VH) * 0.7);
  g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(1, `rgba(${col},${(1 - k) * (0.55 + 0.35 * p)})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  if (k < 0.25) { ctx.fillStyle = `rgba(255,255,255,${(0.25 - k) * 1.6})`; ctx.fillRect(0, 0, VW, VH); }
}
