'use strict';
// =============================================================
//  Hoạt cảnh trang giới thiệu: 3 nhân vật biểu diễn đúng các kỹ năng trong game
//  (nhảy 2 lần lên mây, tụ lực + flash để lại bóng mờ, va chạm, khinh công lướt xuống).
//  Bầu trời theo giờ thật của máy người xem, mây trôi theo thời gian thực.
//  Tối ưu: nền vẽ sẵn vào bộ đệm, chỉ chạy khi khung hình đang hiện trên màn hình và tab đang mở,
//  tự hạ độ phân giải / số khung hình khi máy chậm, tôn trọng "giảm chuyển động".
//  Cần drawChar, drawCloudRide, CHAR_SHADOW từ art.js.
// =============================================================
// drawChar trong art.js cần shade(); trang game có sẵn (game.js), website quán thì chưa nên thêm ở đây.
if (typeof window.shade !== 'function') {
  window.shade = function (hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
    return `rgb(${c(16)},${c(8)},${c(0)})`;
  };
}
(() => {
  const L = 14; // độ dài một vòng kịch bản (giây)
  const LOOKS = {
    cat: { skin: '#f6cfae', hair: '#7a4a3a', shirt: '#ff8fb1', pants: '#6f7bd6', hat: 'cat' },
    straw: { skin: '#e8b98f', hair: '#2b2b3a', shirt: '#5cc8b8', pants: '#3b4a7a', hat: 'straw' },
    bunny: { skin: '#ffe0cc', hair: '#fff3e0', shirt: '#c6b3ff', pants: '#8a6fd1', hat: 'bunny' },
  };
  // Mỗi đoạn: [bắt đầu, kết thúc, kiểu, tham số]. x, y là toạ độ chuẩn hoá (0..1) trên khung hình.
  const SCRIPT = {
    cat: [
      [0, 1.5, 'walk', { x0: 0.1, x1: 0.2, y: 0.8 }],
      [1.5, 1.9, 'jump', { x0: 0.2, x1: 0.22, y: 0.8, h: 0.08 }],
      [1.9, 6.2, 'fly', { x0: 0.22, x1: 0.42, y: 0.8, alt: 0.3 }],
      [6.2, 9.4, 'idle', { x: 0.42, y: 0.8, dir: 'right', wave: true }],
      [9.4, 9.8, 'jump', { x0: 0.42, x1: 0.4, y: 0.8, h: 0.07 }],
      [9.8, 10.2, 'jump', { x0: 0.4, x1: 0.38, y: 0.8, h: 0.1 }],
      [10.2, 14, 'walk', { x0: 0.38, x1: 0.1, y: 0.8 }],
    ],
    straw: [
      [0, 2.4, 'idle', { x: 0.5, y: 0.6, dir: 'down' }],
      [2.4, 3.3, 'charge', { x: 0.5, y: 0.6, dir: 'right' }],
      [3.3, 3.55, 'dash', { x0: 0.5, x1: 0.7, y: 0.6 }],
      [3.55, 5.15, 'idle', { x: 0.7, y: 0.6, dir: 'right' }],
      [5.15, 5.7, 'bump', { x0: 0.7, x1: 0.6, y: 0.6, dir: 'right' }],
      [5.7, 8.2, 'idle', { x: 0.6, y: 0.6, dir: 'right', dizzy: true }],
      [8.2, 8.45, 'dash', { x0: 0.6, x1: 0.5, y: 0.6 }],
      [8.45, 14, 'idle', { x: 0.5, y: 0.6, dir: 'down', wave: true }],
    ],
    bunny: [
      [0, 3.6, 'idle', { x: 0.88, y: 0.84, dir: 'left' }],
      [3.6, 4.6, 'walk', { x0: 0.88, x1: 0.82, y: 0.84 }],
      [4.6, 5.15, 'leap', { x0: 0.82, y0: 0.84, x1: 0.76, y1: 0.62, h: 0.12 }],
      [5.15, 5.75, 'leap', { x0: 0.76, y0: 0.62, x1: 0.86, y1: 0.84, h: 0.09, back: true }],
      [5.75, 7.4, 'idle', { x: 0.86, y: 0.84, dir: 'left', dizzy: true }],
      [7.4, 8.1, 'charge', { x: 0.86, y: 0.84, dir: 'left' }],
      [8.1, 11.2, 'glide', { x0: 0.86, x1: 0.66, y: 0.84, alt: 0.4 }],
      [11.2, 12, 'idle', { x: 0.66, y: 0.84, dir: 'left', wave: true }],
      [12, 14, 'walk', { x0: 0.66, x1: 0.88, y: 0.84 }],
    ],
  };
  // Hiệu ứng gắn với mốc thời gian (bắn ra đúng một lần mỗi vòng)
  const EVENTS = [
    [1.9, 'pop', 0.22, 0.5, '☁️ Bay!'], [1.9, 'puff', 0.22, 0.8],
    [3.3, 'ring', 0.5, 0.6], [3.55, 'burst', 0.7, 0.6, '#19e3ff'], [3.55, 'pop', 0.7, 0.36, '⚡ Flash!'],
    [5.15, 'impact', 0.73, 0.5], [5.15, 'pop', 0.73, 0.32, 'BỐP!'], [5.15, 'shake'],
    [5.75, 'land', 0.86, 0.84], [6.2, 'land', 0.42, 0.8],
    [8.1, 'puff', 0.86, 0.84], [8.1, 'pop', 0.8, 0.5, '🕊️ Khinh công'], [8.45, 'burst', 0.5, 0.6, '#ffe14d'],
    [9.8, 'land', 0.4, 0.8], [10.2, 'land', 0.38, 0.8], [11.2, 'land', 0.66, 0.84],
  ];
  const ease = k => k * k * (3 - 2 * k), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // Trạng thái một nhân vật tại thời điểm t (giây trong vòng)
  function stateOf(name, t) {
    const segs = SCRIPT[name]; let s = segs[segs.length - 1];
    for (const sg of segs) if (t >= sg[0] && t < sg[1]) { s = sg; break; }
    const [t0, t1, kind, p] = s, k = clamp((t - t0) / (t1 - t0), 0, 1);
    const st = { kind, x: 0, y: 0, alt: 0, dir: p.dir || 'down', moving: false, sx: 1, sy: 1, k, p };
    switch (kind) {
      case 'idle': case 'charge': st.x = p.x; st.y = p.y; break;
      case 'walk': st.x = p.x0 + (p.x1 - p.x0) * k; st.y = p.y; st.moving = true; st.dir = p.x1 > p.x0 ? 'right' : 'left'; break;
      case 'jump': {
        st.x = p.x0 + (p.x1 - p.x0) * k; st.y = p.y; st.alt = Math.sin(Math.PI * k) * p.h; st.dir = p.x1 >= p.x0 ? 'right' : 'left';
        const sq = k < 0.2 ? 1 - k / 0.2 : k > 0.85 ? (k - 0.85) / 0.15 : 0; st.sx = 1 + 0.12 * sq; st.sy = 1 - 0.1 * sq; break;
      }
      case 'leap': st.x = p.x0 + (p.x1 - p.x0) * k; st.y = p.y0 + (p.y1 - p.y0) * k; st.alt = Math.sin(Math.PI * k) * p.h; st.dir = p.back ? 'right' : 'left'; if (p.back) st.spin = k; break;
      case 'fly': {
        const up = ease(clamp(k / 0.18, 0, 1)), down = ease(clamp((1 - k) / 0.16, 0, 1));
        st.x = p.x0 + (p.x1 - p.x0) * ease(k); st.y = p.y; st.alt = p.alt * Math.min(up, down) + Math.sin(t * 3.2) * 0.012 * Math.min(up, down);
        st.dir = 'right'; st.moving = k > 0.1 && k < 0.9; st.cloud = true; break;
      }
      case 'glide': { // vọt lên rất nhanh rồi lướt xuống chậm, như khinh công trong game
        const rise = 0.16; st.alt = k < rise ? p.alt * (1 - Math.pow(1 - k / rise, 3)) : p.alt * Math.pow(1 - (k - rise) / (1 - rise), 1.2);
        st.x = p.x0 + (p.x1 - p.x0) * (k < rise ? k * 0.3 : 0.3 * rise + (k - rise) / (1 - rise) * (1 - 0.3 * rise)); st.y = p.y; st.dir = 'left'; st.glide = true; break;
      }
      case 'dash': st.x = p.x0 + (p.x1 - p.x0) * ease(k); st.y = p.y; st.dir = p.x1 > p.x0 ? 'right' : 'left'; st.dash = true; break;
      case 'bump': st.x = p.x0 + (p.x1 - p.x0) * (1 - Math.pow(1 - k, 3)); st.y = p.y; st.alt = Math.sin(Math.PI * k) * 0.04; st.sx = 1 + 0.15 * (1 - k); st.sy = 1 - 0.12 * (1 - k); break;
    }
    return st;
  }

  // ---------- bầu trời theo giờ thật ----------
  const SKY = [ // giờ, màu trên, màu dưới, màu biển, độ sáng cỏ
    [0, '#0d1240', '#2a2470', '#24407a', 0.55], [5, '#2a2a7a', '#e98bb2', '#5a7ac0', 0.7], [6.5, '#7cc6ff', '#ffd6b8', '#6bb8ea', 0.9],
    [9, '#8fd4ff', '#dff3ff', '#6bc0ee', 1], [16, '#8fd4ff', '#e6f6ff', '#6bc0ee', 1], [18, '#6a6ad6', '#ffb27a', '#5a8fd0', 0.85],
    [19.3, '#2a2470', '#c0508a', '#34508a', 0.65], [21, '#0d1240', '#2a2470', '#24407a', 0.55], [24, '#0d1240', '#2a2470', '#24407a', 0.55],
  ];
  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, k) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',')})`; };
  function skyNow(d = new Date()) {
    const hr = d.getHours() + d.getMinutes() / 60;
    let i = 0; while (i < SKY.length - 2 && hr >= SKY[i + 1][0]) i++;
    const a = SKY[i], b = SKY[i + 1], k = ease(clamp((hr - a[0]) / (b[0] - a[0]), 0, 1));
    return { top: mix(a[1], b[1], k), bot: mix(a[2], b[2], k), sea: mix(a[3], b[3], k), lum: a[4] + (b[4] - a[4]) * k, hr };
  }

  // ---------- bộ đệm ----------
  let bg = null, bgKey = '', cloudSpr = [];
  function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
  function buildBg(w, h, sky) {
    const c = makeCanvas(w, h), g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, h * 0.45); gr.addColorStop(0, sky.top); gr.addColorStop(1, sky.bot);
    g.fillStyle = gr; g.fillRect(0, 0, w, h * 0.46);
    const night = sky.lum < 0.75;
    if (night) { g.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { const x = (i * 137.5 % 100) / 100 * w, y = (i * 59 % 100) / 100 * h * 0.34; g.globalAlpha = 0.35 + (i % 5) * 0.12; g.fillRect(x, y, 1.6, 1.6); } g.globalAlpha = 1; }
    // mặt trời / mặt trăng theo giờ
    const day = sky.hr >= 6 && sky.hr < 18.5, p = day ? (sky.hr - 6) / 12.5 : ((sky.hr + 24 - 18.5) % 24) / 11.5;
    const ox = w * (0.1 + 0.8 * p), oy = h * (0.36 - Math.sin(Math.PI * clamp(p, 0, 1)) * 0.27), r = h * (day ? 0.06 : 0.045);
    const glow = g.createRadialGradient(ox, oy, r * 0.4, ox, oy, r * 3); glow.addColorStop(0, day ? 'rgba(255,240,170,.55)' : 'rgba(200,220,255,.35)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(ox, oy, r * 3, 0, 7); g.fill();
    g.fillStyle = day ? '#fff3a8' : '#eef3ff'; g.beginPath(); g.arc(ox, oy, r, 0, 7); g.fill();
    if (!day) { g.fillStyle = sky.top; g.beginPath(); g.arc(ox + r * 0.45, oy - r * 0.2, r * 0.85, 0, 7); g.fill(); }
    g.fillStyle = sky.sea; g.fillRect(0, h * 0.36, w, h * 0.1);
    g.fillStyle = night ? '#c9b98c' : '#fbebb8'; g.fillRect(0, h * 0.44, w, h * 0.05);
    const grass = g.createLinearGradient(0, h * 0.48, 0, h); grass.addColorStop(0, mix('#a6e07f', '#3c6a52', 1 - sky.lum)); grass.addColorStop(1, mix('#8fd46a', '#2e5244', 1 - sky.lum));
    g.fillStyle = grass; g.fillRect(0, h * 0.48, w, h);
    for (let i = 0; i < 34; i++) { // hoa
      const fx = ((i * 97) % 100) / 100 * w, fy = h * (0.52 + ((i * 53) % 46) / 100);
      g.fillStyle = ['#ff8fb1', '#fff', '#ffd84d', '#c6b3ff'][i % 4]; g.globalAlpha = 0.55 + sky.lum * 0.45;
      g.beginPath(); g.arc(fx, fy, h * 0.008, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    return c;
  }
  function buildClouds(h) {
    cloudSpr = [0.9, 1.25, 0.7].map(sz => {
      const r = h * 0.045 * sz, c = makeCanvas(Math.ceil(r * 5.2), Math.ceil(r * 2.6)), g = c.getContext('2d'), cx = c.width / 2, cy = c.height * 0.58;
      g.fillStyle = '#fff';
      for (const [dx, dy, rr] of [[0, 0, 1], [0.95, 0.15, 0.78], [-0.95, 0.15, 0.72], [0.45, -0.45, 0.7], [-0.4, -0.35, 0.6]]) { g.beginPath(); g.arc(cx + dx * r, cy + dy * r, rr * r, 0, 7); g.fill(); }
      return c;
    });
  }

  // ---------- hiệu ứng ----------
  const parts = []; let shakeT = 0;
  function fire(ev, w, h, sc) {
    const [, kind, nx, ny, extra] = ev, x = nx * w, y = ny * h;
    if (kind === 'shake') { shakeT = 0.35; return; }
    if (kind === 'pop') parts.push({ k: 'text', x: clamp(x, 72 * sc, w - 72 * sc), y, t: 0, life: 1.1, text: extra });
    else if (kind === 'puff' || kind === 'land') for (let i = 0; i < (kind === 'land' ? 6 : 9); i++) { const a = Math.PI * (i / 8) + Math.PI; parts.push({ k: 'puff', x, y, vx: Math.cos(a) * (34 + i * 5) * sc, vy: -Math.abs(Math.sin(a)) * 14 * sc - 4 * sc, t: 0, life: 0.55, r: (2.2 + (i % 3)) * sc }); }
    else if (kind === 'ring') parts.push({ k: 'ring', x, y, t: 0, life: 0.45, c: '#ffe14d' });
    else if (kind === 'burst') { parts.push({ k: 'ring', x, y: y - 20 * sc, t: 0, life: 0.4, c: extra }); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; parts.push({ k: 'spark', x, y: y - 20 * sc, vx: Math.cos(a) * 140 * sc, vy: Math.sin(a) * 140 * sc, t: 0, life: 0.45, c: extra }); } }
    else if (kind === 'impact') { parts.push({ k: 'star', x, y, t: 0, life: 0.5 }); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; parts.push({ k: 'spark', x, y, vx: Math.cos(a) * 170 * sc, vy: Math.sin(a) * 170 * sc - 40 * sc, t: 0, life: 0.55, c: ['#ffe14d', '#ff2d95', '#fff'][i % 3] }); } }
  }
  function drawParts(g, dt, sc) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.t += dt; const k = p.t / p.life; if (k >= 1) { parts.splice(i, 1); continue; }
      g.globalAlpha = (1 - k) * (p.k === 'puff' ? 0.7 : 1);
      if (p.k === 'puff') { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y, p.r * (1 + k), 0, 7); g.fill(); }
      else if (p.k === 'spark') { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 220 * sc * dt; g.strokeStyle = p.c; g.lineWidth = 3 * sc; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); g.stroke(); }
      else if (p.k === 'ring') { g.strokeStyle = p.c; g.lineWidth = 4 * sc * (1 - k); g.beginPath(); g.ellipse(p.x, p.y, (10 + k * 46) * sc, (4 + k * 16) * sc, 0, 0, 7); g.stroke(); }
      else if (p.k === 'star') { const r = (16 + k * 26) * sc; g.fillStyle = '#ffe14d'; g.strokeStyle = '#ff2d95'; g.lineWidth = 3 * sc; g.beginPath(); for (let j = 0; j < 16; j++) { const a = j * Math.PI / 8, rr = j % 2 ? r * 0.45 : r; g.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke(); }
      else if (p.k === 'text') {
        const s = (k < 0.2 ? 0.6 + k * 2.4 : 1.08 - (k - 0.2) * 0.1) * sc;
        g.save(); g.translate(p.x, p.y - k * 18 * sc); g.scale(s, s); g.font = '900 17px "Baloo 2", "Nunito", system-ui, sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round';
        g.lineWidth = 5; g.strokeStyle = '#5a2a4a'; g.strokeText(p.text, 0, 0); g.fillStyle = '#fff'; g.fillText(p.text, 0, 0); g.restore();
      }
    }
    g.globalAlpha = 1;
  }

  // ---------- vẽ một nhân vật ----------
  const trails = { cat: [], straw: [], bunny: [] };
  function drawActor(g, name, st, w, h, sc, time) {
    const x = st.x * w, gy = st.y * h, lift = st.alt * h, look = LOOKS[name];
    // bóng dưới đất co lại theo độ cao
    const k = 1 - Math.min(0.6, lift / (h * 0.4));
    g.fillStyle = `rgba(60,40,70,${0.22 * k})`; g.beginPath(); g.ellipse(x, gy, 10 * sc * k, 3.6 * sc * k, 0, 0, 7); g.fill();
    // bóng mờ khi flash
    const tr = trails[name];
    if (st.dash) { tr.push({ x, y: gy, a: 1 }); if (tr.length > 7) tr.shift(); }
    for (const gh of tr) { gh.a -= 0.06; if (gh.a <= 0) continue; g.globalAlpha = gh.a * 0.45; CHAR_SHADOW = false; drawChar(g, gh.x, gh.y, look, st.dir, time, false, sc); CHAR_SHADOW = true; }
    g.globalAlpha = 1; while (tr.length && tr[0].a <= 0) tr.shift();
    // tụ lực: vòng sáng + hạt bay lên
    if (st.kind === 'charge') {
      const p = st.k, r = (12 + p * 10) * sc;
      g.strokeStyle = `rgba(255,225,77,${0.5 + p * 0.5})`; g.lineWidth = 3 * sc; g.beginPath(); g.ellipse(x, gy, r, r * 0.36, 0, 0, 7); g.stroke();
      for (let i = 0; i < 5; i++) { const a = time * 4 + i * 1.26, yy = gy - ((time * 60 + i * 13) % 40) * sc; g.fillStyle = '#ffe14d'; g.globalAlpha = 0.8; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.8, yy, 2 * sc, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
    // gió khi lướt / bay
    if (st.glide || (st.cloud && st.moving)) {
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2 * sc;
      for (let i = 0; i < 4; i++) { const off = ((time * 3 + i * 0.27) % 1), yy = gy - lift - (8 + i * 10) * sc, dx = (st.dir === 'right' ? -1 : 1); g.globalAlpha = 1 - off; g.beginPath(); g.moveTo(x + dx * (14 + off * 30) * sc, yy); g.lineTo(x + dx * (30 + off * 30) * sc, yy); g.stroke(); }
      g.globalAlpha = 1;
    }
    g.save(); g.translate(x, gy - lift);
    if (st.spin) g.rotate(Math.sin(st.spin * Math.PI) * 0.5);
    g.scale(sc * st.sx, sc * st.sy);
    if (st.cloud && typeof drawCloudRide === 'function') drawCloudRide(g, time, st.moving, false);
    CHAR_SHADOW = false;
    drawChar(g, 0, 0, look, st.dir, time + (name === 'straw' ? 1 : name === 'bunny' ? 2 : 0), st.moving, 1);
    CHAR_SHADOW = true;
    if (st.cloud && typeof drawCloudRide === 'function') drawCloudRide(g, time, st.moving, true);
    // vẫy tay: trái tim nhỏ bay lên
    if (st.p.wave) { const hk = (time * 0.8 + st.x) % 1; g.globalAlpha = 1 - hk; g.font = '12px system-ui'; g.textAlign = 'center'; g.fillText('💗', 10, -58 - hk * 22); g.globalAlpha = 1; }
    // choáng: sao xoay trên đầu
    if (st.p.dizzy) for (let i = 0; i < 3; i++) { const a = time * 5 + i * 2.1; g.fillStyle = '#ffe14d'; g.font = '10px system-ui'; g.textAlign = 'center'; g.fillText('★', Math.cos(a) * 12, -60 + Math.sin(a) * 4); }
    g.restore();
  }

  // ---------- vòng vẽ, tối ưu theo máy ----------
  let raf = 0, visible = true, last = 0, prevT = -1, quality = 1, ema = 4, skipOdd = false, odd = false, timer = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let canvas, g, home;
  function size() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2) * quality;
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; bgKey = ''; }
  }
  function render(now, dt) {
    size();
    const w = canvas.width, h = canvas.height, sc = h / 185;
    const sky = skyNow(), key = `${w}x${h}|${Math.floor(sky.hr * 12)}`; // vẽ lại nền mỗi 5 phút hoặc khi đổi kích thước
    if (key !== bgKey) { bgKey = key; bg = buildBg(w, h, sky); buildClouds(h); }
    const t = still ? 3.45 : (now / 1000) % L;
    if (!still && prevT >= 0) { for (const ev of EVENTS) { const et = ev[0]; if ((prevT < et && t >= et) || (t < prevT && (et > prevT || et <= t))) fire(ev, w, h, sc); } }
    prevT = t;
    g.save();
    if (shakeT > 0) { shakeT -= dt; const m = shakeT * 14 * sc; g.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m); }
    g.drawImage(bg, 0, 0);
    // mây trôi theo đồng hồ thật (mọi người xem cùng lúc thấy mây ở cùng chỗ)
    const sec = Date.now() / 1000;
    g.globalAlpha = 0.55 + sky.lum * 0.4;
    cloudSpr.forEach((spr, i) => { const speed = (8 + i * 5) * sc, span = w + spr.width * 2, cx = ((sec * speed + i * 977) % span) - spr.width; g.drawImage(spr, cx, h * (0.05 + i * 0.085)); });
    g.globalAlpha = 1;
    // sóng biển lấp lánh
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5 * sc;
    for (let i = 0; i < 6; i++) { const x = ((i * 0.19 + sec * 0.015) % 1) * w, y = h * (0.385 + (i % 3) * 0.022); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 8 * sc, y - 3 * sc, x + 16 * sc, y); g.stroke(); }
    // nhân vật theo chiều sâu (y mặt đất)
    const actors = Object.keys(SCRIPT).map(n => [n, stateOf(n, t)]).sort((a, b) => a[1].y - b[1].y);
    for (const [n, st] of actors) drawActor(g, n, st, w, h, sc, now / 1000);
    drawParts(g, dt, sc);
    g.restore();
  }
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden || home.classList.contains('hidden')) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    if (skipOdd && (odd = !odd)) { raf = requestAnimationFrame(frame); return; } // máy chậm: 30 hình/giây
    const t0 = performance.now(); render(now, skipOdd ? dt * 2 : dt); const cost = performance.now() - t0;
    ema += (cost - ema) * 0.05;
    if (now - timer > 1500) { // tự chỉnh chất lượng mỗi 1,5 giây
      timer = now;
      if (ema > 9 && quality > 0.5) { quality = Math.max(0.5, quality - 0.15); bgKey = ''; }
      else if (ema > 9) skipOdd = true;
      else if (ema < 3 && skipOdd) skipOdd = false;
      else if (ema < 3 && quality < 1) { quality = Math.min(1, quality + 0.1); bgKey = ''; }
    }
    if (!still) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf && canvas) { last = 0; raf = requestAnimationFrame(frame); } }
  window.startHeroArt = () => {
    if (!canvas) {
      canvas = document.getElementById('heroArt'); if (!canvas) return;
      home = document.getElementById('home') || canvas.closest('section') || canvas.parentElement; // website quán: mục Trò chơi
      clearTimeout(liveT); liveT = setTimeout(pollLive, 300);
      g = canvas.getContext('2d');
      if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) kick(); }).observe(canvas);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
      addEventListener('resize', () => { bgKey = ''; if (still) kick(); });
      if (still) setInterval(() => { bgKey = ''; kick(); }, 300000); // giảm chuyển động: chỉ vẽ lại khi trời đổi màu
    }
    kick();
  };

  // ---------- số người đang online + độ trễ (chỉ khi chạy server thật) ----------
  let liveT = 0;
  async function pollLive() {
    clearTimeout(liveT);
    const el = document.getElementById('heroLive'); if (!el || !home || home.classList.contains('hidden') || document.hidden) { liveT = setTimeout(pollLive, 30000); return; }
    try {
      const t0 = performance.now(), r = await fetch('/api/stats', { cache: 'no-store' }), ms = Math.round(performance.now() - t0);
      if (!r.ok) throw 0; const s = await r.json(); if (!Number.isFinite(s.online)) throw 0;
      el.textContent = `🟢 ${s.online} người đang online · độ trễ ${ms} ms`; el.classList.remove('hidden');
      liveT = setTimeout(pollLive, 30000);
    } catch { el.classList.add('hidden'); } // bản chơi thử không có server: ẩn đi, không thử lại
  }
  addEventListener('load', () => { home = home || document.getElementById('home'); setTimeout(pollLive, 800); });
})();
