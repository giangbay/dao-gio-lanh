'use strict';
// =============================================================
//  Bộ vẽ 3D thật (three.js) cho Đảo Gió Lành.
//  - Đọc trạng thái từ game.js (map, ZM, houses, rooms, ents, info, me, camera) — game.js vẫn lo logic, mạng, đầu vào.
//  - Canvas 2D (#game) trở thành lớp phủ trong suốt: tên, bong bóng chat, hiệu ứng, HUD.
//  - Không có WebGL (hoặc bấm nút 2D) => game dùng bộ vẽ 2D cũ như trước.
// =============================================================
const R3D = typeof THREE === 'undefined' ? { on: false, ok: false, init() { return false; }, setOn() {}, tileChanged() {}, toggleBuild() {}, frame() {}, HS: 0.5 } : (() => {
  const HS = 0.5;                 // chiều cao thế giới của mỗi "bậc" độ cao (ZM)
  const R = { on: false, ok: false, build: null };
  let renderer, scene, cam3, gl, hemi, sun, glCanvas;
  let terrain, tPos, tCol, water, outdoor, instRoot, houseRoot, lampMeshes = [], lampLights = [];
  let curRoom = null, roomGroups = new Map(), roomLight;
  const chars = new Map();        // id -> { g, parts, ... }
  let clouds = [], puffs = [], puffT = 0, ground = null, hoverBox = null, pr = 1, ema = 8, lastQ = 0;
  const v3 = () => new THREE.Vector3();
  const tmpV = v3(), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = v3(), tmpC = new THREE.Color();
  const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const rnd = (x, y, s = 0) => hash(x * 7 + s, y * 13 + s * 3);

  // ---------- màu ô ----------
  const GRASS = [0x4fd45e, 0x44cc6c, 0x62dc58, 0x38c47c];
  function tileColor(t, x, y) {
    const n = rnd(x, y, 5);
    switch (t) {
      case T.WATER: return 0x1fa0e8;
      case T.SAND: return n < 0.5 ? 0xffe2b0 : 0xffd9a0;
      case T.SHELL: return 0xf8e6a8;
      case T.ROAD: return n < 0.5 ? 0x5a5278 : 0x504870;
      case T.PLAZA: return 0x3a2f55;
      case T.BRIDGE: return n < 0.5 ? 0xc98f56 : 0xb97f48;
      case T.FLOOR: return n < 0.5 ? 0xe0ac6e : 0xd6a262;
      case T.WALL: case T.DOOR: return 0xcfc4b6;
      default: return GRASS[Math.floor(n * 4)];
    }
  }
  const isWaterT = t => t === T.WATER;
  function cornerH(cx, cy) { // độ cao đỉnh lưới: trung bình các ô quanh đỉnh (nước thì chìm xuống)
    let s = 0, n = 0;
    for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) {
      const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= W || y >= H) { s -= 0.4; n++; continue; }
      const i = y * W + x, t = map[i];
      s += isWaterT(t) ? -0.42 : t === T.BRIDGE ? 0.05 : ZM[i] * HS; n++;
    }
    return s / n;
  }
  function writeTile(x, y) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = y * W + x, t = map[i], c = tileColor(t, x, y), k = (i * 4) * 3;
    const hs = [cornerH(x, y), cornerH(x + 1, y), cornerH(x, y + 1), cornerH(x + 1, y + 1)], xs = [x, x + 1, x, x + 1], ys = [y, y, y + 1, y + 1];
    tmpC.setHex(c);
    const sh = 1 + Math.max(0, ZM[i] - 2) * 0.025; // càng cao càng sáng
    for (let j = 0; j < 4; j++) {
      tPos[k + j * 3] = xs[j]; tPos[k + j * 3 + 1] = hs[j]; tPos[k + j * 3 + 2] = ys[j];
      tCol[k + j * 3] = Math.min(1, tmpC.r * sh); tCol[k + j * 3 + 1] = Math.min(1, tmpC.g * sh); tCol[k + j * 3 + 2] = Math.min(1, tmpC.b * sh);
    }
  }
  function buildTerrain() {
    const N = W * H;
    tPos = new Float32Array(N * 12); tCol = new Float32Array(N * 12);
    const idx = new Uint32Array(N * 6);
    for (let i = 0; i < N; i++) { const v = i * 4; idx.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], i * 6); }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) writeTile(x, y);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(tPos, 3)); g.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    terrain = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    terrain.frustumCulled = false; terrain.receiveShadow = true; outdoor.add(terrain);
    // biển: một mặt phẳng trong, sóng nhẹ bằng cách dập dềnh theo thời gian
    water = new THREE.Mesh(new THREE.PlaneGeometry(W * 3, H * 3), new THREE.MeshPhongMaterial({ color: 0x19b7f0, emissive: 0x04305c, specular: 0xbfe9ff, shininess: 90, transparent: true, opacity: 0.8 }));
    water.rotation.x = -Math.PI / 2; water.position.set(W / 2, -0.12, H / 2); outdoor.add(water);
    const deep = new THREE.Mesh(new THREE.PlaneGeometry(W * 3, H * 3), mat(0x2279c4)); deep.rotation.x = -Math.PI / 2; deep.position.set(W / 2, -0.6, H / 2); outdoor.add(deep);
  }
  function refreshTerrainGeom() {
    const a = terrain.geometry.attributes; a.position.needsUpdate = true; a.color.needsUpdate = true;
    terrain.geometry.computeVertexNormals();
  }

  // ---------- vật thể rải trên đảo (instancing) ----------
  const inHouse = (x, y) => houses.some(h => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h);
  const INST = {};
  function mk(name, geo, color, cap) {
    const m = new THREE.InstancedMesh(geo, mat(color), cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); m.count = 0; m.frustumCulled = false; m.userData.cap = cap; INST[name] = m; instRoot.add(m); return m;
  }
  function buildInstances() {
    instRoot = new THREE.Group(); outdoor.add(instRoot);
    mk('trunk', new THREE.CylinderGeometry(0.12, 0.17, 0.9, 6).translate(0, 0.45, 0), 0x8b5a2b, 6000);
    mk('leaf1', new THREE.ConeGeometry(0.62, 1.0, 7).translate(0, 1.25, 0), 0xffffff, 6000);
    mk('leaf2', new THREE.ConeGeometry(0.46, 0.85, 7).translate(0, 1.85, 0), 0xffffff, 6000);
    mk('rock', new THREE.IcosahedronGeometry(0.5, 0).translate(0, 0.25, 0), 0xa9a2b3, 4000);
    mk('bush', new THREE.IcosahedronGeometry(0.42, 1).translate(0, 0.28, 0), 0x3fae5c, 3000);
    mk('berry', new THREE.SphereGeometry(0.07, 6, 5), 0xff4d6d, 9000);
    mk('flower', new THREE.SphereGeometry(0.09, 6, 5).translate(0, 0.14, 0), 0xffffff, 12000);
    mk('mcap', new THREE.SphereGeometry(0.2, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.2, 0), 0xff5a5a, 2000);
    mk('mstem', new THREE.CylinderGeometry(0.06, 0.07, 0.2, 6).translate(0, 0.1, 0), 0xfff3e0, 2000);
    mk('stump', new THREE.CylinderGeometry(0.2, 0.24, 0.3, 7).translate(0, 0.15, 0), 0xa0703a, 3000);
    mk('shell', new THREE.SphereGeometry(0.1, 6, 5).translate(0, 0.05, 0), 0xffc9dc, 2000);
    mk('block', new THREE.BoxGeometry(1, 2.4, 1).translate(0, 1.2, 0), 0xd8c7b2, 6000);
    mk('shadow', new THREE.CircleGeometry(0.55, 10).rotateX(-Math.PI / 2).translate(0, 0.03, 0), 0x000000, 6000);
    for (const k of ['trunk', 'leaf1', 'leaf2', 'rock', 'bush', 'block', 'stump']) INST[k].castShadow = true;
    INST.shadow.material = new THREE.MeshBasicMaterial({ color: 0x20402a, transparent: true, opacity: 0.22, depthWrite: false });
  }
  function rebuildInstances() {
    for (const k in INST) INST[k].count = 0;
    const put = (name, x, y, z, sx = 1, sy = 1, sz = 1, rot = 0, color = null) => {
      const m = INST[name]; if (m.count >= m.userData.cap) return;
      tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot); tmpS.set(sx, sy, sz); tmpM.compose(new THREE.Vector3(x, y, z), tmpQ, tmpS);
      m.setMatrixAt(m.count, tmpM); if (color !== null) { tmpC.setHex(color); m.setColorAt(m.count, tmpC); } m.count++;
    };
    const FOLIAGE = [0x2fd36b, 0x23c46a, 0x4ddc55, 0x19c6a0, 0xff5fa8, 0xb06bff, 0x2fd36b, 0x7be04a], BERRY = [0xff4d6d, 0xff8fb1, 0xffd84d, 0xffffff, 0xb28cff];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, t = map[i];
      if (t < 3 || t === T.ROAD || t === T.PLAZA || t === T.BRIDGE || t === T.FLOOR || t === T.SAND || t === T.DOOR) continue;
      const hgt = cornerH(x, y) * 0.25 + cornerH(x + 1, y) * 0.25 + cornerH(x, y + 1) * 0.25 + cornerH(x + 1, y + 1) * 0.25;
      const a = rnd(x, y, 1), b = rnd(x, y, 2), cx = x + 0.5 + (a - 0.5) * 0.3, cz = y + 0.5 + (b - 0.5) * 0.3;
      switch (t) {
        case T.TREE: { const s = 0.85 + a * 0.5, f = FOLIAGE[Math.floor(b * 8)]; put('trunk', cx, hgt, cz, s, s, s); put('leaf1', cx, hgt, cz, s, s, s, a * 6, f); put('leaf2', cx, hgt, cz, s, s, s, a * 6, f); break; }
        case T.ROCK: put('rock', cx, hgt, cz, 0.9 + a * 0.7, 0.8 + b * 0.8, 0.9 + a * 0.6, a * 6, [0x8c82b8, 0x7aa0d8, 0xa090c8][Math.floor(b * 3)]); put('shadow', cx, hgt, cz, 1.3, 1, 1.3); break;
        case T.BUSH: put('bush', cx, hgt, cz, 1 + a * 0.3, 0.9 + b * 0.3, 1 + a * 0.3, a * 6, FOLIAGE[Math.floor(a * 4)] - 0x101010); for (let k = 0; k < 4; k++) put('berry', cx + (rnd(x, y, 10 + k) - 0.5) * 0.6, hgt + 0.3 + rnd(x, y, 20 + k) * 0.25, cz + (rnd(x, y, 30 + k) - 0.5) * 0.6, 1, 1, 1, 0, 0xff4d6d); put('shadow', cx, hgt, cz, 1.1, 1, 1.1); break;
        case T.FLOWER: for (let k = 0; k < 3; k++) put('flower', x + 0.2 + rnd(x, y, 40 + k) * 0.6, hgt, y + 0.2 + rnd(x, y, 50 + k) * 0.6, 1, 1, 1, 0, BERRY[Math.floor(rnd(x, y, 60 + k) * 5)]); break;
        case T.MUSHROOM: put('mcap', cx, hgt + 0.2, cz, 1, 1, 1, 0); put('mstem', cx, hgt, cz); break;
        case T.STUMP: put('stump', cx, hgt, cz, 1, 1, 1, a * 6); break;
        case T.SHELL: put('shell', cx, hgt, cz, 1, 1, 1, a * 6); break;
        case T.WALL: if (!inHouse(x, y)) put('block', x + 0.5, hgt, y + 0.5, 1, 1, 1, 0, 0xd8c7b2 - (((x + y) % 2) * 0x0c0c0c)); break;
      }
    }
    for (const k in INST) { const m = INST[k]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  let rebuildT = 0;

  // ---------- nhà ----------
  const PALS = [0xffd6e0, 0xffe4b8, 0xd5f0d0, 0xdcd3ff, 0xffd0b0, 0xbfe3ff, 0xfff0a8, 0xf5c6e4];
  function canvasTex(w, h, fn, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t;
  }
  function signTex(text, bg, fg) {
    return canvasTex(512, 128, (g, w, h) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = fg; g.font = '800 64px "Nunito", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4);
    });
  }
  // ======== THÀNH PHỐ HIPHOP: graffiti, neon, bầu trời, đạo cụ ========
  const CX = 80, CY = 80; // tâm quảng trường (trùng server)
  const NEON = [0xff2d95, 0x19e3ff, 0xffe14d, 0x8b5cff, 0x9bff4d, 0xff7a1a];
  const css = n => '#' + n.toString(16).padStart(6, '0');
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const WORDS = ['HIPHOP', 'FLOW', 'BEAT', 'GIO LANH', 'ART', '448', 'CYPHER', 'FRESH', 'VIBE', 'STREET', 'DJ', 'MC', 'RAP', 'CREW'];
  function glowTex() {
    return canvasTex(128, 128, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  }
  let GLOW = null;
  const glows = [];       // quầng sáng neon, chỉ hiện về đêm
  const neonMats = [];    // vật liệu neon (đổi độ sáng theo giờ)
  function addGlow(parent, x, y, z, color, size, k = 1) {
    if (!GLOW) GLOW = glowTex();
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    s.position.set(x, y, z); s.scale.set(size, size, 1); s.userData.k = k; parent.add(s); glows.push(s); return s;
  }
  function neonBox(parent, w, h, d, color, x, y, z) {
    const m = new THREE.MeshBasicMaterial({ color }); neonMats.push({ m, c: color });
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); parent.add(o); return o;
  }
  // Tranh graffiti vẽ bằng canvas: nền loang màu, hình khối, chữ bong bóng viền dày, chảy sơn, sao, chấm xịt
  function graffitiTex(seed, w, h, word, dark) {
    return canvasTex(w, h, (g) => {
      const r = rng(seed), pick = () => NEON[Math.floor(r() * 6)];
      const c1 = pick(), c2 = pick(), bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, dark ? '#1a0f33' : css(c1)); bg.addColorStop(1, dark ? '#33195e' : css(c2)); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 16; i++) { // khối màu chồng lớp
        g.globalAlpha = 0.35 + r() * 0.3; g.fillStyle = css(pick()); const x = r() * w, y = r() * h, s = 30 + r() * h * 0.5;
        g.beginPath(); const k = Math.floor(r() * 3);
        if (k === 0) g.arc(x, y, s * 0.6, 0, 7); else if (k === 1) { g.moveTo(x, y - s); g.lineTo(x + s, y + s); g.lineTo(x - s, y + s); g.closePath(); } else g.rect(x - s, y - s * 0.3, s * 2, s * 0.6);
        g.fill();
      }
      g.globalAlpha = 0.18; g.fillStyle = '#fff'; for (let y = 0; y < h; y += 14) for (let x = (y / 14 % 2) * 7; x < w; x += 14) { g.beginPath(); g.arc(x, y, 2.2 * (1 - y / h), 0, 7); g.fill(); } // chấm bán sắc
      g.globalAlpha = 1;
      let fs = h * 0.5; g.font = `900 ${fs}px "Arial Black", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      while (g.measureText(word).width > w * 0.84 && fs > 20) { fs *= 0.92; g.font = `900 ${fs}px "Arial Black", Impact, sans-serif`; }
      g.save(); g.translate(w / 2, h * 0.5); g.rotate((r() - 0.5) * 0.12);
      g.lineWidth = fs * 0.24; g.strokeStyle = '#10061c'; g.strokeText(word, 0, 0);
      g.lineWidth = fs * 0.13; g.strokeStyle = css(pick()); g.strokeText(word, 4, 5);
      const fg = g.createLinearGradient(0, -fs / 2, 0, fs / 2); fg.addColorStop(0, '#ffffff'); fg.addColorStop(0.35, css(pick())); fg.addColorStop(1, css(pick())); g.fillStyle = fg; g.fillText(word, 0, 0);
      g.lineWidth = fs * 0.035; g.strokeStyle = 'rgba(255,255,255,.85)'; g.strokeText(word, -fs * 0.02, -fs * 0.03);
      g.restore();
      for (let i = 0; i < 7; i++) { const x = w * (0.12 + 0.76 * r()), y0 = h * 0.66; g.fillStyle = css(pick()); g.fillRect(x, y0, 6, 20 + r() * h * 0.22); g.beginPath(); g.arc(x + 3, y0 + 20 + r() * h * 0.22, 6, 0, 7); g.fill(); } // sơn chảy
      for (let i = 0; i < 40; i++) { g.fillStyle = css(pick()); g.globalAlpha = 0.7; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 3.5, 0, 7); g.fill(); } g.globalAlpha = 1; // chấm xịt
      for (let i = 0; i < 5; i++) { const x = r() * w, y = r() * h * 0.3 + 10, s = 8 + r() * 14; g.fillStyle = '#fff'; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, rr = k % 2 ? s * 0.35 : s; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); } // sao lấp lánh
    });
  }
  function plazaMural() { // quảng trường: tranh sơn lớn dạng đĩa nhạc + tia sáng
    return canvasTex(1024, 1024, (g, w, h) => {
      const cx = w / 2, cy = h / 2, bg = g.createRadialGradient(cx, cy, 20, cx, cy, w * 0.72); bg.addColorStop(0, '#2a0f55'); bg.addColorStop(1, '#0f0828'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 24; i++) { g.fillStyle = css(NEON[i % 6]); g.globalAlpha = 0.5; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, w, i * Math.PI / 12, (i + 0.5) * Math.PI / 12); g.closePath(); g.fill(); }
      g.globalAlpha = 1;
      for (let i = 0; i < 6; i++) { g.strokeStyle = css(NEON[i]); g.lineWidth = 10; g.beginPath(); g.arc(cx, cy, 440 - i * 62, 0, 7); g.stroke(); }
      g.fillStyle = '#0a0414'; g.beginPath(); g.arc(cx, cy, 250, 0, 7); g.fill(); for (let i = 1; i < 7; i++) { g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 250 - i * 30, 0, 7); g.stroke(); }
      g.fillStyle = '#ff2d95'; g.beginPath(); g.arc(cx, cy, 70, 0, 7); g.fill(); g.fillStyle = '#ffe14d'; g.beginPath(); g.arc(cx, cy, 14, 0, 7); g.fill();
      g.font = '900 120px "Arial Black", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = '#10061c';
      g.strokeText('HIP HOP', cx, cy - 330); g.fillStyle = '#ffe14d'; g.fillText('HIP HOP', cx, cy - 330); g.strokeText('GIO LANH', cx, cy + 340); g.fillStyle = '#19e3ff'; g.fillText('GIO LANH', cx, cy + 340);
      g.font = '900 56px "Arial Black", Impact, sans-serif'; g.lineWidth = 12; g.strokeText('ART  *  FLOW  *  BEAT', cx, cy + 450); g.fillStyle = '#fff'; g.fillText('ART  *  FLOW  *  BEAT', cx, cy + 450);
      const r = rng(7); for (let i = 0; i < 90; i++) { g.fillStyle = css(NEON[Math.floor(r() * 6)]); g.globalAlpha = 0.8; g.beginPath(); g.arc(r() * w, r() * h, 2 + r() * 6, 0, 7); g.fill(); } g.globalAlpha = 1;
    });
  }
  let sky, skyMat, stars, sunS, moonS, fire, fireCol, strings, boomboxes = [];
  const SKYPAL = { // top, mid, bottom của bầu trời: nửa đêm, bình minh, trưa, hoàng hôn
    k: [[0x0b0630, 0x2a1170, 0x9a1f8c], [0x4a3ab8, 0xff6aa8, 0xffb36b], [0x2b8cff, 0x78d0ff, 0xd6f4ff], [0x4a2a9e, 0xff4d8a, 0xffa14a]],
  };
  function skyColors(p, out) {
    const f = p * 4, i = Math.floor(f) % 4, j = (i + 1) % 4, t = f - Math.floor(f), s = t * t * (3 - 2 * t);
    for (let k = 0; k < 3; k++) out[k] = new THREE.Color(SKYPAL.k[i][k]).lerp(new THREE.Color(SKYPAL.k[j][k]), s);
    return out;
  }
  function buildSky() {
    skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() } },
      vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying float h; void main(){ vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.55)) : mix(mid, bot, min(1.0, -h * 4.0)); gl_FragColor = vec4(c, 1.0); }' });
    sky = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 14), skyMat); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
    const sp = new Float32Array(500 * 3), r = rng(11);
    for (let i = 0; i < 500; i++) { const a = r() * 6.283, e = 0.12 + r() * 1.3, d = 190; sp[i * 3] = Math.cos(a) * Math.cos(e) * d; sp[i * 3 + 1] = Math.sin(e) * d; sp[i * 3 + 2] = Math.sin(a) * Math.cos(e) * d; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); stars.frustumCulled = false; scene.add(stars);
    if (!GLOW) GLOW = glowTex();
    sunS = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xfff0b0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sunS.scale.set(60, 60, 1); scene.add(sunS);
    moonS = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xbfd8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); moonS.scale.set(34, 34, 1); scene.add(moonS);
  }
  function buildCity() {
    // quảng trường: mảng tranh đĩa nhạc phủ lên đường lát
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshLambertMaterial({ map: plazaMural(), emissive: 0xffffff, emissiveIntensity: 0.12 }));
    pm.material.emissiveMap = pm.material.map; pm.rotation.x = -Math.PI / 2; pm.position.set(CX + 1, 0.03 + zAt(CX, CY) * HS, CY + 1); pm.receiveShadow = true; outdoor.add(pm);
    // 4 cổng vòm neon ở 4 lối vào thị trấn
    const arch = (x, z, rot, text, col) => {
      const g = new THREE.Group(), y0 = zAt(x, z) * HS, dark = mat(0x1b1230);
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.2, 0.45), dark); p.position.set(s * 2.6, 2.1, 0); p.castShadow = true; g.add(p); neonBox(g, 0.08, 4.0, 0.08, col, s * 2.6, 2.1, 0.26); }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.9, 0.5), dark); beam.position.y = 4.1; beam.castShadow = true; g.add(beam);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(5.3, 0.72), new THREE.MeshBasicMaterial({ map: signTex(text, '#120a22', css(col)) })); sg.position.set(0, 4.1, 0.27); g.add(sg);
      const sg2 = sg.clone(); sg2.rotation.y = Math.PI; sg2.position.z = -0.27; g.add(sg2);
      neonBox(g, 5.9, 0.07, 0.07, col, 0, 4.58, 0.27); neonBox(g, 5.9, 0.07, 0.07, col, 0, 3.64, 0.27);
      addGlow(g, 0, 4.1, 0.6, col, 7, 0.9);
      g.position.set(x, y0, z); g.rotation.y = rot; outdoor.add(g);
    };
    arch(CX + 1, CY - 9, 0, 'UPTOWN', 0xff2d95); arch(CX + 1, CY + 10, 0, 'DOWNTOWN', 0x19e3ff);
    arch(CX + 10, CY + 1, Math.PI / 2, 'EAST SIDE', 0xffe14d); arch(CX - 9, CY + 1, Math.PI / 2, 'WEST SIDE', 0x9bff4d);
    // loa thùng (boombox) nhún nhảy theo nhịp ở 4 góc quảng trường
    for (const [bx, bz, col] of [[CX - 4.6, CY - 4.6, 0xff2d95], [CX + 6.6, CY - 4.6, 0x19e3ff], [CX - 4.6, CY + 6.6, 0xffe14d], [CX + 6.6, CY + 6.6, 0x9bff4d]]) {
      const g = new THREE.Group(); g.position.set(bx, zAt(bx, bz) * HS, bz);
      box(g, 1.1, 0.62, 0.4, 0x23202c, 0, 0, 0); box(g, 0.8, 0.07, 0.12, 0x23202c, 0, 0.62, 0);
      for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 14), new THREE.MeshBasicMaterial({ color: col })); c.rotation.x = Math.PI / 2; c.position.set(s * 0.32, 0.32, 0.21); g.add(c); neonMats.push({ m: c.material, c: col }); const d = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.07, 12), mat(0x111)); d.rotation.x = Math.PI / 2; d.position.set(s * 0.32, 0.32, 0.22); g.add(d); }
      g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.rotation.y = Math.atan2(CX + 1 - bx, CY + 1 - bz); outdoor.add(g); boomboxes.push(g); addGlow(g, 0, 0.4, 0.4, col, 3.2, 0.7);
    }
    // dây đèn đủ màu nối 4 cột đèn quanh quảng trường
    const N = 4 * 14, bm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }), N); bm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3); bm.frustumCulled = false;
    let n = 0; const P = lamps.slice(0, 4), order = [[0, 1], [1, 3], [3, 2], [2, 0]];
    for (const [a, b] of order) for (let i = 0; i < 14; i++) { const t = (i + 0.5) / 14, x = P[a].x + (P[b].x - P[a].x) * t, z = P[a].y + (P[b].y - P[a].y) * t, y = zAt(x, z) * HS + 2.55 - Math.sin(t * Math.PI) * 0.45; tmpM.compose(new THREE.Vector3(x, y, z), tmpQ.identity(), tmpS.set(1, 1, 1)); bm.setMatrixAt(n, tmpM); tmpC.setHex(NEON[n % 6]); bm.setColorAt(n, tmpC); n++; }
    outdoor.add(bm); strings = bm;
    // đom đóm neon bay quanh người chơi
    const FN = 140, fp = new Float32Array(FN * 3), fc = new Float32Array(FN * 3), rr = rng(5);
    for (let i = 0; i < FN; i++) { fp[i * 3] = CX + (rr() - 0.5) * 30; fp[i * 3 + 1] = 0.5 + rr() * 4; fp[i * 3 + 2] = CY + (rr() - 0.5) * 30; tmpC.setHex(NEON[i % 6]); fc.set([tmpC.r, tmpC.g, tmpC.b], i * 3); }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
    fire = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.55, map: GLOW || (GLOW = glowTex()), vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); fire.frustumCulled = false; scene.add(fire);
  }
  function updateCity(time, dt, night, room) {
    const beat = Math.pow(Math.max(0, Math.sin(time * Math.PI * 2 * 1.6)), 3); // ~96 nhịp/phút
    for (const b of boomboxes) b.scale.set(1 + beat * 0.06, 1 + beat * 0.14, 1 + beat * 0.06);
    for (const g of glows) { g.material.opacity = Math.min(1, night * 1.5) * 0.85 * g.userData.k * (0.85 + 0.15 * Math.sin(time * 3 + g.position.x)); g.visible = g.material.opacity > 0.02 && !room; }
    for (const n of neonMats) n.m.color.setHex(n.c).multiplyScalar(0.8 + 0.4 * night);
    if (strings) strings.visible = !room;
    if (fire) {
      fire.visible = !room; fire.material.opacity = 0.35 + night * 0.55;
      const a = fire.geometry.attributes.position, arr = a.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += Math.sin(time * 0.7 + i) * dt * 0.5; arr[i + 1] += Math.cos(time * 0.9 + i * 1.3) * dt * 0.3; arr[i + 2] += Math.sin(time * 0.5 + i * 0.7) * dt * 0.5;
        if (arr[i] - me.x > 16) arr[i] -= 32; else if (arr[i] - me.x < -16) arr[i] += 32; if (arr[i + 2] - me.y > 16) arr[i + 2] -= 32; else if (arr[i + 2] - me.y < -16) arr[i + 2] += 32;
        if (arr[i + 1] > 5) arr[i + 1] = 0.5; if (arr[i + 1] < 0.3) arr[i + 1] = 4.5;
      }
      a.needsUpdate = true;
    }
  }

  const winMats = [];
  function buildHouses() {
    houseRoot = new THREE.Group(); outdoor.add(houseRoot);
    const VIV = [0xff3d8b, 0x19c6e6, 0xffc83d, 0x8b5cff, 0xff8a3d, 0x3de08a, 0xff5a5a, 0x3d7bff, 0xf050e0];
    houses.forEach((h, n) => {
      const g = new THREE.Group(), cafe = h.theme === 'cafe', col = cafe ? 0x2a1f48 : VIV[n % VIV.length], neon = cafe ? 0xff2d95 : NEON[(n + 1) % 6];
      const base = tz(h.x, h.y + h.h - 1) * HS, floors = cafe ? 4 : 1, FH = 2.9, tall = floors * FH;
      g.position.set(h.x, base, h.y);
      const body = new THREE.Mesh(new THREE.BoxGeometry(h.w, tall, h.h), mat(col)); body.position.set(h.w / 2, tall / 2, h.h / 2); body.castShadow = body.receiveShadow = true; g.add(body);
      const trim = mat(0x120a22);
      for (let f = 0; f <= floors; f++) { const t = new THREE.Mesh(new THREE.BoxGeometry(h.w + 0.14, 0.14, h.h + 0.14), trim); t.position.set(h.w / 2, f * FH + (f === floors ? 0 : 0.02), h.h / 2); g.add(t); }
      // tranh graffiti ở tường hông + tường sau (các mặt không có cửa)
      const seed = n * 97 + 13, wd = cafe ? ['CAFE 448', 'ESPRESSO'] : [WORDS[(n * 3) % WORDS.length], WORDS[(n * 3 + 1) % WORDS.length]];
      const mural = (word, sd, w, hh, x, y, z, ry, tilt) => {
        const tex = graffitiTex(sd, tilt ? 768 : 512, tilt ? 384 : 256, word, cafe);
        if (tilt) { tex.center.set(0.5, 0.5); tex.rotation = Math.PI / 2; }
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3 }));
        m.position.set(x, y, z); m.rotation.y = ry; g.add(m);
      };
      const mh = cafe ? tall - 0.7 : tall - 0.8, my = cafe ? (tall) / 2 : tall / 2 - 0.05;
      mural(wd[0], seed, h.h - 0.5, mh, h.w + 0.03, my, h.h / 2, Math.PI / 2, cafe);
      mural(wd[1], seed + 5, h.h - 0.5, mh, -0.03, my, h.h / 2, -Math.PI / 2, cafe);
      mural(WORDS[(n * 5 + 2) % WORDS.length], seed + 9, h.w - 0.5, mh, h.w / 2, my, -0.03, Math.PI, false);
      // mái + viền neon
      if (cafe) { const roof = new THREE.Mesh(new THREE.BoxGeometry(h.w + 0.3, 0.3, h.h + 0.3), mat(0x120a22)); roof.position.set(h.w / 2, tall + 0.15, h.h / 2); roof.castShadow = true; g.add(roof); }
      else { const rc = new THREE.Color(col).multiplyScalar(0.32); const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(h.w, h.h) / 2 + 0.35, 1.9, 4), mat(rc.getHex())); roof.rotation.y = Math.PI / 4; roof.scale.set(h.w / Math.hypot(h.w, h.h) * 1.42, 1, h.h / Math.hypot(h.w, h.h) * 1.42); roof.position.set(h.w / 2, tall + 0.95, h.h / 2); roof.castShadow = true; g.add(roof); }
      const ey = tall + 0.02;
      neonBox(g, h.w + 0.2, 0.07, 0.07, neon, h.w / 2, ey, h.h + 0.08); neonBox(g, 0.07, 0.07, h.h + 0.2, neon, h.w + 0.08, ey, h.h / 2); neonBox(g, 0.07, 0.07, h.h + 0.2, neon, -0.08, ey, h.h / 2);
      // cửa + cửa sổ mặt trước (hướng nam)
      const dx = h.doorX - h.x + 0.5, zf = h.h + 0.02;
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.9, 0.12), mat(0x120a22)); door.position.set(dx, 0.95, zf); g.add(door);
      neonBox(g, 1.15, 0.06, 0.06, neon, dx, 1.95, zf + 0.06); neonBox(g, 0.06, 1.95, 0.06, neon, dx - 0.52, 0.98, zf + 0.06); neonBox(g, 0.06, 1.95, 0.06, neon, dx + 0.52, 0.98, zf + 0.06);
      const wm = new THREE.MeshBasicMaterial({ color: 0xbfe6ff }); winMats.push({ m: wm, night: NEON[(n + 2) % 6] });
      const addWin = (x, y, w, hh) => { const win = new THREE.Mesh(new THREE.BoxGeometry(w, hh, 0.1), wm); win.position.set(x, y, zf); g.add(win); const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, hh + 0.14, 0.06), trim); fr.position.set(x, y, zf - 0.03); g.add(fr); };
      if (cafe) {
        addWin(dx + 1.9 > h.w - 0.5 ? 0.9 : dx + 1.9, 1.15, 1.2, 1.3); addWin(dx - 1.6 < 0.5 ? 5.1 : dx - 1.6, 1.15, 1.2, 1.3);
        for (let f = 1; f < floors; f++) {
          addWin(h.w / 2, f * FH + 1.45, 3.4, 1.9);
          const bal = new THREE.Mesh(new THREE.BoxGeometry(h.w - 0.4, 0.14, 0.95), mat(0x3a2d5e)); bal.position.set(h.w / 2, f * FH + 0.07, h.h + 0.5); g.add(bal);
          neonBox(g, h.w - 0.4, 0.06, 0.06, f % 2 ? 0x19e3ff : 0xff2d95, h.w / 2, f * FH + 1.05, h.h + 0.96);
          for (let k = 0; k <= 12; k++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.95, 0.04), new THREE.MeshBasicMaterial({ color: 0x120a22 })); bar.position.set(0.2 + k * (h.w - 0.4) / 12, f * FH + 0.55, h.h + 0.96); g.add(bar); }
          for (const sx of [0.2, h.w - 0.2]) neonBox(g, 0.05, 0.05, 0.95, 0xff2d95, sx, f * FH + 1.05, h.h + 0.5);
          if (f === 1) for (let k = 0; k < 3; k++) { const pot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 6), mat(0x3de08a)); pot.position.set(0.8 + k * 1.6, f * FH + 0.35, h.h + 0.7); g.add(pot); }
          neonBox(g, h.w + 0.2, 0.06, 0.06, f % 2 ? 0xff2d95 : 0x19e3ff, h.w / 2, f * FH + 0.02, h.h + 0.08);
        }
        addWin(h.w / 2, 3 * FH + 1.45, 3.0, 1.5);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshBasicMaterial({ map: signTex(h.name.toUpperCase(), '#120a22', '#ff2d95') })); sign.position.set(h.w / 2, FH - 0.5, zf + 0.04); g.add(sign);
        neonBox(g, 3.7, 0.06, 0.06, 0xff2d95, h.w / 2, FH - 0.02, zf + 0.06); neonBox(g, 3.7, 0.06, 0.06, 0xff2d95, h.w / 2, FH - 1.0, zf + 0.06);
        const rs = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: signTex('448', '#120a22', '#19e3ff') })); rs.position.set(h.w / 2, tall + 0.95, h.h - 0.1); g.add(rs); neonBox(g, 2.5, 0.07, 0.07, 0x19e3ff, h.w / 2, tall + 1.57, h.h - 0.05);
        const awn = new THREE.Mesh(new THREE.BoxGeometry(h.w - 0.2, 0.1, 0.8), mat(0xff2d95)); awn.position.set(h.w / 2, 2.1, zf + 0.4); awn.rotation.x = 0.25; g.add(awn);
        addGlow(g, h.w / 2, FH - 0.5, zf + 1, 0xff2d95, 8, 1); addGlow(g, h.w / 2, tall + 1, h.h + 1, 0x19e3ff, 6, 0.9);
      } else {
        addWin(h.w - 1.2, 1.5, 0.9, 0.9); addWin(0.9, 1.5, 0.9, 0.9);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: signTex(h.name, '#120a22', css(neon)) })); sign.position.set(dx, 2.45, zf + 0.04); g.add(sign);
        neonBox(g, 2.5, 0.05, 0.05, neon, dx, 2.77, zf + 0.06); neonBox(g, 2.5, 0.05, 0.05, neon, dx, 2.13, zf + 0.06);
        addGlow(g, dx, 2.2, zf + 0.9, neon, 5.5, 0.8);
      }
      houseRoot.add(g);
    });
    // đèn đường neon (mỗi cột một màu)
    lamps.forEach((l, i) => {
      const g = new THREE.Group(), y0 = zAt(l.x, l.y) * HS, col = NEON[(i * 2 + 1) % 6];
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.6, 6), mat(0x1b1230)); pole.position.y = 1.3; pole.castShadow = true; g.add(pole);
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.7, 8), new THREE.MeshBasicMaterial({ color: col })); tube.position.y = 2.75; g.add(tube); neonMats.push({ m: tube.material, c: col });
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.2, 8), mat(0x1b1230)); cap.position.y = 3.2; g.add(cap);
      g.position.set(l.x, y0, l.y); outdoor.add(g); addGlow(g, 0, 2.75, 0, col, 5.5, 0.9);
      const pl = new THREE.PointLight(col, 0, 13, 1.5); pl.position.set(l.x, y0 + 2.8, l.y); outdoor.add(pl); lampLights.push(pl);
    });
  }

  // ---------- mây ----------
  function cloudMesh(s) {
    const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x555566, transparent: true, opacity: 0.94 });
    for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), m); b.position.set((i - 2) * 0.9 * s, Math.sin(i * 1.7) * 0.3 * s, (i % 2 - 0.5) * 0.8 * s); b.scale.set(s * (1 + (i % 3) * 0.2), s * 0.7, s * 0.9); g.add(b); }
    return g;
  }
  function buildClouds() {
    for (let i = 0; i < 16; i++) {
      const c = cloudMesh(1.6 + rnd(i, 1) * 1.8); c.position.set(rnd(i, 2) * W, 15 + rnd(i, 3) * 7, rnd(i, 4) * H); c.userData.v = 0.35 + rnd(i, 5) * 0.5; outdoor.add(c); clouds.push(c);
    }
  }

  // ---------- nhân vật ----------
  function makeChar(look) {
    const g = new THREE.Group(), P = {};
    const skin = mat(look.skin), shirt = mat(look.shirt), pants = mat(look.pants), hair = mat(look.hair), dark = new THREE.MeshBasicMaterial({ color: 0x2a1a22 });
    const part = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o; };
    const body = part(new THREE.BoxGeometry(0.46, 0.5, 0.3), shirt, 0, 0.64, 0); g.add(body); P.body = body;
    const belt = part(new THREE.BoxGeometry(0.47, 0.08, 0.31), pants, 0, 0.42, 0); g.add(belt);
    for (const s of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(s * 0.11, 0.4, 0); leg.add(part(new THREE.BoxGeometry(0.18, 0.4, 0.2), pants, 0, -0.2, 0)); leg.add(part(new THREE.BoxGeometry(0.2, 0.08, 0.28), mat(0x3a2a30), 0, -0.38, 0.04)); g.add(leg); (P.legs = P.legs || []).push(leg);
      const arm = new THREE.Group(); arm.position.set(s * 0.31, 0.86, 0); arm.add(part(new THREE.BoxGeometry(0.13, 0.32, 0.15), shirt, 0, -0.15, 0)); arm.add(part(new THREE.SphereGeometry(0.075, 7, 6), skin, 0, -0.34, 0)); g.add(arm); (P.arms = P.arms || []).push(arm);
    }
    const head = new THREE.Group(); head.position.y = 1.2; g.add(head); P.head = head;
    head.add(part(new THREE.SphereGeometry(0.28, 14, 12), skin, 0, 0, 0));
    const cap = part(new THREE.SphereGeometry(0.305, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.44), hair, 0, 0.02, -0.03); head.add(cap);
    head.add(part(new THREE.BoxGeometry(0.4, 0.07, 0.08), hair, 0, 0.17, 0.2)); // mái
    head.add(part(new THREE.SphereGeometry(0.2, 8, 6), hair, 0, -0.02, -0.17)); // tóc sau
    for (const s of [-1, 1]) { head.add(part(new THREE.SphereGeometry(0.036, 6, 5), dark, s * 0.1, 0.0, 0.265)); head.add(part(new THREE.SphereGeometry(0.04, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff9ab5, transparent: true, opacity: 0.55 }), s * 0.17, -0.08, 0.235)); }
    const hat = look.hat;
    if (hat === 'wizard') { head.add(part(new THREE.ConeGeometry(0.28, 0.6, 8), mat(0x6b4fd8), 0, 0.5, 0)); head.add(part(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 12), mat(0x6b4fd8), 0, 0.2, 0)); }
    else if (hat === 'helmet') { head.add(part(new THREE.SphereGeometry(0.33, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(0xffc81e), 0, 0.12, 0)); head.add(part(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 16), mat(0xffc81e), 0, 0.13, 0.04)); }
    else if (hat === 'cap') { head.add(part(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 12), mat(0x3a7bd5), 0, 0.22, 0)); head.add(part(new THREE.BoxGeometry(0.3, 0.03, 0.2), mat(0x3a7bd5), 0, 0.17, 0.3)); }
    else if (hat === 'straw') head.add(part(new THREE.ConeGeometry(0.46, 0.25, 12), mat(0xe9cf8a), 0, 0.3, 0));
    else if (hat === 'crown') head.add(part(new THREE.CylinderGeometry(0.2, 0.25, 0.2, 6), new THREE.MeshBasicMaterial({ color: 0xffd23f }), 0, 0.34, 0));
    else if (hat === 'ribbon') { for (const s of [-1, 1]) head.add(part(new THREE.SphereGeometry(0.1, 6, 5), mat(0xff6b9a), s * 0.12, 0.31, 0.05)); }
    else if (hat === 'cat' || hat === 'bunny' || hat === 'bear') { for (const s of [-1, 1]) head.add(part(hat === 'bunny' ? new THREE.CylinderGeometry(0.06, 0.08, 0.5, 6) : new THREE.ConeGeometry(0.1, 0.2, 5), hat === 'bear' ? mat(0xb07a4a) : mat(hat === 'bunny' ? 0xfff0f5 : 0x555566), s * 0.17, hat === 'bunny' ? 0.5 : 0.3, 0)); }
    else if (hat === 'star') head.add(part(new THREE.OctahedronGeometry(0.1), new THREE.MeshBasicMaterial({ color: 0xffd23f }), 0.18, 0.22, 0.14));
    else if (hat === 'flower') for (let k = 0; k < 6; k++) head.add(part(new THREE.SphereGeometry(0.07, 6, 5), mat([0xff8fb1, 0xffd84d, 0xffffff][k % 3]), Math.cos(k) * 0.26, 0.18, Math.sin(k) * 0.26));
    const olM = new THREE.MeshBasicMaterial({ color: 0x14081f, side: THREE.BackSide }); // viền hoạt hình quanh thân, đầu, tay, chân
    const outline = o => { const m = new THREE.Mesh(o.geometry, olM); m.scale.setScalar(1.09); m.userData.ol = true; o.add(m); };
    outline(body); outline(head.children[0]); P.legs.forEach(l => outline(l.children[0])); P.arms.forEach(a => outline(a.children[0]));
    g.traverse(o => { if (o.isMesh && !o.userData.ol && !o.material.isMeshBasicMaterial) o.castShadow = true; });
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.4, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a2a20, transparent: true, opacity: 0.12, depthWrite: false })); sh.position.y = 0.02;
    const root = new THREE.Group(); root.add(g); root.add(sh);
    // ván lướt + mây (hiện khi bay)
    const surf = new THREE.Group();
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.07, 1.5), mat(0x35c9c0)); board.scale.set(1, 1, 1); surf.add(board);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 1.4), mat(0xffffff)); surf.add(stripe);
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.07, 10), mat(0x35c9c0)); nose.position.z = 0.75; surf.add(nose);
    const tail = nose.clone(); tail.position.z = -0.75; surf.add(tail);
    const cl = cloudMesh(0.28); cl.position.y = -0.2; cl.scale.set(1.2, 0.9, 1.5); surf.add(cl);
    surf.position.y = 0.04; surf.visible = false; root.add(surf);
    return { root, g, P, surf, shadow: sh };
  }
  function charOf(id) {
    let c = chars.get(id); const p = info[id];
    if (!p || !p.look) return null;
    const key = p.look.skin + p.look.hair + p.look.shirt + p.look.pants + p.look.hat;
    if (c && c.key !== key) { scene.remove(c.root); chars.delete(id); c = null; }
    if (!c) { c = makeChar(p.look); c.key = key; c.root.visible = false; scene.add(c.root); chars.set(id, c); }
    return c;
  }
  function poseChar(c, o, x, y, z, dirV, moving, anim, hop, alt, flying, time) {
    const [h, sx, sy] = hop || [0, 1, 1];
    c.root.visible = true;
    c.root.position.set(x, z, y);
    const rot = Math.atan2(dirV[0], dirV[1]);
    c.g.rotation.y += ((((rot - c.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI)) * 0.35;
    const k = h / 26; // chiều cao nhảy theo "px" cũ -> đơn vị 3D
    const lift = (flying ? alt : 0) + k * 0.9;
    c.g.position.y = lift + (moving && !flying ? Math.abs(Math.sin(anim * 12)) * 0.05 : 0) + (flying ? Math.sin(time * 3 + x) * 0.05 : 0);
    c.g.scale.set(sx, sy, sx);
    const s = moving ? Math.sin(anim * 12) : 0, amp = flying ? 0.15 : 0.9;
    c.P.legs[0].rotation.x = s * 0.75 * amp; c.P.legs[1].rotation.x = -s * 0.75 * amp;
    c.P.arms[0].rotation.x = -s * 0.8 * amp + (flying ? -0.5 : 0); c.P.arms[1].rotation.x = s * 0.8 * amp + (flying ? -0.5 : 0);
    if (flying) { c.P.arms[0].rotation.z = 0.7; c.P.arms[1].rotation.z = -0.7; c.g.rotation.x = moving ? 0.22 : 0; c.g.rotation.z = Math.sin(time * 2 + x) * 0.04; }
    else { c.P.arms[0].rotation.z = 0.05; c.P.arms[1].rotation.z = -0.05; c.g.rotation.x = 0; c.g.rotation.z = 0; }
    c.P.head.rotation.z = Math.sin(time * 1.3 + x * 3) * 0.04;
    c.surf.visible = !!flying;
    if (flying) { c.surf.position.y = lift - 0.02 + 0.04; c.surf.rotation.y = c.g.rotation.y; c.surf.rotation.x = moving ? 0.1 : 0; c.surf.rotation.z = Math.sin(time * 2.2 + x) * 0.06; c.surf.children[4].position.y = -0.2 + Math.sin(time * 4) * 0.03; }
    c.shadow.position.y = 0.04 - (z - (o.gz ?? z));
    c.shadow.scale.setScalar(Math.max(0.5, 1 - lift * 0.12));
    c.shadow.material.opacity = Math.max(0.05, 0.14 - lift * 0.02);
    if (flying && moving) { puffT -= 1; if (puffT <= 0) { puffT = 2; spawnPuff(x - dirV[0] * 0.7, z + lift * 1, y - dirV[1] * 0.7); } }
  }
  function spawnPuff(x, y, z) {
    let p = puffs.find(p => p.life <= 0);
    if (!p) { if (puffs.length > 70) return; p = { m: new THREE.Mesh(new THREE.SphereGeometry(0.3, 7, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false })), life: 0 }; scene.add(p.m); puffs.push(p); }
    p.life = 1; p.m.visible = true; p.m.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4); p.s = 0.5 + Math.random() * 0.4; p.vy = 0.15 + Math.random() * 0.2;
  }

  // ---------- phòng trong nhà ----------
  const ROOM_WALL = [0xffe3ee, 0xffe9d6, 0xe3f7e6, 0xece6ff, 0xfff1d6, 0xffe0f0, 0xe2f0ff, 0xfff0e6], ROOM_FLOOR = [0xf3d3a6, 0xe8c49a, 0xf0d6ae, 0xe9cfa6, 0xf1cf9f, 0xf5d8b0, 0xe6c79c, 0xf3d6ab];
  function box(p, w, h, d, c, x, y, z, basic) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic ? new THREE.MeshBasicMaterial({ color: c }) : mat(c)); m.position.set(x, y + h / 2, z); p.add(m); return m; }
  function cyl(p, rt, rb, h, c, x, y, z, seg = 10) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(c)); m.position.set(x, y + h / 2, z); p.add(m); return m; }
  function ball(p, r, c, x, y, z) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 9, 7), mat(c)); m.position.set(x, y, z); p.add(m); return m; }

  // ======== CAFE 448: nội thất chi tiết dựng theo bản vẽ mặt bằng thật ========
  // Mọi khối đặc được gộp lại (mergeStatic) nên dù có hàng nghìn chi tiết, cả phòng chỉ tốn vài lệnh vẽ.
  const CF = { oak: 0xc9a27a, oak2: 0xb38658, wal: 0x6b4a36, dark: 0x3b2a20, blk: 0x26262b, white: 0xf4f1ea, marble: 0xefebe4, steel: 0xc9ced6,
    leather: 0xa8683f, leather2: 0x7e4a2a, rattan: 0xd2a86e, cream: 0xf5ede3, caramel: 0xc8874a, green: 0x4f9a55, green2: 0x6cbf6a, red: 0xa3161d, gold: 0xe3b341, warm: 0xffe2a8 };
  let GLASS_M = null;
  const glassMat = () => GLASS_M || (GLASS_M = new THREE.MeshLambertMaterial({ color: 0xd6eef7, transparent: true, opacity: 0.22, depthWrite: false }));
  function glassBox(p, w, h, d, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glassMat()); m.position.set(x, y + h / 2, z); p.add(m); return m; }
  function bulb(p, r, c, x, y, z) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); p.add(m); return m; }
  function ring(p, R, r, c, x, y, z) { const m = new THREE.Mesh(new THREE.TorusGeometry(R, r, 5, 14), mat(c)); m.rotation.x = Math.PI / 2; m.position.set(x, y, z); p.add(m); return m; }
  const ZAX = new THREE.Vector3(0, 0, 1);
  function beam(p, a, b, tw, th, c) { // thanh thẳng nối điểm a -> b (tay vịn, dây đèn)
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    const m = new THREE.Mesh(new THREE.BoxGeometry(tw, th, L), mat(c)); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    m.quaternion.setFromUnitVectors(ZAX, d.normalize()); p.add(m); return m;
  }
  function rglow(p, x, y, z, size, color, op) { // quầng sáng đèn trong nhà (luôn bật, không gộp)
    if (!GLOW) GLOW = glowTex();
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    s.position.set(x, y, z); s.scale.set(size, size, 1); p.add(s); return s;
  }
  function pendant(p, x, z, y = 2.2, top = 3.2) { // đèn thả chụp đen, bóng vàng ấm
    cyl(p, 0.008, 0.008, top - y, CF.blk, x, y, z, 4);
    cyl(p, 0.05, 0.17, 0.2, CF.blk, x, y - 0.2, z, 12);
    bulb(p, 0.06, CF.warm, x, y - 0.22, z); rglow(p, x, y - 0.32, z, 1.7, 0xffc878, 0.5);
  }
  function cupSet(p, x, y, z, k) { // đĩa + ly + mặt nước cà phê (k chọn kiểu ly)
    k = Math.floor(k);
    cyl(p, 0.075, 0.07, 0.012, CF.white, x, y, z, 12);
    if (k % 3 === 2) { cyl(p, 0.04, 0.035, 0.14, 0xe9f4f7, x, y + 0.012, z, 10); cyl(p, 0.036, 0.036, 0.01, 0xd9a066, x, y + 0.12, z, 8); cyl(p, 0.004, 0.004, 0.08, 0x2d2d33, x + 0.015, y + 0.13, z, 4); } // ly đá cao + ống hút
    else { cyl(p, 0.045, 0.038, 0.07, k % 3 ? CF.cream : CF.white, x, y + 0.012, z, 10); cyl(p, 0.04, 0.04, 0.006, 0x5a3a26, x, y + 0.078, z, 8); }
  }
  function leafPlant(p, x, z, s, sd) { // cây lá lớn trong chậu trắng
    cyl(p, 0.2 * s, 0.15 * s, 0.42 * s, CF.white, x, 0, z, 12); cyl(p, 0.18 * s, 0.18 * s, 0.02, 0x3a2a20, x, 0.41 * s, z, 10);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + sd, hgt = (0.55 + (i % 3) * 0.28) * s, rr = (0.12 + (i % 2) * 0.1) * s;
      cyl(p, 0.01, 0.012, hgt - 0.4 * s, 0x3f6b3a, x + Math.cos(a) * rr * 0.4, 0.42 * s, z + Math.sin(a) * rr * 0.4, 4);
      const l = ball(p, 0.17 * s, i % 2 ? CF.green : CF.green2, x + Math.cos(a) * rr, hgt + 0.05, z + Math.sin(a) * rr);
      l.scale.set(1, 0.3, 0.62); l.rotation.set(0.35, -a, 0.5);
    }
  }
  function tubChair(p, x, z, face) { // ghế mây tròn (như các vòng tròn chấm trên bản vẽ); face = hướng nhìn (rad, 0 = +z)
    const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = face; p.add(s);
    cyl(s, 0.25, 0.2, 0.36, CF.rattan, 0, 0.02, 0, 14); ring(s, 0.25, 0.025, 0xb88c52, 0, 0.36, 0);
    cyl(s, 0.23, 0.23, 0.08, CF.cream, 0, 0.38, 0, 14);
    box(s, 0.5, 0.36, 0.08, CF.rattan, 0, 0.42, -0.24); box(s, 0.07, 0.2, 0.38, CF.rattan, -0.24, 0.42, -0.04); box(s, 0.07, 0.2, 0.38, CF.rattan, 0.24, 0.42, -0.04);
    for (let i = -2; i <= 2; i++) box(s, 0.02, 0.34, 0.085, 0xb88c52, i * 0.09, 0.43, -0.24); // nan mây
  }
  function woodChair(p, x, z, face) {
    const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = face; p.add(s);
    box(s, 0.42, 0.05, 0.42, CF.oak, 0, 0.44, 0);
    for (const [a, b] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) box(s, 0.035, 0.44, 0.035, CF.blk, a, 0, b);
    box(s, 0.42, 0.22, 0.035, CF.oak, 0, 0.72, -0.2); box(s, 0.035, 0.3, 0.035, CF.blk, -0.18, 0.47, -0.2); box(s, 0.035, 0.3, 0.035, CF.blk, 0.18, 0.47, -0.2);
  }
  const TEX = {}; // texture dùng chung, vẽ một lần
  function menuTex() {
    return TEX.menu || (TEX.menu = canvasTex(1024, 256, (c, w, h) => {
      c.fillStyle = '#26302b'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8a6248'; c.lineWidth = 14; c.strokeRect(7, 7, w - 14, h - 14);
      c.fillStyle = '#ffcf94'; c.font = '800 34px "Nunito", system-ui'; c.textAlign = 'left'; c.fillText('CAFE 448 · MENU', 32, 50);
      const cats = (typeof CAFE !== 'undefined' && CAFE && CAFE.menu) || [];
      const items = cats.length ? cats.slice(0, 4).map(m => [m.title, m.items.slice(0, 4).map(it => [it[0], it[1] + 'k'])]) : [['Cà phê phin', [['Cà phê sữa đá', '29k'], ['Bạc xỉu', '32k']]]];
      items.forEach(([t, list], i) => {
        const x = 32 + i * 248; c.fillStyle = '#ffcf94'; c.font = '800 21px "Nunito", system-ui'; c.fillText(t, x, 92);
        c.font = '600 17px "Nunito", system-ui';
        list.forEach(([n, p], j) => { c.fillStyle = '#f5ede3'; c.fillText(n.length > 19 ? n.slice(0, 18) + '…' : n, x, 124 + j * 30); c.fillStyle = '#d9c2a7'; c.fillText(p, x + 192, 124 + j * 30); });
      });
    }));
  }
  function neonTex(text, col) {
    const k = 'neon' + text + col; return TEX[k] || (TEX[k] = canvasTex(512, 160, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.font = 'italic 800 84px "Baloo 2", "Nunito", system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.shadowColor = col; c.shadowBlur = 26; c.fillStyle = col; c.fillText(text, w / 2, h / 2); c.shadowBlur = 8; c.fillStyle = '#fff8ee'; c.fillText(text, w / 2, h / 2);
    }));
  }
  function aFrameTex() {
    return TEX.aframe || (TEX.aframe = canvasTex(256, 384, (c, w, h) => {
      c.fillStyle = '#26302b'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c8874a'; c.lineWidth = 16; c.strokeRect(8, 8, w - 16, h - 16);
      c.textAlign = 'center'; c.fillStyle = '#ffcf94'; c.font = '800 40px "Baloo 2", "Nunito", system-ui'; c.fillText('Cafe 448', w / 2, 70);
      c.fillStyle = '#f5ede3'; c.font = '700 24px "Nunito", system-ui';
      ['Cà phê muối', 'Bạc xỉu', 'Trà đào', 'Coconut'].forEach((t, i) => c.fillText(t, w / 2, 130 + i * 44));
      c.fillStyle = '#ff9fbf'; c.font = '800 26px "Nunito", system-ui'; c.fillText('Mời vào ♥', w / 2, 330);
    }));
  }
  function galleryTex() { // 3 bức tranh treo tường tầng 2 (nền trong suốt)
    return TEX.gallery || (TEX.gallery = canvasTex(1024, 160, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      const pics = [[60, '#e9c9a8', '#c8874a', '#3d6a4f'], [420, '#cfe3e8', '#2f5d73', '#f2b880'], [780, '#f3e3cf', '#a3161d', '#26302b']];
      for (const [x, bg, a, b] of pics) {
        c.fillStyle = '#26262b'; c.fillRect(x - 8, 8, 200, 144); c.fillStyle = bg; c.fillRect(x, 16, 184, 128);
        c.fillStyle = a; c.beginPath(); c.arc(x + 70, 70, 34, 0, 7); c.fill();
        c.fillStyle = b; c.fillRect(x + 100, 50, 60, 80); c.fillRect(x + 20, 112, 140, 10);
      }
    }));
  }
  function cafeFloorTex(r) {
    const up = (r.floor || 1) > 1, k = up ? 'fwood' : 'fconc';
    if (!TEX[k]) TEX[k] = canvasTex(512, 512, (c, w, h) => {
      if (!up) { // sàn xi măng mài màu be, ron gạch 60 cm, đốm đá mài
        c.fillStyle = '#c4b8aa'; c.fillRect(0, 0, w, h);
        const R = rng(11); for (let i = 0; i < 2600; i++) { c.fillStyle = ['#a89b8d', '#d8cfc4', '#8e8173', '#e5ddd2'][i & 3]; c.globalAlpha = 0.5; c.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3); }
        c.globalAlpha = 1; c.fillStyle = 'rgba(90,70,55,.28)'; for (let i = 0; i <= 4; i++) { c.fillRect(i * 128, 0, 2, h); c.fillRect(0, i * 128, w, 2); }
      } else { // sàn gỗ ván dài so le
        for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) {
          const R = rng(i * 7 + j); c.fillStyle = ['#b98a5e', '#c3946a', '#ad7f55'][(i + j) % 3]; const x0 = ((i % 2) * 85 + j * 171) % 512; c.fillRect(0, i * 64, w, 64);
          c.fillStyle = 'rgba(70,45,25,.35)'; c.fillRect(x0, i * 64, 2, 64); c.fillRect(0, i * 64, w, 2);
          c.fillStyle = 'rgba(255,240,220,.07)'; for (let k2 = 0; k2 < 6; k2++) c.fillRect(R() * w, i * 64 + 6 + R() * 50, 40 + R() * 90, 1.5);
        }
      }
    }, [1, 1]);
    const t = TEX[k].clone(); t.needsUpdate = true; t.repeat.set(r.w / 4, r.h / 4); return t;
  }
  function brickTex() {
    return TEX.brick || (TEX.brick = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#e8ddd0'; c.fillRect(0, 0, w, h); const R = rng(5);
      for (let y = 0, row = 0; y < h; y += 32, row++) for (let x = (row % 2) * -32; x < w; x += 64) {
        c.fillStyle = ['#a8573a', '#b5633f', '#9c4f34', '#bf6e48'][Math.floor(R() * 4)]; c.fillRect(x + 2, y + 2, 60, 28);
        c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(x + 2, y + 24, 60, 6);
      }
    }, [1, 1]));
  }
  function tileTex() {
    return TEX.terra || (TEX.terra = canvasTex(128, 128, (c, w, h) => {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#c97a52' : '#bb6d47'; c.fillRect(i * 32, j * 32, 32, 32); c.fillStyle = 'rgba(255,235,210,.5)'; c.fillRect(i * 32, j * 32, 32, 1.5); c.fillRect(i * 32, j * 32, 1.5, 32); }
    }, [1, 1]));
  }
  function texPlane(p, tex, w, h, x, y, z, ry, transparent) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: !!transparent }));
    m.position.set(x, y, z); m.rotation.y = ry || 0; p.add(m); return m;
  }
  // (fx, fy): vị trí ô trong phòng, dùng làm hạt giống để mỗi món một khác
  function cafeFurn3d(g, kind, w, h, r, upFlag, fx, fy) {
    const cx = w / 2, cz = h / 2, sd = fx * 31 + fy * 17, R = rng(sd + 1);
    switch (kind) {
      case 'bar': { // quầy bar đảo: mặt trước nan trắng phía khách (x = 0), mặt gỗ sồi, máy pha phía barista
        if (w >= h) return false;
        box(g, 0.7, 1.0, h - 0.04, CF.white, 0.45, 0, cz); box(g, 0.72, 0.07, h - 0.04, CF.dark, 0.46, 0, cz);
        for (let z = 0.12; z < h - 0.05; z += 0.15) box(g, 0.03, 0.9, 0.07, 0xe2dbd0, 0.085, 0.07, z);
        box(g, 0.98, 0.07, h + 0.02, CF.oak, 0.5, 1.0, cz); box(g, 0.02, 0.02, h - 0.2, 0xffd9a0, 0.03, 0.965, cz, true);
        box(g, 0.04, 0.04, h - 0.3, 0xb08d57, -0.02, 0.22, cz); // gác chân đồng
        for (let z = 0.6; z < h; z += 1.6) box(g, 0.06, 0.2, 0.03, 0xb08d57, 0.02, 0.1, z);
        // máy espresso 2 group + máy xay + bình sữa
        box(g, 0.45, 0.4, 0.85, CF.steel, 0.55, 1.07, 1.3); box(g, 0.42, 0.03, 0.8, 0x9aa1ad, 0.55, 1.47, 1.3); box(g, 0.02, 0.1, 0.5, 0xc0262d, 0.33, 1.3, 1.3);
        for (const z of [1.1, 1.5]) { cyl(g, 0.045, 0.045, 0.06, CF.blk, 0.8, 1.2, z, 8); box(g, 0.12, 0.02, 0.06, CF.blk, 0.88, 1.24, z); cupSet(g, 0.84, 1.07, z, 0); }
        for (const z of [2.05, 2.35]) { cyl(g, 0.07, 0.08, 0.26, CF.blk, 0.55, 1.07, z, 10); cyl(g, 0.1, 0.045, 0.18, 0x5a3a26, 0.55, 1.33, z, 10); }
        cyl(g, 0.05, 0.045, 0.12, CF.steel, 0.75, 1.07, 0.55, 10);
        for (let i = 0; i < 4; i++) cyl(g, 0.05, 0.045, 0.06, CF.white, 0.75, 1.07 + i * 0.06, 2.75, 10); // chồng ly
        cyl(g, 0.09, 0.09, 0.22, 0xd6eef7, 0.4, 1.07, 3.3, 12); for (let i = 0; i < 4; i++) cyl(g, 0.05, 0.05, 0.015, 0xb07a4a, 0.4, 1.1 + i * 0.045, 3.3, 8); // hũ bánh quy
        box(g, 0.08, 0.16, 0.12, CF.dark, 0.3, 1.07, 3.9); box(g, 0.01, 0.12, 0.1, CF.cream, 0.255, 1.1, 3.9); // kệ menu nhỏ
        cyl(g, 0.02, 0.03, 0.16, CF.blk, 0.5, 1.07, h - 1.4, 6); box(g, 0.05, 0.22, 0.32, CF.blk, 0.5, 1.21, h - 1.4); box(g, 0.012, 0.18, 0.28, 0x9fe0c0, 0.47, 1.23, h - 1.4, true); // máy POS
        cyl(g, 0.05, 0.05, 0.12, 0xd6eef7, 0.35, 1.07, h - 0.7, 10); ball(g, 0.04, 0xff8fb1, 0.35, 1.25, h - 0.7); cyl(g, 0.004, 0.004, 0.12, 0x3f6b3a, 0.35, 1.12, h - 0.7, 4); // lọ hoa
        for (let z = 1; z < h; z += 2) pendant(g, 0.5, z, 2.25);
        return true;
      }
      case 'stool': // ghế đẩu quầy bar: mặt gỗ, chân sắt, vòng gác chân
        for (let i = 0; i < h; i++) {
          const x = 0.58, z = i + 0.5;
          cyl(g, 0.16, 0.18, 0.03, CF.blk, x, 0, z, 12); cyl(g, 0.025, 0.025, 0.7, CF.blk, x, 0.03, z, 6); ring(g, 0.15, 0.012, CF.blk, x, 0.28, z);
          cyl(g, 0.21, 0.2, 0.06, CF.oak, x, 0.7, z, 14); cyl(g, 0.19, 0.19, 0.012, 0xd8b48a, x, 0.76, z, 14);
        }
        return true;
      case 'bench': { // chỗ ngồi tựa dọc tường trái (tường ở x = 0)
        const up = (r.floor || 1) > 1, cush = up ? 0x6f8f8a : CF.leather, cush2 = up ? 0x5a7773 : CF.leather2;
        box(g, 0.62, 0.36, h - 0.04, CF.wal, 0.33, 0, cz); box(g, 0.6, 0.12, h - 0.08, cush, 0.34, 0.36, cz);
        for (let i = 1; i < h; i++) box(g, 0.61, 0.125, 0.025, cush2, 0.34, 0.36, i);
        for (let i = 0; i < h; i++) box(g, 0.15, 0.44, 0.94, cush, 0.1, 0.5, i + 0.5);
        box(g, 0.04, 1.75, h, CF.oak2, 0.02, 0, cz); for (let z = 0.06; z < h; z += 0.16) box(g, 0.03, 1.75, 0.06, CF.oak, 0.05, 0, z);
        box(g, 0.2, 0.04, h, CF.wal, 0.1, 1.75, cz); // gờ kệ trên lưng ghế
        for (let i = 0; i < h; i += 1.5 + R()) { // đồ trang trí trên gờ
          const k = Math.floor(R() * 4), z = i + 0.4;
          if (k === 0) { cyl(g, 0.06, 0.05, 0.12, CF.white, 0.1, 1.79, z, 8); ball(g, 0.08, CF.green2, 0.1, 1.96, z); }
          else if (k === 1) for (let j = 0; j < 3; j++) box(g, 0.14, 0.2, 0.04, [0xc0262d, 0x2f5d73, 0xe3b341][j], 0.1, 1.79, z + j * 0.045);
          else if (k === 2) { cyl(g, 0.035, 0.035, 0.1, CF.cream, 0.1, 1.79, z, 8); bulb(g, 0.02, 0xffc46b, 0.1, 1.91, z); }
          else { cyl(g, 0.05, 0.06, 0.2, 0x9fc7c0, 0.1, 1.79, z, 8); cyl(g, 0.006, 0.006, 0.16, 0x3f6b3a, 0.1, 1.95, z, 4); }
        }
        for (let i = 0; i < 3; i++) { const p = box(g, 0.12, 0.26, 0.3, [CF.cream, 0x7d8f6a, CF.caramel][i], 0.22, 0.48, 1 + i * (h - 2) / 2 + R() * 0.4); p.rotation.z = -0.25; }
        for (let z = 1.5; z < h; z += 3) { box(g, 0.05, 0.16, 0.1, CF.blk, 0.03, 2.15, z); bulb(g, 0.05, CF.warm, 0.1, 2.22, z); rglow(g, 0.2, 2.2, z, 1.4, 0xffc878, 0.38); }
        return true;
      }
      case 'sidetable': // bàn tròn mặt đá nhỏ sát chỗ ngồi tựa
        cyl(g, 0.16, 0.18, 0.03, CF.blk, 0.42, 0, cz, 12); cyl(g, 0.03, 0.03, 0.56, CF.blk, 0.42, 0.03, cz, 6);
        cyl(g, 0.31, 0.31, 0.02, CF.dark, 0.42, 0.57, cz, 18); cyl(g, 0.3, 0.3, 0.03, CF.marble, 0.42, 0.59, cz, 18);
        cupSet(g, 0.36, 0.62, cz - 0.1, sd); if (sd % 2) { cyl(g, 0.03, 0.035, 0.12, 0x9fc7c0, 0.5, 0.62, cz + 0.12, 8); ball(g, 0.035, 0xff8fb1, 0.5, 0.78, cz + 0.12); } else box(g, 0.16, 0.03, 0.22, 0x2f5d73, 0.48, 0.62, cz + 0.1);
        return true;
      case 'cstair': { // cầu thang chữ L: vế 1 dọc tường trái đi lên phía sau (gồm 2 ô chân thang), chiếu nghỉ góc, vế 2 dọc tường sau đi sang phải
        const N = 12, RS = 2.9 / N, steps = [];
        for (let i = 0; i < 4; i++) steps.push([0, 4 - 0.5 * (i + 1), 2, 0.5]);         // vế 1 (2 ô chân thang ở hàng 3-4)
        steps.push([0, 1, 2, 1], [0, 0, 2, 1]);                                            // chiếu nghỉ góc
        for (let i = 0; i < 6; i++) steps.push([2 + 0.5 * i, 0, 0.5, 2]);                   // vế 2 dọc tường sau
        steps.forEach(([x, z, sw, sdp], i) => {
          const hh = (i + 1) * RS;
          box(g, sw - 0.02, hh - 0.04, sdp - 0.02, 0xe9e4dc, x + sw / 2, 0, z + sdp / 2);
          box(g, sw + 0.02, 0.045, sdp + 0.03, CF.oak, x + sw / 2, hh - 0.045, z + sdp / 2);
        });
        const rail = (a, b) => { beam(g, [a[0], a[1] + 0.92, a[2]], [b[0], b[1] + 0.92, b[2]], 0.05, 0.05, CF.blk); beam(g, [a[0], a[1] - 0.12, a[2]], [b[0], b[1] - 0.12, b[2]], 0.04, 0.22, 0x55555c); };
        for (let i = 0; i < 4; i++) box(g, 0.025, 0.92, 0.025, CF.blk, 1.97, (i + 1) * RS, 4 - 0.5 * i - 0.25);
        rail([1.97, RS, 4], [1.97, 4 * RS, 2]);
        for (let i = 0; i < 6; i++) box(g, 0.025, 0.92, 0.025, CF.blk, 2.25 + 0.5 * i, (i + 7) * RS, 1.97);
        rail([2, 6 * RS, 1.97], [5, 12 * RS, 1.97]);
        box(g, 0.5, 0.32, 0.03, CF.cream, 3.3, 0.7, 2.0); box(g, 0.44, 0.26, 0.02, 0x9fc7c0, 3.3, 0.73, 2.02); // tranh nhỏ dưới gầm thang
        return true;
      }
      case 'stairs': // chân cầu thang chữ L đã vẽ trong 'cstair'
        if (upFlag !== false && r.furn.some(f => f[0] === 'cstair')) return true;
        if (upFlag === false) { // giếng thang đi xuống: lỗ sàn + lan can sắt
          box(g, w - 0.05, 0.02, h - 0.05, 0x1d1714, cx, 0.005, cz);
          for (let i = 0; i < 5; i++) box(g, w - 0.4, 0.04, 0.16, CF.oak, cx, 0.02, 0.3 + i * 0.36);
          for (const z of [h - 0.03]) { box(g, w, 0.05, 0.05, CF.blk, cx, 0.92, z); for (let x = 0.05; x < w; x += 0.25) box(g, 0.02, 0.92, 0.02, CF.blk, x, 0, z); }
          box(g, 0.05, 0.05, h, CF.blk, w - 0.03, 0.92, cz); for (let z = 0.05; z < h; z += 0.25) box(g, 0.02, 0.92, 0.02, CF.blk, w - 0.03, 0, z);
          return true;
        }
        return false;
      case 'vach': { // vách ngăn gỗ nan
        if (w >= h) {
          box(g, w, 0.07, 0.1, CF.wal, cx, 0, cz); box(g, w, 0.06, 0.1, CF.wal, cx, 2.34, cz);
          for (let x = 0.07; x < w; x += 0.13) box(g, 0.06, 2.27, 0.06, CF.oak, x, 0.07, cz);
          box(g, 0.08, 2.4, 0.12, CF.dark, 0.04, 0, cz); box(g, 0.08, 2.4, 0.12, CF.dark, w - 0.04, 0, cz);
        } else {
          box(g, 0.1, 0.07, h, CF.wal, cx, 0, cz); box(g, 0.1, 0.06, h, CF.wal, cx, 2.34, cz);
          for (let z = 0.07; z < h; z += 0.13) box(g, 0.06, 2.27, 0.06, CF.oak, cx, 0.07, z);
        }
        return true;
      }
      case 'fridge': { // tủ mát cửa kính (tường phải, mở về phía lối đi)
        box(g, 0.74, 1.95, h - 0.1, 0xdfe3e8, 0.6, 0, cz); box(g, 0.02, 1.6, h - 0.35, 0x223039, 0.235, 0.2, cz, true);
        for (let s = 0; s < 4; s++) {
          const y = 0.3 + s * 0.42; box(g, 0.3, 0.02, h - 0.4, 0xe8f6ff, 0.4, y, cz, true);
          for (let z = 0.35; z < h - 0.25; z += 0.13) { const c = [0xf5f5f5, 0xff9f43, 0x7bd389, 0xffd23f, 0xe85d75][(Math.floor(z * 8) + s) % 5]; cyl(g, 0.035, 0.035, 0.2, c, 0.32, y + 0.02, z, 8); cyl(g, 0.015, 0.02, 0.05, c, 0.32, y + 0.22, z, 6); }
        }
        glassBox(g, 0.02, 1.62, h - 0.3, 0.215, 0.19, cz);
        box(g, 0.03, 0.55, 0.03, CF.steel, 0.19, 0.75, 0.3); box(g, 0.02, 0.16, h - 0.3, 0xffd9a0, 0.225, 1.8, cz, true);
        rglow(g, 0.1, 1.0, cz, 1.6, 0xcfeaff, 0.22);
        return true;
      }
      case 'backbar': { // quầy sau sát tường phải: tủ gỗ óc chó, mặt đá, kệ treo + bảng menu lớn
        box(g, 0.62, 0.88, h - 0.04, CF.wal, 0.66, 0, cz); box(g, 0.66, 0.05, h, CF.marble, 0.66, 0.88, cz);
        for (let z = 0.5; z < h; z += 0.5) box(g, 0.02, 0.72, 0.02, CF.dark, 0.345, 0.08, z);
        for (let z = 0.25; z < h; z += 0.5) box(g, 0.02, 0.03, 0.12, 0xb08d57, 0.345, 0.66, z);
        box(g, 0.02, 0.62, h, 0xece6dc, 0.975, 0.93, cz); // ốp gạch thẻ trắng
        for (let y = 1.0; y < 1.55; y += 0.1) box(g, 0.005, 0.006, h, 0xcfc6b8, 0.963, y, cz);
        // trên mặt quầy: máy xay sinh tố, syrup, hũ hạt, bồn rửa
        cyl(g, 0.08, 0.09, 0.14, CF.blk, 0.66, 0.93, 0.5, 10); cyl(g, 0.07, 0.05, 0.26, 0xd6eef7, 0.66, 1.07, 0.5, 10);
        for (let i = 0; i < 6; i++) { const c = [0xa3161d, 0xc8874a, 0x7bd389, 0xffd23f, 0x6b3a7a, 0xff9f43][i]; cyl(g, 0.035, 0.035, 0.22, c, 0.8, 0.93, 1.0 + i * 0.1, 8); cyl(g, 0.012, 0.012, 0.06, CF.blk, 0.8, 1.15, 1.0 + i * 0.1, 5); }
        box(g, 0.4, 0.012, 0.6, 0x9aa1ad, 0.62, 0.93, 2.2); box(g, 0.36, 0.01, 0.54, 0x5f666f, 0.62, 0.935, 2.2); cyl(g, 0.015, 0.015, 0.3, CF.steel, 0.86, 0.93, 2.2, 6); box(g, 0.2, 0.02, 0.02, CF.steel, 0.76, 1.22, 2.2);
        for (let i = 0; i < 3; i++) { cyl(g, 0.07, 0.07, 0.2, 0xd6eef7, 0.62, 0.93, 3.0 + i * 0.22, 10); cyl(g, 0.065, 0.065, 0.14, [0x5a3a26, 0x3b2a20, 0x8a5a34][i], 0.62, 0.935, 3.0 + i * 0.22, 10); cyl(g, 0.072, 0.072, 0.03, CF.oak, 0.62, 1.13, 3.0 + i * 0.22, 10); }
        for (let i = 0; i < 3; i++) box(g, 0.14, 0.24, 0.12, [0xd8b98a, 0x3b2a20, 0xc8874a][i], 0.7, 0.93, h - 1.2 + i * 0.16);
        for (const y of [1.6, 2.0]) { // kệ gỗ treo tường
          box(g, 0.26, 0.04, h - 0.4, CF.oak, 0.85, y, cz);
          for (let z = 0.35; z < h - 0.3; z += 0.22 + R() * 0.12) {
            const k = Math.floor(R() * 4);
            if (k === 0) cyl(g, 0.05, 0.045, 0.08, CF.white, 0.86, y + 0.04, z, 10);
            else if (k === 1) { cyl(g, 0.055, 0.055, 0.17, 0xd6eef7, 0.86, y + 0.04, z, 10); cyl(g, 0.05, 0.05, 0.1, 0x5a3a26, 0.86, y + 0.045, z, 10); }
            else if (k === 2) { cyl(g, 0.05, 0.04, 0.08, CF.white, 0.86, y + 0.04, z, 8); ball(g, 0.07, CF.green2, 0.86, y + 0.17, z); }
            else box(g, 0.1, 0.18, 0.08, CF.caramel, 0.86, y + 0.04, z);
          }
        }
        texPlane(g, menuTex(), h - 0.5, (h - 0.5) / 4, 0.965, 2.65, cz, -Math.PI / 2);
        box(g, 0.04, (h - 0.5) / 4 + 0.08, h - 0.42, CF.dark, 0.985, 2.65 - (h - 0.5) / 8 - 0.04, cz);
        rglow(g, 0.6, 2.7, cz, 2.6, 0xffd9a0, 0.25);
        return true;
      }
      case 'pastry': { // tủ bánh kính ở đầu quầy, nhìn ra phía cửa
        box(g, w - 0.04, 0.8, 0.86, CF.wal, cx, 0, 0.5); for (let x = 0.1; x < w; x += 0.15) box(g, 0.06, 0.72, 0.02, CF.oak, x, 0.04, 0.935);
        box(g, w, 0.05, 0.9, CF.marble, cx, 0.8, 0.5);
        glassBox(g, w - 0.1, 0.46, 0.74, cx, 0.85, 0.5); box(g, w - 0.12, 0.02, 0.7, 0xfff4dd, cx, 1.06, 0.5, true); box(g, w - 0.1, 0.015, 0.7, 0xffe2a8, cx, 1.3, 0.5, true);
        for (let i = 0; i < 5; i++) { // bánh tầng dưới
          const x = 0.25 + i * (w - 0.5) / 4; cyl(g, 0.11, 0.11, 0.012, CF.white, x, 0.86, 0.5, 12);
          if (i % 3 === 0) { const c = ball(g, 0.07, 0xe6a45a, x, 0.92, 0.5); c.scale.set(1.5, 0.7, 0.8); }
          else if (i % 3 === 1) { cyl(g, 0.08, 0.08, 0.07, 0xfff3d6, x, 0.872, 0.5, 12); cyl(g, 0.08, 0.08, 0.015, 0x7a4a2a, x, 0.94, 0.5, 12); }
          else { box(g, 0.14, 0.08, 0.1, 0xe7cfa9, x, 0.872, 0.5); box(g, 0.14, 0.02, 0.1, 0x5a3a26, x, 0.95, 0.5); }
        }
        for (let i = 0; i < 8; i++) cyl(g, 0.035, 0.035, 0.03, [0xff9fbf, 0x9fe0c0, 0xffd23f, 0xb79cf2][i % 4], 0.2 + i * (w - 0.4) / 7, 1.08, 0.45, 10); // macaron tầng trên
        return true;
      }
      case 'altar': { // bàn thờ Thần Tài - Thổ Địa sát tường phải, quay ra lối đi
        box(g, 0.56, 0.72, 1.2, CF.red, 0.7, 0, cz); box(g, 0.58, 0.04, 1.24, CF.gold, 0.7, 0.72, cz); box(g, 0.02, 0.5, 1.0, CF.gold, 0.415, 0.12, cz); box(g, 0.02, 0.46, 0.96, 0x8a1016, 0.41, 0.14, cz);
        box(g, 0.06, 0.72, 1.2, 0x8a1016, 0.95, 0.76, cz); box(g, 0.02, 0.56, 1.0, CF.gold, 0.915, 0.84, cz); box(g, 0.66, 0.06, 1.34, 0x7a0e14, 0.7, 1.48, cz);
        for (const dz of [-0.22, 0.22]) { cyl(g, 0.07, 0.09, 0.2, CF.gold, 0.8, 0.76, cz + dz, 10); ball(g, 0.06, CF.gold, 0.8, 1.02, cz + dz); }
        cyl(g, 0.07, 0.06, 0.08, 0xb08d57, 0.55, 0.76, cz, 10); for (let i = -1; i <= 1; i++) { box(g, 0.008, 0.22, 0.008, 0xc0262d, 0.55, 0.84, cz + i * 0.025); bulb(g, 0.008, 0xff7a2a, 0.55, 1.06, cz + i * 0.025); }
        cyl(g, 0.12, 0.09, 0.025, CF.white, 0.55, 0.76, cz + 0.38, 12); [[0xff9f43, 0, 0], [0xffd23f, 0.06, 0.04], [0x7bd389, -0.05, 0.05], [0xc0262d, 0.02, -0.06]].forEach(([c, a, b]) => ball(g, 0.05, c, 0.55 + a, 0.83, cz + 0.38 + b));
        for (const dz of [-0.5, 0.5]) { cyl(g, 0.035, 0.035, 0.12, 0xff3b30, 0.6, 0.76, cz + dz, 8); bulb(g, 0.03, 0xffb08a, 0.6, 0.91, cz + dz); }
        rglow(g, 0.45, 0.95, cz, 1.4, 0xff4a3a, 0.45);
        return true;
      }
      case 'menuboard': { // bảng menu chữ A đứng gần cửa
        const s = new THREE.Group(); s.position.set(cx, 0, cz); s.rotation.y = -0.9; g.add(s);
        for (const sgn of [-1, 1]) { // hai tấm chân rộng, đầu chụm lại
          const p = new THREE.Group(); p.position.set(0, 0, sgn * 0.13); p.rotation.x = -sgn * 0.11; s.add(p);
          box(p, 0.62, 1.15, 0.04, CF.oak, 0, 0, 0);
          texPlane(p, aFrameTex(), 0.54, 0.81, 0, 0.62, sgn * 0.022, sgn > 0 ? 0 : Math.PI);
        }
        return true;
      }
      case 'plant': leafPlant(g, cx, cz, 1.1, sd); return true;
      case 'sqtable': case 'sqtable1': { // bàn vuông kê sát sofa + ghế mây phía lối đi
        box(g, 0.86, 0.05, Math.min(h, 2) - 0.36, CF.oak, 0.5, 0.72, cz);
        for (const [a, b] of [[0.14, 0.26], [0.86, 0.26], [0.14, h - 0.26], [0.86, h - 0.26]]) box(g, 0.04, 0.72, 0.04, CF.blk, a, 0, b);
        cupSet(g, 0.62, 0.77, cz - 0.3, sd); cupSet(g, 0.62, 0.77, cz + 0.3, sd + 1);
        if (sd % 3 === 0) { box(g, 0.26, 0.012, 0.34, 0x9aa1ad, 0.35, 0.77, cz); box(g, 0.012, 0.2, 0.34, 0x9aa1ad, 0.22, 0.782, cz); } else { cyl(g, 0.04, 0.05, 0.1, CF.cream, 0.4, 0.77, cz, 8); bulb(g, 0.02, 0xffc46b, 0.4, 0.89, cz); }
        if (kind === 'sqtable') { tubChair(g, 1.45, cz - 0.5, -Math.PI / 2); tubChair(g, 1.45, cz + 0.5, -Math.PI / 2); } else tubChair(g, 1.45, cz, -Math.PI / 2);
        pendant(g, 0.5, cz, 2.2);
        return true;
      }
      case 'ltable': { // bàn dài nhóm 4 ghế, đèn thả phía trên
        box(g, 1.8, 0.06, 0.95, CF.oak, 1, 0.74, 1.5);
        for (const x of [0.25, 1.75]) { box(g, 0.05, 0.74, 0.7, CF.blk, x, 0, 1.5); box(g, 0.05, 0.05, 0.8, CF.blk, x, 0, 1.5); }
        for (const x of [0.5, 1.5]) { woodChair(g, x, 0.45, 0); woodChair(g, x, 2.55, Math.PI); cupSet(g, x, 0.8, 1.2, sd + x * 2); cupSet(g, x + 0.12, 0.8, 1.8, sd + x * 3 + 1); }
        if (sd % 2) { box(g, 0.3, 0.012, 0.22, 0x9aa1ad, 1.0, 0.8, 1.3); box(g, 0.3, 0.2, 0.012, 0x9aa1ad, 1.0, 0.81, 1.19); box(g, 0.26, 0.16, 0.005, 0x9fe0c0, 1.0, 0.83, 1.2, true); }
        else for (let i = 0; i < 3; i++) box(g, 0.2, 0.03, 0.26, [0xc0262d, 0x2f5d73, 0xf5ede3][i], 1.0, 0.8 + i * 0.03, 1.7);
        leafPlant(g, 1.0, 1.55, 0.35, sd);
        pendant(g, 0.6, 1.5, 2.15); pendant(g, 1.4, 1.5, 2.15);
        return true;
      }
      case 'glass': // vách kính khung sắt đen ngăn ban công
        glassBox(g, w - 0.06, 2.95, 0.02, cx, 0.03, cz);
        box(g, w, 0.05, 0.07, CF.blk, cx, 0, cz); box(g, w, 0.05, 0.07, CF.blk, cx, 2.3, cz); box(g, w, 0.05, 0.07, CF.blk, cx, 2.97, cz);
        for (let x = 0; x <= w + 0.01; x += 1) box(g, 0.05, 3.0, 0.07, CF.blk, Math.min(w - 0.025, Math.max(0.025, x)), 0, cz);
        return true;
      case 'balstools': // 5 ghế mây ngoài ban công, quay ra bàn bar lan can
        for (let i = 0; i < 5; i++) {
          const x = (i + 0.5) * w / 5, z = 0.5;
          cyl(g, 0.17, 0.2, 0.03, CF.blk, x, 0, z, 12); cyl(g, 0.03, 0.03, 0.6, CF.blk, x, 0.03, z, 6); ring(g, 0.16, 0.012, CF.blk, x, 0.25, z);
          cyl(g, 0.24, 0.22, 0.1, CF.rattan, x, 0.62, z, 14); cyl(g, 0.22, 0.22, 0.03, CF.cream, x, 0.72, z, 14);
          box(g, 0.42, 0.3, 0.05, CF.rattan, x, 0.75, z - 0.22);
        }
        return true;
      case 'ledge': { // bồn cây + bàn bar tựa lan can kính + dây đèn tròn
        box(g, w, 0.5, 0.36, 0x8d8f92, cx, 0, 0.78); box(g, w - 0.04, 0.03, 0.3, 0x3a2a20, cx, 0.49, 0.78);
        for (let x = 0.25; x < w; x += 0.5) { const b = ball(g, 0.2 + R() * 0.06, (x * 2) % 2 ? CF.green : CF.green2, x, 0.62, 0.78); b.scale.set(1, 0.75, 0.9); if (R() < 0.4) ball(g, 0.04, [0xff8fb1, 0xffd23f, 0xffffff][Math.floor(R() * 3)], x + 0.08, 0.78, 0.7); }
        box(g, w, 0.05, 0.36, CF.oak, cx, 1.0, 0.36); for (let x = 0.3; x < w; x += 1.6) box(g, 0.04, 1.0, 0.04, CF.blk, x, 0, 0.5);
        for (let i = 0; i < 5; i++) cupSet(g, (i + 0.5) * w / 5, 1.05, 0.32, sd + i);
        glassBox(g, w, 1.05, 0.02, cx, 0.5, 0.98); box(g, w, 0.05, 0.06, CF.blk, cx, 1.55, 0.98);
        for (let x = 0; x <= w; x += 2) box(g, 0.05, 1.6, 0.05, CF.blk, Math.min(w - 0.03, Math.max(0.03, x)), 0, 0.98);
        const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push([t * w, 2.75 - Math.abs(Math.sin(t * Math.PI * 2)) * 0.3, 0.9]); } // 2 đoạn dây võng
        for (let i = 0; i < pts.length; i++) { if (i) beam(g, pts[i - 1], pts[i], 0.01, 0.01, CF.blk); if (i % 2) { bulb(g, 0.045, CF.warm, pts[i][0], pts[i][1] - 0.06, 0.9); if (i % 4 === 1) rglow(g, pts[i][0], pts[i][1] - 0.1, 0.9, 0.9, 0xffc878, 0.45); } }
        return true;
      }
    }
    return false;
  }
  // Gộp mọi khối đặc không texture trong nhóm thành 1-2 lưới dùng màu theo đỉnh (giảm hàng trăm lệnh vẽ còn vài lệnh)
  function mergeStatic(root) {
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = v3();
    const sets = { lam: [], basic: [] };
    root.traverse(o => {
      if (!o.isMesh || !o.visible || Array.isArray(o.material)) return;
      const m = o.material; if (m.map || m.transparent || m.vertexColors || m.side !== THREE.FrontSide) return;
      if (m.isMeshBasicMaterial) sets.basic.push(o); else if (m.isMeshLambertMaterial && m.emissive.getHex() === 0) sets.lam.push(o);
    });
    for (const k in sets) {
      const list = sets[k]; if (list.length < 2) continue;
      let nv = 0, ni = 0;
      for (const o of list) { const gm = o.geometry; nv += gm.attributes.position.count; ni += gm.index ? gm.index.count : gm.attributes.position.count; }
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let vo = 0, io = 0;
      for (const o of list) {
        const gm = o.geometry, P = gm.attributes.position, Nn = gm.attributes.normal, c = o.material.color;
        M.multiplyMatrices(inv, o.matrixWorld); N.getNormalMatrix(M);
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(M); pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
          v.fromBufferAttribute(Nn, i).applyMatrix3(N).normalize(); nor[(vo + i) * 3] = v.x; nor[(vo + i) * 3 + 1] = v.y; nor[(vo + i) * 3 + 2] = v.z;
          col[(vo + i) * 3] = c.r; col[(vo + i) * 3 + 1] = c.g; col[(vo + i) * 3 + 2] = c.b;
        }
        if (gm.index) { const I = gm.index.array; for (let i = 0; i < I.length; i++) idx[io + i] = I[i] + vo; io += I.length; }
        else { for (let i = 0; i < P.count; i++) idx[io + i] = vo + i; io += P.count; }
        vo += P.count;
        o.parent.remove(o); gm.dispose(); o.material.dispose();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere();
      const mm = k === 'basic' ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true });
      root.add(new THREE.Mesh(geo, mm));
    }
  }
  function ceilTex() {
    return TEX.ceil || (TEX.ceil = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#efe6da'; c.fillRect(0, 0, w, h); c.fillStyle = '#8a6248'; c.fillRect(0, 0, w, 22); c.fillStyle = 'rgba(90,60,40,.18)'; c.fillRect(0, 22, w, 6);
      c.fillStyle = 'rgba(120,90,60,.12)'; for (let x = 0; x < w; x += 32) c.fillRect(x, 28, 2, h - 28);
    }, [1, 1]));
  }
  function streetTex() { // cảnh phố nhìn qua cửa kính (vẽ một lần)
    return TEX.street || (TEX.street = canvasTex(1024, 512, (c, w, h) => {
      const sky = c.createLinearGradient(0, 0, 0, h * 0.6); sky.addColorStop(0, '#8fd3ff'); sky.addColorStop(1, '#e6f6ff'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
      const R = rng(448);
      for (let x = -20; x < w; x += 90 + R() * 70) { // dãy nhà phố đối diện
        const bw = 80 + R() * 80, bh = 140 + R() * 150, by = h * 0.68 - bh; c.fillStyle = ['#f3d9b1', '#cfe3d4', '#f6c9c3', '#d9d2f0', '#fbe7a1'][Math.floor(R() * 5)]; c.fillRect(x, by, bw, bh);
        c.fillStyle = 'rgba(40,40,60,.25)'; c.fillRect(x, by, bw, 8);
        for (let wy = by + 22; wy < h * 0.6; wy += 38) for (let wx = x + 12; wx < x + bw - 20; wx += 30) { c.fillStyle = R() < 0.3 ? '#ffe2a8' : '#9fc7d8'; c.fillRect(wx, wy, 16, 20); }
        c.fillStyle = ['#c0262d', '#2f5d73', '#3d6a4f'][Math.floor(R() * 3)]; c.fillRect(x + 4, h * 0.6, bw - 8, 10); // mái hiên
      }
      c.fillStyle = '#8d8f92'; c.fillRect(0, h * 0.68, w, h * 0.06); c.fillStyle = '#4a4a55'; c.fillRect(0, h * 0.74, w, h); // vỉa hè, mặt đường
      c.fillStyle = '#e8e8e8'; for (let x = 10; x < w; x += 90) c.fillRect(x, h * 0.86, 46, 6);
      for (let i = 0; i < 5; i++) { const tx = 60 + i * 220 + R() * 60; c.fillStyle = '#6b4a36'; c.fillRect(tx, h * 0.45, 10, h * 0.25); c.fillStyle = i % 2 ? '#4f9a55' : '#6cbf6a'; c.beginPath(); c.arc(tx + 5, h * 0.42, 52, 0, 7); c.fill(); }
      for (let i = 0; i < 3; i++) { const mx = 120 + i * 330 + R() * 80, my = h * 0.8; c.fillStyle = ['#c0262d', '#2f5d73', '#26262b'][i]; c.fillRect(mx, my - 26, 70, 22); c.fillStyle = '#1d1d22'; c.beginPath(); c.arc(mx + 8, my, 13, 0, 7); c.arc(mx + 62, my, 13, 0, 7); c.fill(); }
    }));
  }
  const backdrops = [];
  function cafeShell(g, r) { // phần vỏ riêng của Cafe 448: tường gạch trần, bảng neon, cửa kính, ban công
    const X = r.x0, Z = r.y0, up = (r.floor || 1) > 1;
    // trần (mặt quay xuống: từ camera trên cao bị loại mặt sau nên không che phòng; chỉ thấy khi ở góc nhìn thứ nhất)
    const ct = ceilTex().clone(); ct.needsUpdate = true; ct.repeat.set((r.w - 2) / 2, (r.h - 2) / 2);
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(r.w - 2, r.h - 2), new THREE.MeshLambertMaterial({ map: ct })); ce.rotation.x = Math.PI / 2; ce.position.set(X + r.w / 2, 3.2, Z + r.h / 2); g.add(ce);
    // cảnh phố ngoài mặt tiền (chỉ thấy từ trong nhìn ra)
    const bd = texPlane(g, streetTex(), r.w + 10, 6.4, X + r.w / 2, up ? 0.4 : 2.1, Z + r.h + 2.5, Math.PI); backdrops.push(bd);
    const bt = brickTex().clone(); bt.needsUpdate = true; bt.repeat.set((r.h - 2) / 2, 1.6);
    texPlane(g, bt, r.h - 2, 3.2, X + 1.004, 1.6, Z + r.h / 2, Math.PI / 2);
    box(g, 0.05, 0.12, r.h - 2, CF.dark, X + 1.02, 0, Z + r.h / 2); box(g, 0.05, 0.12, r.h - 2, 0xd9cfc2, X + r.w - 1.02, 0, Z + r.h / 2); // phào chân tường
    const v = r.furn.find(f => f[0] === 'vach' && f[3] >= f[4]);
    if (v) { const sx = X + v[1] + v[3] / 2, sz = Z + v[2] + 0.56, txt = up ? 'chill · 448' : 'Cafe 448', col = up ? '#7fe3ff' : '#ffb36b'; texPlane(g, neonTex(txt, col), 2.1, 0.66, sx, 1.75, sz, 0, true); rglow(g, sx, 1.75, sz + 0.25, 3.2, up ? 0x7fe3ff : 0xffb36b, 0.35); }
    if (r.floor === 1) { // mặt tiền kính tầng 1 + thảm cửa
      const fz = Z + r.h - 0.75, [mx] = r.mat;
      for (let x = 1; x < r.w - 1; x++) if (X + x !== mx) { glassBox(g, 0.98, 2.7, 0.03, X + x + 0.5, 0.3, fz); box(g, 0.04, 3.0, 0.05, CF.blk, X + x, 0, fz); }
      box(g, r.w - 2, 0.05, 0.06, CF.blk, X + r.w / 2, 2.4, fz); box(g, r.w - 2, 0.05, 0.06, CF.blk, X + r.w / 2, 2.97, fz); box(g, 0.04, 3.0, 0.05, CF.blk, X + r.w - 1, 0, fz);
      glassBox(g, 0.98, 0.55, 0.03, mx + 0.5, 2.43, fz);
    }
    if (up && r.furn.some(f => f[0] === 'ledge')) {
      const gz = r.furn.find(f => f[0] === 'glass')[2];
      const tt = tileTex().clone(); tt.needsUpdate = true; tt.repeat.set((r.w - 2) / 2, (r.h - 2 - gz) / 2);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(r.w - 2, r.h - 2 - gz), new THREE.MeshLambertMaterial({ map: tt })); fl.rotation.x = -Math.PI / 2; fl.position.set(X + r.w / 2, 0.006, Z + gz + 1 + (r.h - 2 - gz) / 2); g.add(fl);
      const gl = r.furn.filter(f => f[0] === 'glass').sort((a, b) => a[1] - b[1]);
      if (gl.length === 2) { // cửa lùa giữa hai tấm kính: thanh ray + ô kính phía trên + cánh lùa đang mở
        const x1 = X + gl[0][1] + gl[0][3], x2 = X + gl[1][1], zc = Z + gz + 0.5;
        box(g, x2 - x1, 0.06, 0.08, CF.blk, (x1 + x2) / 2, 2.3, zc); glassBox(g, x2 - x1, 0.66, 0.02, (x1 + x2) / 2, 2.33, zc);
        glassBox(g, 0.96, 2.2, 0.02, x2 + 0.5, 0.05, zc + 0.1); for (const dx of [0.02, 0.98]) box(g, 0.04, 2.25, 0.05, CF.blk, x2 + dx, 0.03, zc + 0.1); box(g, 1, 0.05, 0.05, CF.blk, x2 + 0.5, 2.25, zc + 0.1);
      }
      texPlane(g, galleryTex(), 6.4, 1.0, X + r.w - 1.006, 1.9, Z + 8.2, -Math.PI / 2, true);
    }
  }
  function furn3d(kind, w, h, r, upFlag, fx = 0, fy = 0) {
    const g = new THREE.Group(), cx = w / 2, cz = h / 2, cafe = r.theme === 'cafe';
    const WOOD = 0xb9824f, DWOOD = 0x6b4a36;
    if (cafe && cafeFurn3d(g, kind, w, h, r, upFlag, fx, fy)) return g;
    switch (kind) {
      case 'bar': { // quầy bar nan trắng, mặt đá/gỗ
        box(g, w - 0.06, 1.0, h - 0.1, 0xf6f3ee, cx, 0, cz);
        const n = Math.round(Math.max(w, h) / 0.2);
        for (let i = 0; i < n; i++) { const a = (i + 0.5) / n; if (w >= h) box(g, 0.04, 0.95, 0.03, 0xd9d3c8, a * w, 0.02, h - 0.02); else box(g, 0.03, 0.95, 0.04, 0xd9d3c8, w - 0.02, 0.02, a * h); }
        box(g, w + 0.06, 0.08, h + 0.04, 0x4a3326, cx, 1.0, cz);
        if (w >= 3) { box(g, 0.6, 0.35, 0.4, 0x8a8f99, 1.2, 1.08, cz); cyl(g, 0.07, 0.07, 0.3, 0xcfd3da, 1.2, 1.43, cz); box(g, 0.25, 0.14, 0.25, 0xffffff, w - 0.8, 1.08, cz); } // máy espresso, ly
        break;
      }
      case 'tvcab': { // kệ gỗ thấp + TV treo tường
        box(g, w, 0.7, 0.5, 0x5a3b2a, cx, 0, 0.3); box(g, w - 0.1, 0.04, 0.54, 0x7a5239, cx, 0.7, 0.3);
        box(g, 1.7, 0.95, 0.06, 0x111114, cx, 1.0, 0.07); box(g, 1.58, 0.82, 0.02, 0x2a4a78, cx, 1.07, 0.11, true);
        box(g, 0.5, 0.18, 0.2, 0x333338, cx - 0.9, 0.74, 0.3); ball(g, 0.14, 0x4aa844, cx + 1.0, 0.95, 0.3); break;
      }
      case 'wc': { // WC thụt vào: khung tường + cửa kính mờ
        box(g, w, 2.7, h, 0xe9e1d4, cx, 0, cz);
        box(g, 0.9, 2.0, 0.08, 0xcfe8f2, w / 2, 0, h + 0.03); box(g, 1.0, 0.06, 0.1, 0x555a63, w / 2, 2.0, h + 0.03); box(g, 0.05, 0.25, 0.1, 0x555a63, w / 2 + 0.32, 0.9, h + 0.07);
        box(g, 0.35, 0.18, 0.02, 0x2d2d33, w / 2, 2.1, h + 0.1); break;
      }
      case 'stairs': { // cầu thang gỗ 2×2, bậc cao dần về phía trong cùng
        const up = upFlag !== false;
        if (up) { for (let i = 0; i < 9; i++) box(g, w - 0.05, (i + 1) * 0.28, h / 9, i % 2 ? 0xc79a62 : 0xd6a96f, cx, 0, h - (i + 0.5) * h / 9); box(g, 0.06, 1.0, h, 0x3a3a44, 0.02, (up ? 0 : 0), cz); box(g, 0.06, 1.0, h, 0x3a3a44, w - 0.02, 0, cz); }
        else { box(g, w - 0.05, 0.03, h - 0.05, 0x2a2420, cx, 0.01, cz); for (let i = 0; i < 4; i++) box(g, w - 0.3, 0.04, 0.12, 0x6b4a36, cx, 0.03, 0.25 + i * 0.4); box(g, w, 0.9, 0.06, 0x3a3a44, cx, 0, h - 0.03); }
        break;
      }
      case 'vach': { // vách ngăn gỗ nan
        box(g, 0.12, 2.3, h, DWOOD, cx, 0, cz); for (let i = 0; i < h * 4; i++) box(g, 0.18, 2.2, 0.06, 0xc59360, cx, 0.05, 0.1 + i * 0.25); break;
      }
      case 'carton': { // thùng carton xếp chồng
        const n = Math.max(1, Math.round(w * h));
        for (let i = 0; i < w * 2; i++) for (let j = 0; j < h * 2; j++) { const lv = 1 + ((i * 3 + j * 5) % 3 === 0 ? 1 : 0); for (let k = 0; k < lv; k++) box(g, 0.46, 0.4, 0.46, k % 2 ? 0xc9a066 : 0xd7b078, 0.25 + i * 0.5, k * 0.4, 0.25 + j * 0.5); }
        break;
      }
      case 'ctable': { // bàn cao tròn + ghế đẩu
        cyl(g, 0.4, 0.4, 0.06, 0xe9d4b6, cx, 1.0, cz, 16); cyl(g, 0.05, 0.05, 1.0, 0x333338, cx, 0, cz); cyl(g, 0.25, 0.25, 0.04, 0x333338, cx, 0, cz);
        for (const a of [0.5, 2.6, 4.7]) { const sx = cx + Math.cos(a) * 0.75, sz = cz + Math.sin(a) * 0.75; cyl(g, 0.17, 0.17, 0.06, 0x2d2d33, sx, 0.62, sz, 10); cyl(g, 0.03, 0.03, 0.62, 0x2d2d33, sx, 0, sz, 5); }
        break;
      }
      case 'csofa': { box(g, w, 0.45, h * 0.9, 0x7a4b2e, cx, 0, cz); box(g, w, 0.55, 0.25, 0x6b3f25, cx, 0.4, 0.2); box(g, 0.2, 0.7, h * 0.9, 0x6b3f25, 0.1, 0, cz); box(g, 0.2, 0.7, h * 0.9, 0x6b3f25, w - 0.1, 0, cz); break; }
      case 'sofa': { box(g, w, 0.45, h * 0.9, 0xd96b8a, cx, 0, cz); box(g, w, 0.55, 0.25, 0xc95a7a, cx, 0.4, 0.2); box(g, 0.2, 0.7, h * 0.9, 0xc95a7a, 0.1, 0, cz); box(g, 0.2, 0.7, h * 0.9, 0xc95a7a, w - 0.1, 0, cz); break; }
      case 'menuboard': { box(g, 0.9, 1.0, 0.08, 0x2b2b30, cx, 1.3, 0.1); box(g, 0.78, 0.86, 0.02, 0x3a4a3e, cx, 1.37, 0.15); for (let i = 0; i < 5; i++) box(g, 0.5 - (i % 2) * 0.15, 0.025, 0.01, 0xf0f0f0, cx - 0.05, 1.85 - i * 0.14, 0.17, true); break; }
      case 'pastry': { box(g, w - 0.1, 1.8, h - 0.15, 0xeef3f7, cx, 0, cz); const gl = box(g, w - 0.2, 1.5, 0.04, 0xbfe6ff, cx, 0.15, h - 0.08); gl.material = new THREE.MeshLambertMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.45 }); for (let i = 0; i < 3; i++) { box(g, w - 0.3, 0.03, h - 0.3, 0xffffff, cx, 0.35 + i * 0.45, cz); ball(g, 0.1, 0xe6a45a, cx - 0.15, 0.5 + i * 0.45, cz); ball(g, 0.1, 0xf3d7a0, cx + 0.15, 0.5 + i * 0.45, cz); } break; }
      case 'beans': { box(g, w, 1.9, 0.35, DWOOD, cx, 0, 0.25); for (let i = 0; i < 3; i++) { box(g, w - 0.1, 0.04, 0.4, 0x8a5e3d, cx, 0.5 + i * 0.5, 0.25); for (let k = 0; k < w * 3; k++) box(g, 0.22, 0.34, 0.12, [0xb07a4a, 0x3d6a4f, 0xc9503a][(k + i) % 3], 0.2 + k * 0.28, 0.54 + i * 0.5, 0.3); } break; }
      case 'plant': { cyl(g, 0.22, 0.17, 0.35, 0xc97a52, cx, 0, cz, 8); ball(g, 0.3, 0x3fae5c, cx, 0.7, cz); ball(g, 0.22, 0x58c46a, cx + 0.12, 0.95, cz - 0.05); ball(g, 0.2, 0x4aa844, cx - 0.12, 0.9, cz + 0.08); break; }
      case 'bed': { box(g, w, 0.4, h, WOOD, cx, 0, cz); box(g, w - 0.1, 0.22, h - 0.1, 0xffffff, cx, 0.4, cz); box(g, w - 0.08, 0.1, h * 0.6, 0xff9fbf, cx, 0.5, h * 0.62); box(g, Math.min(0.8, w - 0.2), 0.12, 0.35, 0xfff0f5, cx, 0.6, 0.3); break; }
      case 'table': case 'desk': case 'coffeetable': { const hh = kind === 'coffeetable' ? 0.45 : 0.78; box(g, w - 0.05, 0.07, h - 0.05, kind === 'desk' ? 0x7a5239 : WOOD, cx, hh, cz); for (const [a, b] of [[0.1, 0.1], [w - 0.1, 0.1], [0.1, h - 0.1], [w - 0.1, h - 0.1]]) box(g, 0.08, hh, 0.08, DWOOD, a, 0, b); if (kind === 'table') { cyl(g, 0.12, 0.1, 0.12, 0xffffff, cx, hh + 0.07, cz, 8); } break; }
      case 'shelf': case 'rack': case 'books': case 'potions': { box(g, w, 1.9, 0.4, kind === 'books' ? 0x6b4a36 : WOOD, cx, 0, 0.25); for (let i = 0; i < 4; i++) { box(g, w - 0.1, 0.04, 0.42, DWOOD, cx, 0.35 + i * 0.45, 0.25); for (let k = 0; k < w * 3; k++) box(g, 0.14, 0.3, 0.2, kind === 'potions' ? [0x7ad7ff, 0xff8fb1, 0xb28cff][(k + i) % 3] : [0xd9534f, 0x4f8ad9, 0x5cb85c, 0xf0ad4e][(k * 3 + i) % 4], 0.15 + k * 0.33, 0.4 + i * 0.45, 0.3); } break; }
      case 'counter': case 'reception': box(g, w, 1.0, h * 0.8, WOOD, cx, 0, cz); box(g, w + 0.06, 0.07, h * 0.8 + 0.06, 0xe9d4b6, cx, 1.0, cz); if (kind === 'reception') cyl(g, 0.12, 0.12, 0.1, 0xffd84d, 1, 1.07, cz, 8); break;
      case 'barrel': cyl(g, 0.38, 0.34, 0.8, 0x9a6a3a, cx, 0, cz, 10); box(g, 0.8, 0.05, 0.8, 0x6b4a36, cx, 0.4, cz).visible = false; break;
      case 'furnace': box(g, w, 1.6, h, 0x4a4650, cx, 0, cz); box(g, w - 0.5, 0.6, 0.1, 0xff7a2a, cx, 0.3, h - 0.02, true); break;
      case 'anvil': box(g, 0.7, 0.5, 0.5, 0x3a3a44, cx, 0, cz); box(g, 0.9, 0.2, 0.4, 0x4a4a54, cx, 0.5, cz); break;
      case 'wardrobe': box(g, w, 2.0, h * 0.7, WOOD, cx, 0, cz); box(g, 0.04, 1.6, 0.05, DWOOD, cx, 0.2, h * 0.65); break;
      case 'fireplace': box(g, w, 1.6, 0.5, 0x9a8f9f, cx, 0, 0.3); box(g, w - 0.8, 0.8, 0.1, 0x222222, cx, 0.2, 0.55); box(g, 0.5, 0.4, 0.05, 0xff7a2a, cx, 0.25, 0.58, true); break;
      case 'dummy': cyl(g, 0.05, 0.05, 1.2, 0x6b4a36, cx, 0, cz, 6); box(g, 0.5, 0.7, 0.3, 0xffb3c9, cx, 0.9, cz); ball(g, 0.15, 0xf6d2b0, cx, 1.75, cz); break;
      case 'coatrack': cyl(g, 0.04, 0.04, 1.8, 0x6b4a36, cx, 0, cz, 6); box(g, 0.4, 0.5, 0.1, 0xc9503a, cx, 1.2, cz); break;
      case 'clock': box(g, 0.5, 1.9, 0.35, 0x6b4a36, cx, 0, cz); ball(g, 0.18, 0xffffff, cx, 1.5, cz + 0.18); break;
      case 'nightstand': box(g, 0.6, 0.55, 0.5, WOOD, cx, 0, cz); ball(g, 0.12, 0xfff1b0, cx, 0.7, cz); break;
      case 'screen': box(g, w, 1.7, 0.08, 0xf8d6e2, cx, 0, cz); box(g, w - 0.2, 1.4, 0.1, 0xffb3c9, cx, 0.15, cz); break;
      case 'suitcase': box(g, 0.7, 0.5, 0.35, 0xc9503a, cx, 0, cz); box(g, 0.1, 0.1, 0.38, 0xffd84d, cx, 0.5, cz); break;
      default: box(g, w - 0.1, 0.9, h - 0.1, WOOD, cx, 0, cz);
    }
    return g;
  }
  function buildRoom(r, ri) {
    const g = new THREE.Group(), ci = Math.floor((r.x0 - 1000) / 60), cafe = r.theme === 'cafe';
    const wallC = cafe ? 0xf4ebdf : (ROOM_WALL[ci % 8]), floorC = cafe ? 0xddbb8c : (ROOM_FLOOR[ci % 8]);
    const ft = cafe ? cafeFloorTex(r) : canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#' + floorC.toString(16).padStart(6, '0'); c.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) { c.fillStyle = `rgba(120,80,40,${0.05 + (i % 3) * 0.03})`; c.fillRect(0, i * 32, w, 32); c.fillStyle = 'rgba(90,55,30,0.35)'; c.fillRect(0, i * 32, w, 2); c.fillRect(((i * 97) % 256), i * 32, 2, 32); }
    }, [r.w / 2, r.h / 2]);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h), new THREE.MeshLambertMaterial({ map: ft })); fl.rotation.x = -Math.PI / 2; fl.position.set(r.x0 + r.w / 2, 0, r.y0 + r.h / 2); g.add(fl);
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
      const t = r.grid[y * r.w + x];
      if (t === T.WALL) {
        const front = y === r.h - 1, back = y === 0, hh = front ? 0.3 : 3.2;
        const c = cafe && back ? 0x3a3330 : cafe && (x === 0 || x === r.w - 1) ? 0xeee3d3 : wallC;
        box(g, 1, hh, 1, front ? (cafe ? 0x2f2f33 : 0xb59a82) : c, r.x0 + x + 0.5, 0, r.y0 + y + 0.5);
      } else if (t === T.MAT) { box(g, 1.1, 0.05, 0.9, cafe ? 0xc8874a : 0xff9fbf, r.x0 + x + 0.5, 0.01, r.y0 + y + 0.5); const gl = box(g, 0.7, 0.02, 0.5, 0xffffff, r.x0 + x + 0.5, 0.06, r.y0 + y + 0.5, true); gl.material.transparent = true; gl.material.opacity = 0.6; }
    }
    if (cafe) cafeShell(g, r);
    for (const [kind, fx_, fy_, fw, fh] of r.furn) {
      const up = kind === 'stairs' ? (r.stairs.find(s => s.x === r.x0 + fx_ && s.y === r.y0 + fy_) || {}).up : undefined;
      const f = furn3d(kind, fw, fh, r, up, fx_, fy_); f.position.set(r.x0 + fx_, 0, r.y0 + fy_); g.add(f);
    }
    // đèn thả (Cafe 448 có đèn riêng theo từng bàn, quầy)
    if (!cafe) for (let i = 0; i < Math.max(1, Math.floor(r.h / 4)); i++) { const lx = r.x0 + r.w / 2, lz = r.y0 + 2 + i * 4; cyl(g, 0.02, 0.02, 0.9, 0x222222, lx, 2.3, lz, 4); const sh = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.3, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe2a8, side: THREE.DoubleSide })); sh.position.set(lx, 2.3, lz); g.add(sh); }
    mergeStatic(g); // gộp khối: cả phòng còn vài lệnh vẽ thay vì hàng trăm/nghìn
    g.visible = false; scene.add(g); return g;
  }

  // ---------- khởi tạo ----------
  function init() {
    if (R.ok) return R.on;
    try {
      glCanvas = document.createElement('canvas'); glCanvas.id = 'gl';
      renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    } catch (e) { console.warn('Không có WebGL, dùng bộ vẽ 2D', e); return false; }
    pr = Math.min(window.devicePixelRatio || 1, 2); // máy nét cao: dựng ở độ phân giải gốc cho sắc nét; tự hạ khi chậm
    renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false);
    cv.parentNode.insertBefore(glCanvas, cv);
    scene = new THREE.Scene(); scene.background = new THREE.Color(0x9ad8ff); scene.fog = new THREE.Fog(0x9ad8ff, 40, 120);
    cam3 = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.2, 260);
    hemi = new THREE.HemisphereLight(0xdff3ff, 0x9fcf7a, 0.62); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff2d6, 1.0); sun.position.set(30, 50, 20); scene.add(sun); scene.add(sun.target);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 160; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    roomLight = new THREE.PointLight(0xffe0b0, 0.6, 30, 1.4); roomLight.visible = false; scene.add(roomLight);
    outdoor = new THREE.Group(); scene.add(outdoor);
    buildSky(); buildTerrain(); buildInstances(); rebuildInstances(); buildHouses(); buildCity(); buildClouds();
    hoverBox = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 1), new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.6, depthWrite: false })); hoverBox.visible = false; scene.add(hoverBox);
    addEventListener('resize', onResize);
    R.ok = true;
    const pref = readJSON('dgl_r3d');
    setOn(pref !== false);
    return R.on;
  }
  function onResize() { if (!renderer) return; renderer.setSize(innerWidth, innerHeight, false); cam3.aspect = innerWidth / innerHeight; cam3.updateProjectionMatrix(); }
  function setOn(on) {
    if (on && !R.ok) return;
    R.on = !!on; glCanvas && (glCanvas.style.display = on ? 'block' : 'none'); document.body.classList.toggle('r3d', R.on);
    cv.style.filter = ''; try { localStorage.setItem('dgl_r3d', JSON.stringify(R.on)); } catch { /* bỏ qua */ }
    if (R.on) onResize();
    const b = document.getElementById('btn3d'); if (b) b.classList.toggle('on', R.on);
  }

  // ---------- vòng vẽ ----------
  const tmpDir = [0, 1], skyCols = [null, null, null], lightDir = new THREE.Vector3(), lightPos = new THREE.Vector3(0.5, 0.8, 0.3), roomBg = new THREE.Color(0x2a1d3a); let shadowsOn = true;
  function worldH(x, y) { return roomAt(x) ? 0 : zAt(x, y) * HS; }
  function frame(time, dt) {
    if (!R.on) return;
    const t0 = performance.now();
    const room = roomAt(me.x), night = nightAmount();
    // ---- trời / đèn ----
    const pPh = dayPhase(); skyColors(pPh, skyCols);
    skyMat.uniforms.top.value.copy(skyCols[0]); skyMat.uniforms.mid.value.copy(skyCols[1]); skyMat.uniforms.bot.value.copy(skyCols[2]);
    sky.visible = stars.visible = !room; sky.position.copy(cam3.position); stars.position.copy(cam3.position);
    stars.material.opacity = Math.max(0, (night - 0.2) * 1.3);
    const ang = pPh * Math.PI * 2 - Math.PI / 2, sdir = lightDir.set(Math.cos(ang) * 0.9, Math.sin(ang), 0.4).normalize();
    sunS.visible = !room && sdir.y > -0.12; sunS.position.copy(cam3.position).addScaledVector(sdir, 170);
    moonS.visible = !room && sdir.y < 0.1; moonS.position.copy(cam3.position).addScaledVector(sdir, -170);
    const up = Math.max(0, Math.min(1, sdir.y * 2.2));
    if (room) { scene.background = roomBg; scene.fog.color.copy(roomBg); scene.fog.near = 60; scene.fog.far = 200; hemi.intensity = room.theme === 'cafe' ? 0.9 : 1.05; hemi.color.set(0xfff0e0); hemi.groundColor.set(0xd6b48a); sun.intensity = 0.3; sun.castShadow = false; }
    else {
      scene.background = null; scene.fog.color.copy(skyCols[1]).lerp(skyCols[2], 0.5); scene.fog.near = 55; scene.fog.far = 160;
      hemi.color.set(0xcfeaff).lerp(tmpC.set(0x8a7bff), night); hemi.groundColor.set(0xb9a0ff).lerp(tmpC.set(0x4a1a7a), night); hemi.intensity = 0.62 + (1 - night) * 0.18;
      sun.color.set(0xfff0d0).lerp(tmpC.set(0x9aa6ff), 1 - up); sun.intensity = 0.38 + up * 0.85; sun.castShadow = shadowsOn;
      const ly = Math.max(0.42, Math.abs(sdir.y)); lightPos.set(sdir.x * (sdir.y < 0 ? -1 : 1), ly, sdir.z).normalize();
    }
    outdoor.visible = !room;
    for (const w of winMats) w.m.color.set(night > 0.3 ? w.night : 0xbfe6ff);
    if (room) for (const b of backdrops) b.material.color.set(0xffffff).lerp(tmpC.set(0x2c3160), night * 0.85); // phố ngoài cửa kính tối dần về đêm
    for (const l of lampLights) l.intensity = night * 1.6;
    updateCity(time, dt, night, room);
    // ---- phòng ----
    if (room !== curRoom) {
      if (curRoom) { const og = roomGroups.get(curRoom); if (og) og.visible = false; }
      curRoom = room;
      if (room) { let rg = roomGroups.get(room); if (!rg) { rg = buildRoom(room, rooms.indexOf(room)); roomGroups.set(room, rg); } rg.visible = true; }
      roomLight.visible = !!room;
    }
    if (room) roomLight.position.set(room.x0 + room.w / 2, 2.6, room.y0 + Math.min(room.h - 2, Math.max(2, me.y - room.y0)));
    // ---- biển, mây ----
    water.position.y = -0.12 + Math.sin(time * 0.9) * 0.025; water.material.color.set(0x19b7f0).lerp(skyCols[1], 0.25 + night * 0.3);
    for (const c of clouds) { c.position.x += c.userData.v * dt; if (c.position.x > W + 20) c.position.x = -20; }
    // ---- nhân vật ----
    const seen = new Set();
    const doEnt = (id, o, isMe) => {
      const c = charOf(id); if (!c) return; seen.add(id);
      if (!isMe && roomAt(o.x) !== room) { c.root.visible = false; return; }
      const dv = isMe ? (me.fv || DIRV[me.dir]) : DIRV[o.dir] || DIRV.down;
      const gz = worldH(o.x, o.y); o.gz = gz;
      const fly = isMe ? me.fly : (o.fly ? { alt: o.flyAlt || 0 } : null);
      poseChar(c, o, o.x, o.y, gz, dv, isMe ? me.moving : o.moving, o.anim || 0, hopOf(o), fly ? fly.alt : 0, !!fly, time);
      if (isMe && pov.on) c.root.visible = false; // góc nhìn thứ nhất: không thấy đầu mình che màn hình
    };
    for (const id in ents) doEnt(id, ents[id], false);
    doEnt(myId, me, true);
    for (const [id, c] of chars) if (!seen.has(id)) { scene.remove(c.root); chars.delete(id); }
    for (const p of puffs) if (p.life > 0) { p.life -= dt * 0.9; const k = 1 - p.life; p.m.scale.setScalar(p.s * (0.6 + k * 1.6)); p.m.position.y += p.vy * dt; p.m.material.opacity = Math.max(0, p.life * 0.75); if (p.life <= 0) p.m.visible = false; }
    // ---- camera ----
    cameraUpdate(room);
    sun.position.set(me.x + lightPos.x * 70, lightPos.y * 70, me.y + lightPos.z * 70); sun.target.position.set(me.x, 0, me.y);
    renderer.render(scene, cam3);
    // thích ứng độ nét: máy yếu thì hạ pixel ratio
    ema += (performance.now() - t0 - ema) * 0.08;
    if (time - lastQ > 2) {
      if (ema > 22 && shadowsOn && pr <= 0.85) { shadowsOn = false; lastQ = time; }
      else if (ema > 16 && pr > 0.65) { pr = Math.max(0.65, pr - 0.15); renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); lastQ = time; }
      else if (ema < 6 && pr < Math.min(devicePixelRatio || 1, 2)) { pr = Math.min(Math.min(devicePixelRatio || 1, 2), pr + 0.1); renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); lastQ = time; }
    }
  }
  function cameraUpdate(room) {
    const alt = me.fly ? me.fly.alt : 0, gh = worldH(camera.x, camera.y + 0.6);
    if (pov.on) {
      const ey = worldH(me.x, me.y) + 1.5 + alt, fx_ = -YS, fy_ = -YC, cp = Math.cos(pov.pitch), sp = Math.sin(pov.pitch);
      const ex = me.x + fx_ * 0.12, ez = me.y + fy_ * 0.12; // mắt hơi nhô về phía trước theo hướng nhìn
      cam3.position.set(ex, ey, ez); cam3.lookAt(ex + fx_ * cp * 5, ey - sp * 5, ez + fy_ * cp * 5);
      cam3.fov = 60 / Math.max(0.7, camera.zoom * 0.8) + 20; cam3.updateProjectionMatrix(); return;
    }
    const tgt = v3().set(camera.x, gh + 0.9 + alt * 0.85, camera.y + 0.6);
    if (room) { tgt.z += (room.y0 + room.h / 2 - tgt.z) * 0.4; tgt.x += (room.x0 + room.w / 2 - tgt.x) * 0.6; } // trong nhà: nghiêng tâm nhìn về giữa phòng cho thấy cả nhà ống
    const elev = (1.38 - camera.tilt * 0.98), dist = (room ? Math.max(15, room.h * 2.3) : 34) / camera.zoom;
    cam3.position.set(tgt.x + YS * Math.cos(elev) * dist, tgt.y + Math.sin(elev) * dist, tgt.z + YC * Math.cos(elev) * dist);
    cam3.lookAt(tgt); cam3.fov = 42; cam3.updateProjectionMatrix();
    cam3.updateMatrixWorld();
  }
  function project(x, y, z) { // thế giới (z theo bậc) -> điểm ảnh CSS
    tmpV.set(x, z * HS, y).project(cam3);
    if (tmpV.z > 1) return [-9999, -9999];
    return [(tmpV.x * 0.5 + 0.5) * innerWidth, (-tmpV.y * 0.5 + 0.5) * innerHeight];
  }
  const ray = new THREE.Raycaster(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = v3();
  function pick(sx, sy) { // điểm ảnh -> ô trên mặt đất (lặp vài lần theo độ cao)
    ray.setFromCamera({ x: sx / innerWidth * 2 - 1, y: -(sy / innerHeight) * 2 + 1 }, cam3);
    let gh = 0; const room = roomAt(me.x);
    let wx = me.x, wy = me.y;
    for (let i = 0; i < 4; i++) {
      pl.constant = -gh; if (!ray.ray.intersectPlane(pl, hit)) break;
      wx = hit.x; wy = hit.z; gh = room ? 0 : zAt(wx, wy) * HS;
    }
    return [wx, wy];
  }
  function housesChanged() { // có nhà mới: dựng lại cả cụm nhà (hiếm khi xảy ra nên không cần tối ưu)
    if (!R.ok || !houseRoot) return;
    outdoor.remove(houseRoot); houseRoot.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    winMats.length = 0; buildHouses();
  }
  function tileChanged(x, y) {
    if (!R.ok) return;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) writeTile(x + dx, y + dy);
    refreshTerrainGeom(); clearTimeout(rebuildT); rebuildT = setTimeout(rebuildInstances, 60);
  }
  function showHover(x, y, on) { if (!hoverBox) return; hoverBox.visible = on; if (on) hoverBox.position.set(x + 0.5, (ZM ? zAt(x + 0.5, y + 0.5) * HS : 0) + 0.08, y + 0.5); }

  // ---------- chế độ xây dựng (quản trị viên) ----------
  const PAL = [[T.GRASS, 'Cỏ', '#4fd45e'], [T.SAND, 'Cát', '#ffe2b0'], [T.WATER, 'Nước', '#2f9fe0'], [T.ROAD, 'Đường', '#5a5278'], [T.PLAZA, 'Lát gạch', '#3a2f55'], [T.FLOOR, 'Sàn gỗ', '#e0ac6e'], [T.BRIDGE, 'Cầu', '#c98f56'],
    [T.WALL, 'Tường', '#d8c7b2'], [T.TREE, 'Cây', '#3f9a47'], [T.ROCK, 'Đá', '#a9a2b3'], [T.BUSH, 'Bụi', '#3fae5c'], [T.FLOWER, 'Hoa', '#ff8fb1'], [T.MUSHROOM, 'Nấm', '#ff5a5a']];
  let panel = null, brush = T.WALL, painting = false, lastPaint = '';
  function buildPanel() {
    panel = document.createElement('div'); panel.id = 'buildPanel'; panel.className = 'hidden';
    panel.innerHTML = '<b>🛠️ Xây dựng</b><span class="bp-hint">Nhấp / kéo trên đảo để đặt · B để thoát</span><div class="bp-grid"></div>';
    const grid = panel.querySelector('.bp-grid');
    for (const [t, name, col] of PAL) { const b = document.createElement('button'); b.type = 'button'; b.dataset.t = t; b.innerHTML = `<i style="background:${col}"></i>${name}`; b.onclick = () => { brush = t; mark(); }; grid.appendChild(b); }
    document.body.appendChild(panel);
    const mark = () => panel.querySelectorAll('button').forEach(b => b.classList.toggle('sel', +b.dataset.t === brush)); mark();
    const paint = e => {
      if (!R.build) return; const [wx, wy] = pick(e.clientX, e.clientY), tx = Math.floor(wx), ty = Math.floor(wy), k = tx + ',' + ty;
      if (roomAt(me.x) || k === lastPaint) return; lastPaint = k;
      if (tileAt(tx, ty) !== brush) net({ t: 'build', x: tx, y: ty, v: brush });
    };
    cv.addEventListener('pointerdown', e => { if (!R.build || e.button !== 0) return; e.stopImmediatePropagation(); e.preventDefault(); painting = true; lastPaint = ''; try { cv.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ } paint(e); }, true);
    cv.addEventListener('pointermove', e => {
      if (!R.build) return;
      if (painting || !e.buttons) { e.stopImmediatePropagation(); hideTip(); } // đang xây: không hiện chú thích đồ vật
      if (painting) paint(e);
      const [wx, wy] = pick(e.clientX, e.clientY); showHover(Math.floor(wx), Math.floor(wy), !roomAt(me.x));
    }, true);
    const end = e => { if (!R.build) return; if (painting) { painting = false; e.stopImmediatePropagation(); } };
    cv.addEventListener('pointerup', end, true); cv.addEventListener('pointercancel', end, true);
  }
  function toggleBuild(on) {
    if (!isAdmin) return toast('🔒 Chỉ quản trị viên mới xây được');
    if (!panel) buildPanel();
    R.build = on === undefined ? !R.build : !!on;
    if (R.build && !R.on) { setOn(true); }
    if (R.build && !R.on) { R.build = false; return toast('Cần bật chế độ 3D để xây dựng'); }
    panel.classList.toggle('hidden', !R.build); if (!R.build) showHover(0, 0, false);
    const b = document.getElementById('btnBuild'); if (b) b.classList.toggle('on', R.build);
    toast(R.build ? '🛠️ Chế độ xây dựng: nhấp / kéo để đặt ô' : 'Đã thoát chế độ xây dựng');
  }

  const stats = () => renderer ? { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, pr } : null; // để đo hiệu năng
  Object.assign(R, { init, setOn, frame, project, pick, tileChanged, housesChanged, toggleBuild, stats, HS });
  return R;
})();
