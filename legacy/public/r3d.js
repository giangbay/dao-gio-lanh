'use strict';
// =============================================================
//  Bộ vẽ 3D thật (three.js) cho Đảo Gió Lành.
//  - Đọc trạng thái từ game.js (map, ZM, houses, rooms, ents, info, me, camera) — game.js vẫn lo logic, mạng, đầu vào.
//  - Canvas 2D (#game) trở thành lớp phủ trong suốt: tên, bong bóng chat, hiệu ứng, HUD.
//  - Không có WebGL (hoặc bấm nút 2D) => game dùng bộ vẽ 2D cũ như trước.
// =============================================================
const R3D = typeof THREE === 'undefined' ? { on: false, ok: false, init() { return false; }, setOn() {}, tileChanged() {}, plotsChanged() {}, toggleBuild() {}, frame() {}, HS: 0.5 } : (() => {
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
      case T.SOIL: return n < 0.5 ? 0x9a6a40 : 0x8f6038;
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
  function groundDetail() { // 256 px phủ 4×4 ô, lặp lại; chỉ làm tối nhẹ nên màu ô vẫn giữ nguyên tông
    const t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 2600; i++) { // ngọn cỏ ngắn, xiên
        const x = r() * w, y = r() * h, l = 3 + r() * 7, a = -1.2 + r() * 0.5, d = r();
        g.strokeStyle = d < 0.7 ? `rgba(40,60,20,${0.05 + r() * 0.1})` : `rgba(255,255,255,${0.2 + r() * 0.2})`; g.lineWidth = 1 + r() * 0.8;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(70,50,30,${0.05 + r() * 0.08})`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 2.2, 0, 7); g.fill(); } // sạn, đốm đất
    }, [1, 1]);
    if (renderer) t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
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
    // chi tiết mặt đất: toạ độ UV theo thế giới + một texture nhiễu (cỏ, sạn) nhân với màu ô => gần nhìn không còn là ô màu phẳng
    const uv = new Float32Array(N * 8);
    for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { uv[i * 8 + j * 2] = tPos[i * 12 + j * 3] / 4; uv[i * 8 + j * 2 + 1] = tPos[i * 12 + j * 3 + 2] / 4; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    terrain = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map: groundDetail() }));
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
    // ruộng: luống đất, thân cây non, bông lúa / lá, quả (cà rốt, dưa hấu)
    mk('furrow', new THREE.BoxGeometry(0.9, 0.06, 0.16).translate(0, 0.03, 0), 0x7a4e2c, 400);
    mk('stalk', new THREE.CylinderGeometry(0.025, 0.035, 1, 5).translate(0, 0.5, 0), 0x5aae4a, 2000);
    mk('sprout', new THREE.ConeGeometry(0.09, 0.3, 5).translate(0, 0.15, 0), 0x6cc55a, 2000);
    mk('fruit', new THREE.SphereGeometry(0.16, 10, 8).translate(0, 0.12, 0), 0xffffff, 400);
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
        case T.SOIL: {
          for (let k = 0; k < 3; k++) put('furrow', x + 0.5, hgt, y + 0.2 + k * 0.3);
          const pl = plots.get(i); if (!pl) break;
          const st = pl[2], kind = pl[1];
          if (st === 0) { for (let k = 0; k < 3; k++) put('sprout', x + 0.25 + k * 0.25, hgt, y + 0.3 + (k % 2) * 0.4, 0.6, 0.6, 0.6, k); break; }
          if (kind === 'rice') for (let k = 0; k < 6; k++) { const h = st === 1 ? 0.35 : st === 2 ? 0.6 : 0.7; put('stalk', x + 0.2 + (k % 3) * 0.3, hgt, y + 0.3 + Math.floor(k / 3) * 0.4, 1, h, 1, 0, st === 3 ? 0xe2b93f : 0x5aae4a); }
          else if (kind === 'carrot') for (let k = 0; k < 3; k++) { put('sprout', x + 0.25 + k * 0.25, hgt, y + 0.5, 0.8 + st * 0.3, 0.8 + st * 0.4, 0.8 + st * 0.3, k, 0x5fc24f); if (st === 3) put('fruit', x + 0.25 + k * 0.25, hgt - 0.08, y + 0.5, 0.45, 0.6, 0.45, 0, 0xff8c2a); }
          else { put('sprout', x + 0.3, hgt, y + 0.4, 1.2, 0.5, 1.2, 0, 0x4fa641); put('sprout', x + 0.7, hgt, y + 0.6, 1.2, 0.5, 1.2, 1, 0x4fa641); if (st >= 2) { const r = st === 3 ? 1.6 : 1; put('fruit', x + 0.5, hgt, y + 0.5, r * 1.2, r, r, 0, 0x3f9a3a); } }
          break;
        }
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
      const base = tz(h.x, h.y + h.h - 1) * HS, floors = cafe ? 2 : 1, FH = 2.9, tall = floors * FH;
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

  // ---------- thú cưng ----------
  const PET3D = { cat: [0xffb347, 0xfff1dc], dog: [0xd9a46a, 0xfff3e0], chick: [0xffe14d, 0xfff7b0], bunny: [0xffffff, 0xffd6e4] };
  const petObjs = new Map(); // id chủ -> { root, g, kind }
  function makePet(kind) {
    const [c1, c2] = PET3D[kind] || PET3D.cat, g = new THREE.Group(), m1 = mat(c1), m2 = mat(c2), dark = new THREE.MeshBasicMaterial({ color: 0x2a1a22 });
    const part = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    if (kind === 'chick') { part(new THREE.SphereGeometry(0.16, 10, 8), m1, 0, 0.16, 0); part(new THREE.SphereGeometry(0.11, 10, 8), m1, 0, 0.33, 0.06); part(new THREE.ConeGeometry(0.035, 0.08, 5).rotateX(Math.PI / 2), mat(0xff9f1c), 0, 0.33, 0.18); }
    else {
      part(new THREE.SphereGeometry(0.17, 10, 8).scale(1, 0.8, 1.35), m1, 0, 0.2, 0);
      part(new THREE.SphereGeometry(0.13, 10, 8), m1, 0, 0.36, 0.2); part(new THREE.SphereGeometry(0.06, 8, 6), m2, 0, 0.33, 0.31);
      if (kind === 'bunny') for (const s of [-1, 1]) part(new THREE.CylinderGeometry(0.03, 0.04, 0.22, 6), m1, s * 0.06, 0.55, 0.17);
      else if (kind === 'cat') for (const s of [-1, 1]) part(new THREE.ConeGeometry(0.05, 0.1, 4), m1, s * 0.07, 0.5, 0.2);
      else for (const s of [-1, 1]) part(new THREE.SphereGeometry(0.05, 6, 5).scale(0.7, 1.4, 0.7), mat(0xa8743f), s * 0.12, 0.33, 0.18);
      part(kind === 'bunny' ? new THREE.SphereGeometry(0.06, 6, 5) : new THREE.CylinderGeometry(0.025, 0.02, 0.22, 5).rotateX(-0.7), kind === 'bunny' ? m2 : m1, 0, 0.28, -0.25);
    }
    for (const s of [-1, 1]) part(new THREE.SphereGeometry(0.022, 6, 5), dark, s * 0.05, kind === 'chick' ? 0.36 : 0.39, kind === 'chick' ? 0.15 : 0.31);
    const root = new THREE.Group(); root.add(g); scene.add(root);
    return { root, g, kind };
  }
  function posePets(room, time) {
    const seen = new Set();
    for (const id in pets) {
      const pe = pets[id], p = info[id], kind = p && p.pet && p.pet.kind; if (!kind) continue;
      let o = petObjs.get(id);
      if (o && o.kind !== kind) { scene.remove(o.root); petObjs.delete(id); o = null; }
      if (!o) { o = makePet(kind); petObjs.set(id, o); }
      seen.add(id);
      o.root.visible = roomAt(pe.x) === room && !nearCam(pe.x, pe.y);
      o.root.position.set(pe.x, worldH(pe.x, pe.y), pe.y);
      const dv = DIRV[pe.dir] || DIRV.down, rot = Math.atan2(dv[0], dv[1]);
      o.g.rotation.y += ((((rot - o.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI)) * 0.3;
      o.g.position.y = pe.moving ? Math.abs(Math.sin((pe.anim || 0) * 12)) * 0.08 : Math.sin(time * 2 + pe.x) * 0.01;
    }
    for (const [id, o] of petObjs) if (!seen.has(id)) { scene.remove(o.root); petObjs.delete(id); }
  }
  function plotsChanged() { if (!R.ok) return; clearTimeout(rebuildT); rebuildT = setTimeout(rebuildInstances, 60); }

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
  function poseChar(c, o, x, y, z, dirV, moving, anim, hop, alt, flying, time, sit) {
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
    if (sit) { c.P.legs[0].rotation.x = c.P.legs[1].rotation.x = -1.45; c.P.arms[0].rotation.x = c.P.arms[1].rotation.x = -0.5; c.g.position.y -= 0.22; } // ngồi trên ghế
    c.surf.visible = !!flying;
    if (flying) { c.surf.position.y = lift - 0.02 + 0.04; c.surf.rotation.y = c.g.rotation.y; c.surf.rotation.x = moving ? 0.1 : 0; c.surf.rotation.z = Math.sin(time * 2.2 + x) * 0.06; c.surf.children[4].position.y = -0.2 + Math.sin(time * 4) * 0.03; }
    c.shadow.position.y = 0.04 - (z - (o.gz ?? z));
    c.shadow.scale.setScalar(Math.max(0.5, 1 - lift * 0.12));
    c.shadow.material.opacity = Math.max(0.05, 0.14 - lift * 0.02);
    const pw = (o.fly && o.fly.pow) || 0; // đang giữ NHẢY khi bay: ván nghiêng tới, mây cuộn dày và to hơn
    if (flying && pw) c.surf.rotation.x = (moving ? 0.1 : 0) + pw * 0.22;
    if (flying && moving) { puffT -= 1; if (puffT <= 0) { puffT = pw > 0.3 ? 1 : 2; spawnPuff(x - dirV[0] * (0.7 + pw * 0.5), z + lift * 1, y - dirV[1] * (0.7 + pw * 0.5), 1 + pw * 0.7); } }
  }
  let cloudG = null, cloudPuffT = 0;
  function chargeCloud(x, y, gz, time) { // mây tụ dưới chân khi giữ nút ở lần chạm thứ 2 (3 nhịp)
    const p = me.cloud || 0;
    if (!cloudG) {
      cloudG = new THREE.Group(); const m = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8fb8d8, emissiveIntensity: 0.35, transparent: true, opacity: 0.92 });
      for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), m); const a = i / 9 * Math.PI * 2; b.position.set(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42); b.userData.a = a; cloudG.add(b); }
      const core = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), m); core.scale.set(0.5, 0.18, 0.5); cloudG.add(core); scene.add(cloudG);
    }
    cloudG.visible = p > 0; if (!p) return;
    const beat = Math.min(3, 1 + Math.floor(p * 3)), s = 0.55 + p * 0.9;
    cloudG.position.set(x, gz + 0.08 + p * 0.12, y); cloudG.scale.set(s, s * 0.8, s); cloudG.rotation.y = time * (0.8 + p);
    cloudG.children.forEach((b, i) => { if (i === 9) return; const r = (i < beat * 3 ? 0.16 + p * 0.12 : 0.001) * (1 + 0.15 * Math.sin(time * 6 + i)); b.scale.setScalar(r); });
    cloudG.children[0].material.color.setHex(beat === 3 ? 0xfff3c4 : 0xffffff);
    if ((cloudPuffT -= 1) <= 0) { cloudPuffT = beat === 3 ? 2 : 5; spawnPuff(x + (Math.random() - 0.5) * 0.8, gz + 0.1, y + (Math.random() - 0.5) * 0.8, 0.6 + p * 0.6); }
  }
  function spawnPuff(x, y, z, big = 1) {
    let p = puffs.find(p => p.life <= 0);
    if (!p) { if (puffs.length > 70) return; p = { m: new THREE.Mesh(new THREE.SphereGeometry(0.3, 7, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false })), life: 0 }; scene.add(p.m); puffs.push(p); }
    p.life = 1; p.m.visible = true; p.m.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4); p.s = (0.5 + Math.random() * 0.4) * big; p.vy = 0.15 + Math.random() * 0.2;
  }

  // ---------- phòng trong nhà ----------
  const ROOM_WALL = [0xffe3ee, 0xffe9d6, 0xe3f7e6, 0xece6ff, 0xfff1d6, 0xffe0f0, 0xe2f0ff, 0xfff0e6], ROOM_FLOOR = [0xf3d3a6, 0xe8c49a, 0xf0d6ae, 0xe9cfa6, 0xf1cf9f, 0xf5d8b0, 0xe6c79c, 0xf3d6ab];
  function box(p, w, h, d, c, x, y, z, basic) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic ? new THREE.MeshBasicMaterial({ color: c }) : mat(c)); m.position.set(x, y + h / 2, z); p.add(m); return m; }
  function cyl(p, rt, rb, h, c, x, y, z, seg = 10) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(c)); m.position.set(x, y + h / 2, z); p.add(m); return m; }
  function ball(p, r, c, x, y, z) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 9, 7), mat(c)); m.position.set(x, y, z); p.add(m); return m; }
  function furn3d(kind, w, h, r, upFlag, opt) {
    const g = new THREE.Group(), cx = w / 2, cz = h / 2, cafe = r.theme === 'cafe';
    const WOOD = 0xb9824f, DWOOD = 0x6b4a36;
    const glassM = () => new THREE.MeshLambertMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.35, depthWrite: false });
    const stool = (x, z, hh = 0.75) => { cyl(g, 0.19, 0.19, 0.07, 0x3a2d26, x, hh, z, 12); cyl(g, 0.03, 0.03, hh, 0x2d2d33, x, 0, z, 6); cyl(g, 0.16, 0.16, 0.03, 0x2d2d33, x, 0.28, z, 10); cyl(g, 0.15, 0.17, 0.03, 0x2d2d33, x, 0, z, 10); };
    switch (kind) {
      // ---- Cafe 448 theo bản vẽ (1 ô = 0,5 m) ----
      case 'bench': { // ghế tựa dọc tường trái: đệm da nâu, lưng tựa sát tường
        box(g, w - 0.1, 0.42, h - 0.04, 0x5e3c26, cx + 0.05, 0, cz); box(g, w - 0.14, 0.1, h - 0.1, 0x9a6643, cx + 0.07, 0.42, cz);
        box(g, 0.18, 0.75, h - 0.04, 0x7a4f33, 0.09, 0.42, cz);
        for (let i = 1; i < h; i++) box(g, w - 0.12, 0.012, 0.02, 0x4e392c, cx + 0.06, 0.53, i);
        break;
      }
      case 'banq': { // sofa nệm dài tầng 2: vải xám xanh, tay vịn mỗi đoạn
        box(g, w - 0.08, 0.4, h - 0.08, 0x6f8a7c, cx + 0.04, 0, cz); box(g, w - 0.14, 0.12, h - 0.16, 0x9fb8aa, cx + 0.06, 0.4, cz);
        box(g, 0.2, 0.8, h - 0.08, 0x6f8a7c, 0.1, 0.4, cz); for (const z of [0.07, h - 0.07]) box(g, w - 0.1, 0.62, 0.1, 0x5f7a6c, cx + 0.03, 0, z);
        ball(g, 0.16, 0xf3e4c8, 0.35, 0.68, cz - 0.4); ball(g, 0.15, 0xc8874a, 0.35, 0.66, cz + 0.45); break;
      }
      case 'rtable': { // bàn tròn nhỏ cạnh ghế tựa
        cyl(g, 0.34, 0.34, 0.05, 0xe9d4b6, cx, 0.7, cz, 16); cyl(g, 0.04, 0.04, 0.7, 0x333338, cx, 0, cz); cyl(g, 0.2, 0.2, 0.03, 0x333338, cx, 0, cz);
        cyl(g, 0.05, 0.04, 0.16, 0xffffff, cx + 0.1, 0.75, cz - 0.08, 8); ball(g, 0.06, 0xff8fb1, cx + 0.1, 0.95, cz - 0.08); cyl(g, 0.06, 0.05, 0.09, 0xfffaf3, cx - 0.1, 0.75, cz + 0.1, 8); break;
      }
      case 'stable': { // bàn vuông nhỏ cạnh sofa
        box(g, w - 0.2, 0.05, h - 0.2, 0xd9a066, cx, 0.68, cz); box(g, 0.08, 0.68, 0.08, 0x4e392c, cx, 0, cz); box(g, 0.4, 0.03, 0.4, 0x4e392c, cx, 0, cz);
        cyl(g, 0.06, 0.05, 0.1, 0xfffaf3, cx, 0.73, cz, 8); break;
      }
      case 'chair': { // ghế tròn bọc nệm chấm bi (như bản vẽ)
        cyl(g, 0.3, 0.28, 0.12, 0xe9d4b6, cx, 0.36, cz, 14); cyl(g, 0.27, 0.27, 0.02, 0xc8874a, cx, 0.48, cz, 14);
        for (const [a, b] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) cyl(g, 0.025, 0.025, 0.36, 0x4e392c, cx + a, 0, cz + b, 5);
        break;
      }
      case 'ltable': { // bàn dài 4 ghế
        box(g, w - 0.5, 0.06, h - 0.8, 0xd9a066, cx, 0.72, cz); for (const [a, b] of [[0.4, 0.5], [w - 0.4, 0.5], [0.4, h - 0.5], [w - 0.4, h - 0.5]]) box(g, 0.07, 0.72, 0.07, 0x4e392c, a, 0, b);
        for (const x of [cx - 0.5, cx + 0.5]) { cyl(g, 0.06, 0.05, 0.1, 0xfffaf3, x, 0.78, cz - 0.15, 8); cyl(g, 0.06, 0.05, 0.1, 0xfffaf3, x, 0.78, cz + 0.15, 8); }
        break;
      }
      case 'fridge': { // tủ mát inox cửa kính, mặt quay vào lối pha chế (phía tây)
        box(g, w - 0.08, 1.9, h - 0.08, 0xd9dde3, cx, 0, cz); const gl = box(g, 0.03, 1.5, h - 0.4, 0xbfe6ff, 0.03, 0.25, cz); gl.material = glassM();
        for (let i = 0; i < 4; i++) { box(g, 0.6, 0.02, h - 0.45, 0xffffff, cx, 0.4 + i * 0.38, cz); for (let k = 0; k < h * 2; k++) cyl(g, 0.05, 0.05, 0.24, [0xfffaf3, 0xffd56b, 0x9fe0c0, 0xff8fb1][(k + i) % 4], 0.3, 0.42 + i * 0.38, 0.3 + k * 0.45, 6); }
        break;
      }
      case 'backbar': { // quầy sau sát tường phải: máy espresso, máy xay, ly; kệ ly treo tường
        box(g, w - 0.06, 0.95, h - 0.06, 0x4e392c, cx, 0, cz); box(g, w, 0.06, h, 0xe9d4b6, cx, 0.95, cz);
        box(g, 0.55, 0.42, 0.8, 0x8a8f99, cx, 1.01, 1.6); cyl(g, 0.06, 0.06, 0.3, 0xcfd3da, cx - 0.1, 1.43, 1.4); box(g, 0.1, 0.06, 0.1, 0x333338, 0.2, 1.15, 1.4); box(g, 0.1, 0.06, 0.1, 0x333338, 0.2, 1.15, 1.8); // espresso
        cyl(g, 0.12, 0.14, 0.4, 0x2d2d33, cx, 1.01, 3.0, 10); cyl(g, 0.14, 0.06, 0.22, 0x8a5e3d, cx, 1.41, 3.0, 10); // máy xay
        for (let k = 0; k < 6; k++) cyl(g, 0.06, 0.05, 0.14, 0xfffaf3, cx - 0.1, 1.01, 4.1 + k * 0.28, 8);
        box(g, 0.3, 0.04, h - 0.4, 0x6b4a36, w - 0.15, 1.75, cz); for (let k = 0; k < h * 2; k++) cyl(g, 0.06, 0.05, 0.14, k % 3 ? 0xfffaf3 : 0xc8874a, w - 0.15, 1.79, 0.4 + k * 0.48, 8);
        break;
      }
      case 'altar': { // bàn thờ Thần Tài góc trước phải: tủ đỏ viền vàng, tượng, đĩa quả, nhang
        box(g, w - 0.1, 0.85, h - 0.2, 0xb0302a, cx, 0, cz); box(g, w - 0.04, 0.05, h - 0.14, 0xe0b040, cx, 0.85, cz); box(g, w - 0.2, 0.06, 0.04, 0xe0b040, cx, 0.4, h - 0.1);
        ball(g, 0.1, 0xe0b040, cx - 0.15, 1.0, cz - 0.1); ball(g, 0.1, 0xe0b040, cx + 0.15, 1.0, cz - 0.1); cyl(g, 0.14, 0.1, 0.04, 0xfffaf3, cx, 0.9, cz + 0.15, 10); ball(g, 0.06, 0xff7a2a, cx - 0.04, 0.97, cz + 0.15); ball(g, 0.06, 0x7fd18b, cx + 0.05, 0.97, cz + 0.14);
        cyl(g, 0.05, 0.05, 0.08, 0x8a5e3d, cx, 0.9, cz, 8); for (const a of [-0.03, 0, 0.03]) box(g, 0.01, 0.28, 0.01, 0xc0392b, cx + a, 0.98, cz, true);
        break;
      }
      case 'glass': { // cửa kính lùa ra ban công
        box(g, w, 0.06, 0.1, 0x3a3a44, cx, 0, cz); box(g, w, 0.06, 0.1, 0x3a3a44, cx, 2.4, cz); for (let i = 0; i <= w; i++) box(g, 0.05, 2.4, 0.08, 0x3a3a44, Math.min(w - 0.03, Math.max(0.03, i)), 0, cz);
        const gl = box(g, w - 0.06, 2.34, 0.03, 0xbfe6ff, cx, 0.05, cz); gl.material = glassM(); break;
      }
      case 'ledge': { // ban công: lan can kính + quầy tựa, 5 ghế cao ngồi nhìn ra phố
        box(g, w, 0.9, 0.12, 0xb5a090, cx, 0, h - 0.06); const gl = box(g, w, 0.45, 0.03, 0xbfe6ff, cx, 0.9, h - 0.06); gl.material = glassM(); box(g, w, 0.05, 0.08, 0x3a3a44, cx, 1.35, h - 0.06);
        box(g, w, 0.05, 0.38, 0x7a5a46, cx, 1.0, h - 0.32); for (let i = 0; i < 5; i++) stool(0.75 + i * (w - 1.5) / 4, -0.15, 0.78);
        for (const x of [0.25, w - 0.25]) { cyl(g, 0.16, 0.12, 0.3, 0xc97a52, x, 0, h - 0.6, 8); ball(g, 0.2, 0x4aa844, x, 0.45, h - 0.6); }
        break;
      }
      case 'bar': if (h > w) { // quầy bar dọc (mặt nan trắng quay ra lối đi phía tây) + 6 ghế quầy như bản vẽ
        box(g, w - 0.06, 1.0, h - 0.06, 0xf6f3ee, cx, 0, cz); for (let i = 0; i < h * 5; i++) box(g, 0.03, 0.95, 0.04, 0xd9d3c8, 0.02, 0.02, (i + 0.5) / 5);
        box(g, w + 0.14, 0.08, h + 0.02, 0x4a3326, cx - 0.04, 1.0, cz); box(g, w + 0.1, 0.04, h, 0xe9d4b6, cx - 0.04, 1.08, cz);
        for (let i = 1; i <= 6; i++) stool(-0.32, i + 0.5);
        break;
      } else { // nhánh ngang khép chữ U: máy tính tiền
        box(g, w - 0.06, 1.0, h - 0.06, 0xf6f3ee, cx, 0, cz); for (let i = 0; i < w * 5; i++) box(g, 0.04, 0.95, 0.03, 0xd9d3c8, (i + 0.5) / 5, 0.02, h - 0.02);
        box(g, w + 0.04, 0.08, h + 0.14, 0x4a3326, cx, 1.0, cz + 0.04); box(g, 0.45, 0.25, 0.35, 0x2d2d33, w - 0.5, 1.08, cz); box(g, 0.3, 0.14, 0.02, 0x9fe0c0, w - 0.5, 1.2, cz + 0.18, true);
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
      case 'stairs': { // cầu thang gỗ, bậc cao dần về phía trong cùng
        const up = upFlag !== false, WD = 0xd6a96f, WD2 = 0xc79a62, RAIL = 0x3a3a44;
        if (opt === 's1') { // vế dưới cầu thang chữ L (tầng 1): đi từ chân cầu thang lên chiếu nghỉ phía trong
          for (let i = 0; i < 5; i++) box(g, w - 0.05, 0.27 * (i + 1), h / 5, i % 2 ? WD2 : WD, cx, 0, h - (i + 0.5) * h / 5);
          box(g, 0.05, 1.0, h, RAIL, w - 0.02, 0.27 * 2.5, cz); break;
        }
        if (opt === 's2') { // chiếu nghỉ + vế trên, đi về phía đông lên tầng 2
          box(g, 2, 1.4, h, WD2, 1, 0, cz);
          const n = 8, sw = (w - 2) / n; for (let i = 0; i < n; i++) box(g, sw, 1.4 + 0.19 * (i + 1), h, i % 2 ? WD2 : WD, 2 + (i + 0.5) * sw, 0, cz);
          box(g, w - 2, 0.05, 0.05, RAIL, 1 + w / 2, 2.6, h - 0.03); for (let i = 0; i <= n; i += 2) box(g, 0.04, 1.0, 0.04, RAIL, 2 + i * sw, 1.6 + 0.19 * i, h - 0.03);
          break;
        }
        if (opt === 'down') { box(g, w - 0.05, 0.03, h - 0.05, 0x2a2420, cx, 0.01, cz); for (let i = 0; i < 5; i++) box(g, 0.14, 0.04, h - 0.3, 0x6b4a36, 0.3 + i * (w - 0.5) / 4, 0.03, cz); box(g, w, 0.9, 0.06, RAIL, cx, 0, h - 0.03); box(g, 0.06, 0.9, h, RAIL, w - 0.03, 0, cz); break; }
        if (up) { for (let i = 0; i < 9; i++) box(g, w - 0.05, (i + 1) * 0.28, h / 9, i % 2 ? 0xc79a62 : 0xd6a96f, cx, 0, h - (i + 0.5) * h / 9); box(g, 0.06, 1.0, h, 0x3a3a44, 0.02, (up ? 0 : 0), cz); box(g, 0.06, 1.0, h, 0x3a3a44, w - 0.02, 0, cz); }
        else { box(g, w - 0.05, 0.03, h - 0.05, 0x2a2420, cx, 0.01, cz); for (let i = 0; i < 4; i++) box(g, w - 0.3, 0.04, 0.12, 0x6b4a36, cx, 0.03, 0.25 + i * 0.4); box(g, w, 0.9, 0.06, 0x3a3a44, cx, 0, h - 0.03); }
        break;
      }
      case 'vach': { // vách ngăn gỗ nan (dọc hoặc ngang theo hình dạng)
        if (w > h) { box(g, w, 2.3, 0.12, DWOOD, cx, 0, cz); for (let i = 0; i < w * 4; i++) box(g, 0.06, 2.2, 0.18, 0xc59360, 0.1 + i * 0.25, 0.05, cz); break; }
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
    const ft = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#' + floorC.toString(16).padStart(6, '0'); c.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) { c.fillStyle = `rgba(120,80,40,${0.05 + (i % 3) * 0.03})`; c.fillRect(0, i * 32, w, 32); c.fillStyle = 'rgba(90,55,30,0.35)'; c.fillRect(0, i * 32, w, 2); c.fillRect(((i * 97) % 256), i * 32, 2, 32); }
    }, [r.w / 2, r.h / 2]);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h), new THREE.MeshLambertMaterial({ map: ft })); fl.rotation.x = -Math.PI / 2; fl.position.set(r.x0 + r.w / 2, 0, r.y0 + r.h / 2); g.add(fl);
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
      const t = r.grid[y * r.w + x];
      if (t === T.WALL) {
        const glassFront = cafe && r.floor === 1 && y >= r.h - 3 && x > 0 && x < r.w - 1; // mặt tiền kính xiên của tầng 1
        const front = y === r.h - 1 || glassFront, back = y === 0, hh = front ? 0.3 : 3.2;
        if (cafe && front) { box(g, 1, 0.3, 1, 0x9cc7d8, r.x0 + x + 0.5, 0, r.y0 + y + 0.5); continue; }
        const c = cafe && back ? 0x4a3a34 : cafe && (x === 0 || x === r.w - 1) ? 0xeee3d3 : wallC;
        box(g, 1, hh, 1, front ? 0xb59a82 : c, r.x0 + x + 0.5, 0, r.y0 + y + 0.5);
      } else if (t === T.MAT) { box(g, 1.1, 0.05, 0.9, 0xff9fbf, r.x0 + x + 0.5, 0.01, r.y0 + y + 0.5); const gl = box(g, 0.7, 0.02, 0.5, 0xffffff, r.x0 + x + 0.5, 0.06, r.y0 + y + 0.5, true); gl.material.transparent = true; gl.material.opacity = 0.6; }
    }
    if (cafe && r.floor === 1) { // biển hiệu trên tường sau + đèn thả
      const s = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshBasicMaterial({ map: signTex('CAFE 448', '#2a1f1a', '#ffd9a0') })); s.position.set(r.x0 + 6.2, 2.55, r.y0 + 0.52); g.add(s);
    }
    for (const [kind, fx_, fy_, fw, fh, opt] of r.furn) {
      const up = kind === 'stairs' ? (r.stairs.find(s => s.x === r.x0 + fx_ && s.y === r.y0 + fy_) || {}).up : undefined;
      const f = furn3d(kind, fw, fh, r, up, opt); f.position.set(r.x0 + fx_, 0, r.y0 + fy_); g.add(f);
    }
    // đèn thả
    for (let i = 0; i < Math.max(1, Math.floor(r.h / 4)); i++) { const lx = r.x0 + r.w / 2, lz = r.y0 + 2 + i * 4; cyl(g, 0.02, 0.02, 0.9, 0x222222, lx, 2.3, lz, 4); const sh = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.3, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe2a8, side: THREE.DoubleSide })); sh.position.set(lx, 2.3, lz); g.add(sh); }
    g.visible = false; scene.add(g); return g;
  }

  // ---------- khởi tạo ----------
  let PRMIN = 1;
  function init() {
    if (R.ok) return R.on;
    try {
      glCanvas = document.createElement('canvas'); glCanvas.id = 'gl';
      renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    } catch (e) { console.warn('Không có WebGL, dùng bộ vẽ 2D', e); return false; }
    PRMIN = Math.min(window.devicePixelRatio || 1, 1.5); // không bao giờ dựng thấp hơn độ phân giải màn hình (trước đây xuống 0,65 nên vỡ hạt)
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
  function worldH(x, y) { return zAt(x, y) * HS; } // trong nhà: zAt trả về độ cao bậc thang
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
    if (room) { scene.background = roomBg; scene.fog.color.copy(roomBg); scene.fog.near = 60; scene.fog.far = 200; hemi.intensity = 1.05; hemi.color.set(0xfff0e0); hemi.groundColor.set(0xd6b48a); sun.intensity = 0.3; sun.castShadow = false; }
    else {
      scene.background = null; scene.fog.color.copy(skyCols[1]).lerp(skyCols[2], 0.5); scene.fog.near = 55; scene.fog.far = 160;
      hemi.color.set(0xcfeaff).lerp(tmpC.set(0x8a7bff), night); hemi.groundColor.set(0xb9a0ff).lerp(tmpC.set(0x4a1a7a), night); hemi.intensity = 0.62 + (1 - night) * 0.18;
      sun.color.set(0xfff0d0).lerp(tmpC.set(0x9aa6ff), 1 - up); sun.intensity = 0.38 + up * 0.85; sun.castShadow = shadowsOn;
      const ly = Math.max(0.42, Math.abs(sdir.y)); lightPos.set(sdir.x * (sdir.y < 0 ? -1 : 1), ly, sdir.z).normalize();
    }
    outdoor.visible = !room;
    for (const w of winMats) w.m.color.set(night > 0.3 ? w.night : 0xbfe6ff);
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
      poseChar(c, o, o.x, o.y, gz, dv, isMe ? me.moving : o.moving, o.anim || 0, hopOf(o), fly ? fly.alt : 0, !!fly, time, isMe ? me.sit && !me.moving : o.sit);
      if (!isMe && nearCam(o.x, o.y)) c.root.visible = false;
      if (isMe) chargeCloud(o.x, o.y, gz, time); // sát ống kính: ẩn thay vì phóng to che kín màn hình
    };
    for (const id in ents) doEnt(id, ents[id], false);
    doEnt(myId, me, true);
    for (const [id, c] of chars) if (!seen.has(id)) { scene.remove(c.root); chars.delete(id); }
    posePets(room, time);
    for (const p of puffs) if (p.life > 0) { p.life -= dt * 0.9; const k = 1 - p.life; p.m.scale.setScalar(p.s * (0.6 + k * 1.6)); p.m.position.y += p.vy * dt; p.m.material.opacity = Math.max(0, p.life * 0.75); if (p.life <= 0) p.m.visible = false; }
    // ---- camera ----
    cameraUpdate(room);
    sun.position.set(me.x + lightPos.x * 70, lightPos.y * 70, me.y + lightPos.z * 70); sun.target.position.set(me.x, 0, me.y);
    renderer.render(scene, cam3);
    // thích ứng độ nét: máy yếu thì hạ pixel ratio
    ema += (performance.now() - t0 - ema) * 0.08;
    if (time - lastQ > 2) {
      if (ema > 17 && shadowsOn) { shadowsOn = false; lastQ = time; } // máy chậm: bỏ bóng đổ trước, không làm nhoè hình
      else if (ema > 16 && pr > PRMIN) { pr = Math.max(PRMIN, pr - 0.15); renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); lastQ = time; }
      else if (ema < 6 && pr < Math.min(devicePixelRatio || 1, 2)) { pr = Math.min(Math.min(devicePixelRatio || 1, 2), pr + 0.1); renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); lastQ = time; }
    }
  }
  function cameraUpdate(room) {
    const alt = me.fly ? me.fly.alt : 0, gh = worldH(camera.x, camera.y + 0.6);
    if (pov.on) {
      const ey = worldH(me.x, me.y) + 1.5 + alt, fx_ = -YS, fy_ = -YC, cp = Math.cos(pov.pitch), sp = Math.sin(pov.pitch);
      cam3.position.set(me.x, ey, me.y - 0.1); cam3.lookAt(me.x + fx_ * cp * 5, ey - sp * 5, me.y - 0.1 + fy_ * cp * 5);
      cam3.fov = 60 / Math.max(0.7, camera.zoom * 0.8) + 20; cam3.updateProjectionMatrix(); return;
    }
    const tgt = v3().set(camera.x, gh + 0.9 + alt * 0.85, camera.y + 0.6);
    if (room) { tgt.z += (room.y0 + room.h / 2 - tgt.z) * 0.4; tgt.x += (room.x0 + room.w / 2 - tgt.x) * 0.6; } // trong nhà: nghiêng tâm nhìn về giữa phòng cho thấy cả nhà ống
    const elev = (1.38 - camera.tilt * 0.98), dist = (room ? Math.max(15, room.h * 2.3) : 34) / camera.zoom;
    cam3.position.set(tgt.x + YS * Math.cos(elev) * dist, tgt.y + Math.sin(elev) * dist, tgt.z + YC * Math.cos(elev) * dist);
    cam3.lookAt(tgt); cam3.fov = 42; cam3.updateProjectionMatrix();
    cam3.updateMatrixWorld();
  }
  function nearCam(x, y) { return Math.hypot(cam3.position.x - x, cam3.position.z - y) < 1.2; }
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

  Object.assign(R, { init, setOn, frame, project, nearCam, pick, tileChanged, plotsChanged, housesChanged, toggleBuild, HS });
  return R;
})();
