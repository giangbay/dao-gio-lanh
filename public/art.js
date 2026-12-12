'use strict';
// =============================================================
//  Đồ họa phong cách chibi / anime pastel (vẽ bằng canvas)
//  Dùng các biến toàn cục của game.js: ctx, cam, TS, T, map, houses, info, ents...
// =============================================================
const TAU = Math.PI * 2;
const OUT = '#5b3a4a';            // màu viền chung, nâu mận ấm thay cho đen
const BUBBLE_FONT = '"Nunito", system-ui, sans-serif';

// Hình chữ nhật bo góc: tô + viền
function blob(g, x, y, w, h, r, fill, stroke = OUT, lw = 1.4) {
  g.beginPath(); g.roundRect(x, y, w, h, r);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); }
}
function disc(g, x, y, r, fill, stroke = OUT, lw = 1.4) {
  g.beginPath(); g.arc(x, y, r, 0, TAU);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); }
}
function oval(g, x, y, rx, ry, fill, stroke = null, lw = 1.2, rot = 0) {
  g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); }
}
function star(g, x, y, r, fill) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = 1.2; g.strokeStyle = OUT; g.stroke();
}
function heart(g, x, y, s, fill) {
  g.beginPath(); g.moveTo(x, y + s * 0.9);
  g.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.7, y - s * 1.2, x, y - s * 0.4);
  g.bezierCurveTo(x + s * 0.7, y - s * 1.2, x + s * 1.6, y - s * 0.2, x, y + s * 0.9);
  g.fillStyle = fill; g.fill();
}

// ---------------- Nhân vật chibi (đầu to, mắt to) ----------------
function drawChar(g, x, y, look, dir, anim, moving, scale = 1) {
  g.save(); g.translate(x, y); g.scale(scale, scale);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const s = moving ? Math.sin(anim * 12) : 0;
  const bob = moving ? Math.abs(Math.sin(anim * 12)) * 2 : Math.sin(performance.now() / 600 + x) * 0.4;
  const blink = (performance.now() + x * 37) % 3700 < 140;
  oval(g, 0, 0, 9, 3.4, 'rgba(90,50,80,0.22)');
  // chân
  blob(g, -5.5, -8 + s * 1.5, 4.6, 8 - s * 1.5, 2, look.pants);
  blob(g, 0.9, -8 - s * 1.5, 4.6, 8 + s * 1.5, 2, look.pants);
  g.translate(0, -bob);
  // tay phía sau (đi ngang)
  const side = dir === 'left' || dir === 'right';
  // thân
  blob(g, -6.5, -18, 13, 11, 5, look.shirt);
  g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.roundRect(-4.5, -16.5, 4, 3, 1.5); g.fill();
  // tay
  if (side) disc(g, -s * 3, -12.5, 2.7, look.skin);
  else { disc(g, -8.3, -12.5 - s * 1.2, 2.7, look.skin); disc(g, 8.3, -12.5 + s * 1.2, 2.7, look.skin); }
  // tóc phía sau + hai lọn bên
  const hair = look.hair, hairHi = shade(hair, 1.45);
  const HX = 0, HY = -26;
  if (dir !== 'up') {
    disc(g, HX, HY - 0.5, 12.3, hair);
    if (!side) { disc(g, -11, -20, 3.6, hair); disc(g, 11, -20, 3.6, hair); }
    else { disc(g, dir === 'left' ? 8.5 : -8.5, -19.5, 4, hair); }
  }
  // đầu
  disc(g, HX, HY, 11, look.skin);
  if (dir === 'up') {
    disc(g, HX, HY - 0.5, 12.3, hair);
    g.strokeStyle = hairHi; g.lineWidth = 1.5; g.beginPath(); g.arc(-3, -29, 6, Math.PI * 1.1, Math.PI * 1.6); g.stroke();
  } else {
    // mái tóc (tóc mái răng cưa)
    const ox = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
    g.beginPath();
    g.moveTo(-11.8, -25); g.arc(0, -26, 11.8, Math.PI, TAU);
    g.lineTo(11.8, -25); g.lineTo(9, -19.5);
    g.lineTo(5.5 + ox, -24); g.lineTo(2 + ox, -18.8); g.lineTo(-1.5 + ox, -24);
    g.lineTo(-5 + ox, -19.5); g.lineTo(-8.5, -23.5); g.closePath();
    g.fillStyle = hair; g.fill(); g.lineWidth = 1.4; g.strokeStyle = OUT; g.stroke();
    g.strokeStyle = hairHi; g.lineWidth = 1.6; g.beginPath(); g.arc(-3, -30, 7, Math.PI * 1.15, Math.PI * 1.55); g.stroke();
    // mắt to long lanh
    const xs = dir === 'down' ? [-4.5, 4.5] : dir === 'left' ? [-7, -1.4] : [1.4, 7];
    const iris = shade(hair, 2.0);
    for (const ex of xs) {
      if (blink) { g.strokeStyle = OUT; g.lineWidth = 1.5; g.beginPath(); g.moveTo(ex - 2, -22.5); g.quadraticCurveTo(ex, -21, ex + 2, -22.5); g.stroke(); continue; }
      oval(g, ex, -22.3, 2.5, 3.4, '#2b1d2e');
      oval(g, ex, -21.8, 1.8, 2.6, iris);
      disc(g, ex - 0.8, -23.4, 0.95, '#fff', null);
      disc(g, ex + 0.9, -21, 0.5, '#fff', null);
    }
    // má hồng + miệng cười
    oval(g, xs[0] - 1.8, -18.3, 2.3, 1.3, 'rgba(255,110,150,0.45)');
    oval(g, xs[1] + 1.8, -18.3, 2.3, 1.3, 'rgba(255,110,150,0.45)');
    g.strokeStyle = OUT; g.lineWidth = 1.1; g.beginPath(); g.arc((xs[0] + xs[1]) / 2, -18.6, 1.5, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  }
  drawHat(g, look.hat, dir, look);
  g.restore();
}

function drawHat(g, hat, dir, look) {
  g.lineJoin = 'round';
  switch (hat) {
    case 'straw': {
      oval(g, 0, -34, 16, 4.5, '#f6dc8a', OUT);
      g.beginPath(); g.moveTo(-9, -35); g.lineTo(0, -50); g.lineTo(9, -35); g.closePath(); g.fillStyle = '#f9e5a0'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = OUT; g.stroke();
      g.strokeStyle = '#ff8fb1'; g.lineWidth = 2; g.beginPath(); g.moveTo(-8, -37); g.lineTo(8, -37); g.stroke(); break;
    }
    case 'cap': {
      g.beginPath(); g.arc(0, -28, 11.8, Math.PI, TAU); g.closePath(); g.fillStyle = '#ff6b81'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = OUT; g.stroke();
      if (dir !== 'up') { const vx = dir === 'left' ? -8 : dir === 'right' ? 8 : 0; oval(g, vx, -28, dir === 'down' ? 11 : 6.5, 2.6, '#e8506a', OUT); }
      disc(g, 0, -39.5, 1.8, '#fff', OUT, 1); break;
    }
    case 'wizard': {
      oval(g, 0, -34, 16, 4.5, '#6b4fd1', OUT);
      g.beginPath(); g.moveTo(-10.5, -35); g.quadraticCurveTo(-2, -47, 6, -62); g.quadraticCurveTo(8, -48, 10.5, -35); g.closePath(); g.fillStyle = '#7c5ce0'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = OUT; g.stroke();
      star(g, 0, -43, 3.4, '#ffe066'); break;
    }
    case 'crown': {
      g.beginPath(); g.moveTo(-9, -36); g.lineTo(-10, -47); g.lineTo(-4.5, -42); g.lineTo(0, -49); g.lineTo(4.5, -42); g.lineTo(10, -47); g.lineTo(9, -36); g.closePath();
      g.fillStyle = '#ffd84d'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = OUT; g.stroke();
      disc(g, 0, -40, 1.8, '#ff6b81', OUT, 1); disc(g, -5.5, -39.5, 1.2, '#7ad7ff', null); disc(g, 5.5, -39.5, 1.2, '#7ad7ff', null); break;
    }
    case 'flower': {
      const cols = ['#ff8fb1', '#ffe066', '#fff', '#b79cf2', '#8fe3c0'];
      for (let i = 0; i < 8; i++) {
        const a = Math.PI * 1.02 + (i / 7) * Math.PI * 0.96;
        const fx_ = Math.cos(a) * 11.4, fy_ = -26 + Math.sin(a) * 11.6;
        disc(g, fx_, fy_, 3, cols[i % cols.length], OUT, 1);
        disc(g, fx_, fy_, 0.9, '#ffb454', null);
      } break;
    }
    case 'cat': {
      for (const sg of [-1, 1]) {
        g.beginPath(); g.moveTo(sg * 3.5, -36.5); g.lineTo(sg * 11, -34); g.lineTo(sg * 10, -46.5); g.closePath(); g.fillStyle = look.hair; g.fill(); g.lineWidth = 1.4; g.strokeStyle = OUT; g.stroke();
        g.beginPath(); g.moveTo(sg * 5.5, -36.5); g.lineTo(sg * 9.5, -35.5); g.lineTo(sg * 9.2, -42); g.closePath(); g.fillStyle = '#ffb3c9'; g.fill();
      } break;
    }
    case 'bunny': {
      for (const sg of [-1, 1]) {
        oval(g, sg * 5.5, -47, 3.4, 9.5, '#fff', OUT, 1.4, sg * 0.18);
        oval(g, sg * 5.5, -46.5, 1.6, 6.5, '#ffb3c9', null, 1, sg * 0.18);
      } break;
    }
    case 'bear': {
      for (const sg of [-1, 1]) { disc(g, sg * 9, -35.5, 4.4, '#c98f5a'); disc(g, sg * 9, -35.5, 2.2, '#ffd9b8', null); } break;
    }
    case 'ribbon': {
      const bx = 8, by = -35;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + 8, by - 5); g.lineTo(bx + 8, by + 5); g.closePath(); g.fillStyle = '#ff7eb3'; g.fill(); g.lineWidth = 1.3; g.strokeStyle = OUT; g.stroke();
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - 8, by - 5); g.lineTo(bx - 8, by + 5); g.closePath(); g.fill(); g.stroke();
      disc(g, bx, by, 2.4, '#ff4f93'); break;
    }
    case 'star': {
      star(g, -7, -34, 4.5, '#ffe066'); star(g, -1.5, -38, 2.2, '#fff6b0'); break;
    }
  }
}

// ---------------- Nền đất (màu pastel) ----------------
// T và hash nằm trong game.js (nạp sau), nên khởi tạo trễ ở lần vẽ đầu tiên
let GROUND = null, GRASSY = null;
function initArt() {
  GROUND = { [T.SAND]: ['#fbebb8', '#f6e3a6'], [T.GRASS]: ['#a6e07f', '#9cd876'], [T.ROAD]: ['#f3d9b1', '#eed0a5'], [T.PLAZA]: ['#f6e7e3', '#efdcd9'] };
  GRASSY = new Set([T.GRASS, T.TREE, T.STUMP, T.FLOWER, T.ROCK, T.WALL, T.DOOR, T.MUSHROOM, T.BUSH]);
}
function drawGround(x, y, t, time) {
  if (!GROUND) initArt();
  const px = x * TS - cam.x, py = y * TS - cam.y;
  const r = hash(x, y);
  if (t === T.WATER || t === T.BRIDGE) {
    ctx.fillStyle = (x + y) % 2 ? '#74c8f2' : '#6bc0ee'; ctx.fillRect(px, py, TS, TS);
    if (t === T.WATER) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      const o = Math.sin(time * 1.6 + x * 0.7 + y * 1.3) * 4;
      if (r < 0.4) { ctx.beginPath(); ctx.moveTo(px + 6 + o, py + 12 + r * 10); ctx.quadraticCurveTo(px + 11 + o, py + 8 + r * 10, px + 16 + o, py + 12 + r * 10); ctx.stroke(); }
      // bọt sóng ven bờ
      const foam = 0.5 + Math.sin(time * 2 + x + y) * 0.2;
      ctx.fillStyle = `rgba(255,255,255,${foam})`;
      const land = (a, b) => { const n = tileAt(a, b); return n !== T.WATER && n !== T.BRIDGE; };
      if (land(x, y - 1)) ctx.fillRect(px, py, TS, 4);
      if (land(x, y + 1)) ctx.fillRect(px, py + TS - 4, TS, 4);
      if (land(x - 1, y)) ctx.fillRect(px, py, 4, TS);
      if (land(x + 1, y)) ctx.fillRect(px + TS - 4, py, 4, TS);
      return;
    }
    // cầu gỗ
    ctx.fillStyle = '#d9a066'; ctx.fillRect(px, py, TS, TS);
    ctx.fillStyle = '#b97f48';
    for (let i = 0; i < 4; i++) ctx.fillRect(px, py + i * 8 + 7, TS, 1.5);
    ctx.fillStyle = '#fff3d6'; ctx.fillRect(px, py, 3, TS); ctx.fillRect(px + TS - 3, py, 3, TS);
    return;
  }
  const base = GROUND[t] || GROUND[T.GRASS];
  ctx.fillStyle = base[(x + y) % 2 === 0 ? 0 : 1]; ctx.fillRect(px, py, TS, TS);
  if (GRASSY.has(t)) {
    if (r > 0.62) { // cỏ túm
      const gx = px + 5 + (r * 61 % 1) * 20, gy = py + 8 + (r * 97 % 1) * 16;
      ctx.strokeStyle = '#7fc760'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(gx - 3, gy + 3); ctx.lineTo(gx - 4, gy - 2); ctx.moveTo(gx, gy + 3); ctx.lineTo(gx, gy - 4); ctx.moveTo(gx + 3, gy + 3); ctx.lineTo(gx + 4, gy - 2); ctx.stroke();
    } else if (r < 0.07) { // hoa cúc nhỏ
      const gx = px + 6 + r * 200 % 20, gy = py + 8 + (r * 331 % 1) * 16;
      for (let i = 0; i < 4; i++) disc(ctx, gx + Math.cos(i * 1.57) * 2.2, gy + Math.sin(i * 1.57) * 2.2, 1.6, '#fff', null);
      disc(ctx, gx, gy, 1.3, '#ffd23f', null);
    }
  }
  if (t === T.SAND && r > 0.8) { ctx.fillStyle = '#e8d08a'; ctx.fillRect(px + r * 22, py + (r * 53 % 1) * 24, 2, 2); }
  if (t === T.ROAD && r > 0.55) { oval(ctx, px + 6 + r * 18, py + 6 + (r * 71 % 1) * 20, 2.4, 1.6, '#e0c08e'); }
  if (t === T.PLAZA) { ctx.strokeStyle = 'rgba(255,143,177,0.28)'; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1); }
  if (t === T.FLOWER) {
    const cols = ['#ff8fb1', '#ffd23f', '#ffffff', '#b79cf2', '#ff9f5a'];
    for (let i = 0; i < 4; i++) {
      const rr = hash(x * 7 + i, y * 3 + i), fx_ = px + 7 + rr * 18, fy_ = py + 7 + hash(x + i, y * 5) * 18;
      ctx.strokeStyle = '#6cb552'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(fx_, fy_); ctx.lineTo(fx_, fy_ + 6); ctx.stroke();
      const c = cols[Math.floor(rr * 5)];
      for (let k = 0; k < 5; k++) disc(ctx, fx_ + Math.cos(k * 1.257) * 2.6, fy_ + Math.sin(k * 1.257) * 2.6, 2, c, null);
      disc(ctx, fx_, fy_, 1.5, '#ffe066', null);
    }
  }
  if (t === T.STUMP) {
    oval(ctx, px + 16, py + 21, 8, 5.5, '#b57a4a', OUT, 1.4);
    oval(ctx, px + 16, py + 18.5, 7, 4, '#f0cf9b', OUT, 1.2);
    ctx.strokeStyle = '#d4a86e'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(px + 16, py + 18.5, 3.5, 2, 0, 0, TAU); ctx.stroke();
  }
  if (t === T.MUSHROOM) { drawMushroom(px + 12, py + 24, 1); drawMushroom(px + 22, py + 20, 0.7); }
  if (t === T.SHELL) { drawShell(px + 16, py + 20 + Math.sin(time * 2 + x) * 0.6); }
}
function drawMushroom(px, py, s) {
  ctx.save(); ctx.translate(px, py); ctx.scale(s, s);
  blob(ctx, -3, -8, 6, 9, 3, '#fff3df');
  ctx.beginPath(); ctx.arc(0, -8, 8.5, Math.PI, TAU); ctx.closePath(); ctx.fillStyle = '#ff6b81'; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = OUT; ctx.stroke();
  disc(ctx, -3.5, -11.5, 1.6, '#fff', null); disc(ctx, 3, -13, 1.3, '#fff', null); disc(ctx, 4.5, -9.5, 1.1, '#fff', null);
  ctx.restore();
}
function drawShell(px, py) {
  ctx.beginPath(); ctx.moveTo(px - 8, py + 5); ctx.quadraticCurveTo(px - 11, py - 7, px, py - 8); ctx.quadraticCurveTo(px + 11, py - 7, px + 8, py + 5); ctx.closePath();
  ctx.fillStyle = '#ffc9dc'; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = OUT; ctx.stroke();
  ctx.strokeStyle = '#ff9fbf'; ctx.lineWidth = 1.2; ctx.beginPath();
  for (const k of [-4, 0, 4]) { ctx.moveTo(px + k * 0.4, py + 5); ctx.lineTo(px + k, py - 5); }
  ctx.stroke();
}

// ---------------- Cây, đá, bụi cây ----------------
function drawTree(x, y, time) {
  const px = x * TS - cam.x + 16, py = y * TS - cam.y + 28;
  const r = hash(x, y), sway = Math.sin(time * 1.3 + r * 10) * 1.3;
  const sakura = hash(x + 91, y + 17) > 0.8;
  oval(ctx, px, py, 14, 5, 'rgba(70,50,90,0.2)');
  blob(ctx, px - 4, py - 17, 8, 17, 3, '#b07a4c');
  const c = sakura ? { o: '#d96a95', a: '#ffc2d6', b: '#ffd9e6', c: '#fff0f5' } : { o: '#3f8a52', a: '#79d68a', b: '#9be8a0', c: '#c7f5c0' };
  ctx.lineWidth = 1.8; ctx.strokeStyle = c.o;
  disc(ctx, px - 9 + sway, py - 25, 10, c.a, c.o, 1.8);
  disc(ctx, px + 9 + sway, py - 25, 10, c.a, c.o, 1.8);
  disc(ctx, px + sway, py - 33, 13, c.a, c.o, 1.8);
  disc(ctx, px - 3 + sway, py - 36, 8, c.b, null);
  disc(ctx, px - 6 + sway, py - 39, 3.2, c.c, null);
  if (sakura) { for (let i = 0; i < 4; i++) disc(ctx, px - 10 + i * 7 + sway, py - 28 - (i % 2) * 8, 1.5, '#fff', null); }
  else { disc(ctx, px + 6 + sway, py - 30, 1.6, '#ff8fb1', null); disc(ctx, px - 8 + sway, py - 24, 1.6, '#ffd23f', null); }
}
function drawRock(x, y) {
  const px = x * TS - cam.x + 16, py = y * TS - cam.y + 27, r = hash(x, y);
  oval(ctx, px, py, 14, 5, 'rgba(70,50,90,0.2)');
  ctx.beginPath(); ctx.moveTo(px - 14, py); ctx.quadraticCurveTo(px - 15, py - 18, px - 3, py - 21); ctx.quadraticCurveTo(px + 14, py - 21, px + 14, py); ctx.closePath();
  ctx.fillStyle = r < 0.5 ? '#cfc9e6' : '#c9d3df'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = OUT; ctx.stroke();
  oval(ctx, px - 5, py - 15, 4, 2.4, 'rgba(255,255,255,0.6)', null, 1, -0.5);
  // gương mặt kawaii
  disc(ctx, px - 4.5, py - 8, 1.3, OUT, null); disc(ctx, px + 4.5, py - 8, 1.3, OUT, null);
  oval(ctx, px - 8, py - 5.5, 2, 1.1, 'rgba(255,110,150,0.5)'); oval(ctx, px + 8, py - 5.5, 2, 1.1, 'rgba(255,110,150,0.5)');
  ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px, py - 6.5, 1.5, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  if (r > 0.7) { star(ctx, px + 8, py - 18, 2.6, '#8fe3ff'); } // tinh thể lấp lánh
}
function drawBush(x, y, time) {
  const px = x * TS - cam.x + 16, py = y * TS - cam.y + 27, sway = Math.sin(time * 1.4 + x) * 0.8;
  oval(ctx, px, py, 13, 4.5, 'rgba(70,50,90,0.2)');
  disc(ctx, px - 7, py - 8, 8, '#79d68a', '#3f8a52', 1.6); disc(ctx, px + 7, py - 8, 8, '#79d68a', '#3f8a52', 1.6);
  disc(ctx, px + sway, py - 13, 9.5, '#8fe39a', '#3f8a52', 1.6);
  for (const [bx, by] of [[-6, -9], [3, -15], [8, -7], [-1, -6]]) disc(ctx, px + bx, py + by, 2.6, '#ff5c8a', OUT, 1);
}

// ---------------- Nhà ----------------
const HOUSE_STYLES = [
  { wall: '#fff0e0', roof: '#ff8fb1', roofHi: '#ffb3c9', trim: '#e0658f' },
  { wall: '#e8f5ff', roof: '#6fb7f2', roofHi: '#a3d3fa', trim: '#4a93d0' },
  { wall: '#effff0', roof: '#7fd18b', roofHi: '#a9e6b0', trim: '#4fae5d' },
  { wall: '#f6ecff', roof: '#b79cf2', roofHi: '#d3c1fa', trim: '#8c6fd6' },
  { wall: '#fff8dc', roof: '#ffb454', roofHi: '#ffd08f', trim: '#e08a1e' },
];
function drawHouse(h) {
  const st = h.st || (h.st = HOUSE_STYLES[[...h.name].reduce((a, c) => a + c.charCodeAt(0), 0) % HOUSE_STYLES.length]);
  const px = h.x * TS - cam.x, py = h.y * TS - cam.y, w = h.w * TS, hh = h.h * TS;
  oval(ctx, px + w / 2 + 4, py + hh - 1, w / 2 + 8, 9, 'rgba(70,50,90,0.2)');
  const wallTop = py + hh * 0.35;
  blob(ctx, px, wallTop, w, hh - (wallTop - py), [4, 4, 10, 10], st.wall, OUT, 2);
  // mái
  const peak = py - TS * 0.9;
  ctx.beginPath(); ctx.moveTo(px - 12, wallTop + 8); ctx.lineTo(px + w / 2, peak); ctx.lineTo(px + w + 12, wallTop + 8); ctx.closePath();
  ctx.fillStyle = st.roof; ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = 2.4; ctx.strokeStyle = OUT; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px + 8, wallTop - 4); ctx.lineTo(px + w / 2, peak + 10); ctx.lineTo(px + w / 2 - 22, peak + 22); ctx.closePath(); ctx.fillStyle = st.roofHi; ctx.fill();
  // viền mái hình sò
  for (let sx = px - 4; sx < px + w + 12; sx += 16) { disc(ctx, sx, wallTop + 7, 8, st.roof, null); }
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.6; ctx.beginPath();
  for (let sx = px - 4; sx < px + w + 12; sx += 16) ctx.arc(sx, wallTop + 7, 8, 0.05 * Math.PI, 0.95 * Math.PI);
  ctx.stroke();
  heart(ctx, px + w / 2, peak + 26, 5, '#fff');
  // cửa sổ tròn
  const night = nightAmount();
  for (const wx of [1, 4]) {
    const cx = px + wx * TS + 16, cy = wallTop + 24;
    disc(ctx, cx, cy, 10, night > 0.2 ? '#ffe08a' : '#bfe6ff', OUT, 2);
    ctx.strokeStyle = OUT; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(cx - 10, cy); ctx.lineTo(cx + 10, cy); ctx.moveTo(cx, cy - 10); ctx.lineTo(cx, cy + 10); ctx.stroke();
    blob(ctx, cx - 11, cy + 10, 22, 6, 3, '#9b6a44');
    for (let i = 0; i < 3; i++) disc(ctx, cx - 7 + i * 7, cy + 9, 2.6, ['#ff8fb1', '#ffe066', '#fff'][i], null);
  }
  // cửa vòm
  const dx = (h.doorX - h.x) * TS + px;
  blob(ctx, dx + 4, py + hh - 32, 24, 32, [12, 12, 0, 0], '#c58a5a', OUT, 2);
  disc(ctx, dx + 23, py + hh - 14, 2, '#ffe066', OUT, 1);
  // bảng tên
  ctx.font = `800 11px ${BUBBLE_FONT}`; ctx.textAlign = 'center';
  const tw = ctx.measureText(h.name).width + 14;
  blob(ctx, px + w / 2 - tw / 2, wallTop - 4, tw, 17, 8, '#fff', st.trim, 2);
  ctx.fillStyle = OUT; ctx.fillText(h.name, px + w / 2, wallTop + 8);
}
function drawLamp(l) {
  const px = l.x * TS - cam.x, py = l.y * TS - cam.y + 10, lit = nightAmount() > 0.15;
  oval(ctx, px, py, 7, 2.5, 'rgba(70,50,90,0.2)');
  blob(ctx, px - 2, py - 34, 4, 34, 2, '#8d6e8f', OUT, 1.2);
  if (lit) { const g = ctx.createRadialGradient(px, py - 42, 0, px, py - 42, 26); g.addColorStop(0, 'rgba(255,230,140,0.7)'); g.addColorStop(1, 'rgba(255,230,140,0)'); ctx.fillStyle = g; ctx.fillRect(px - 26, py - 68, 52, 52); }
  disc(ctx, px, py - 41, 6.5, lit ? '#ffe58a' : '#fff6d8', OUT, 1.6);
  oval(ctx, px - 2, py - 43, 2, 1.5, 'rgba(255,255,255,0.85)');
}

// ---------------- Tên, bong bóng chat ----------------
function pill(g, cx, cy, text, bg, fg, border) {
  g.font = `800 11.5px ${BUBBLE_FONT}`; g.textAlign = 'center';
  const tw = g.measureText(text).width + 14;
  g.beginPath(); g.roundRect(cx - tw / 2, cy - 9, tw, 18, 9); g.fillStyle = bg; g.fill();
  g.lineWidth = 1.6; g.strokeStyle = border; g.stroke();
  g.fillStyle = fg; g.fillText(text, cx, cy + 4);
}
function drawEntity(id, x, y, dir, anim, moving) {
  const p = info[id]; if (!p) return;
  const px = x * TS - cam.x, py = y * TS - cam.y;
  drawChar(ctx, px, py, p.look, dir, anim, moving);
  const top = p.look.hat === 'wizard' ? 70 : p.look.hat === 'bunny' ? 62 : 55;
  if (p.npc) pill(ctx, px, py - top, `${p.name}`, 'rgba(225,245,255,0.95)', '#2b6f9c', '#7ac4ee');
  else if (id === myId) pill(ctx, px, py - top, p.name, 'rgba(255,240,200,0.97)', '#a55a00', '#ffb454');
  else pill(ctx, px, py - top, p.name, 'rgba(255,255,255,0.93)', '#8a3b66', '#ffb3c9');
}
function drawBubble(id, x, y) {
  const b = bubbles[id];
  if (!b) return;
  if (Date.now() > b.until) { delete bubbles[id]; return; }
  const p = info[id], top = p && p.look && (p.look.hat === 'wizard' ? 70 : p.look.hat === 'bunny' ? 62 : 55);
  const px = x * TS - cam.x, py = y * TS - cam.y - (top || 55) - 14;
  ctx.font = (b.k === 'me' || b.k === 'whisper' ? 'italic ' : '') + (b.k === 'shout' ? '800 ' : '700 ') + `13px ${BUBBLE_FONT}`;
  const words = b.text.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > 190 && cur) { lines.push(cur); cur = w; } else cur = t; }
  lines.push(cur);
  const shown = lines.slice(0, 4);
  const bw = Math.max(...shown.map(l => ctx.measureText(l).width)) + 18, bh = shown.length * 16 + 10;
  const bg = b.k === 'me' ? '#f1e3ff' : b.k === 'shout' ? '#fff0d6' : b.k === 'whisper' ? '#eef2f7' : '#ffffff';
  const bd = b.k === 'me' ? '#b79cf2' : b.k === 'shout' ? '#ffa94d' : '#ffb3c9';
  ctx.beginPath(); ctx.roundRect(px - bw / 2, py - bh, bw, bh, 12); ctx.fillStyle = bg; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = bd; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px - 5, py - 1); ctx.lineTo(px + 5, py - 1); ctx.lineTo(px, py + 7); ctx.closePath(); ctx.fillStyle = bg; ctx.fill();
  ctx.beginPath(); ctx.moveTo(px - 5, py); ctx.lineTo(px, py + 7); ctx.lineTo(px + 5, py); ctx.stroke();
  ctx.fillStyle = b.k === 'me' ? '#6b3fb3' : b.k === 'shout' ? '#b3470b' : '#5b3a4a';
  ctx.textAlign = 'center';
  shown.forEach((l, i) => ctx.fillText(l, px, py - bh + 19 + i * 16));
}

// ---------------- Cánh hoa bay lơ lửng ----------------
let petals = null;
function drawPetals(time, vw, vh) {
  if (!petals) petals = Array.from({ length: 16 }, (_, i) => ({ x: hash(i, 3), y: hash(i, 9), s: 0.6 + hash(i, 5) * 0.8, ph: hash(i, 7) * 6.28, c: ['#ffc2d6', '#fff', '#ffd9e6'][i % 3] }));
  for (const p of petals) {
    const x = ((p.x * vw + time * 14 * p.s + Math.sin(time + p.ph) * 24) % (vw + 40)) - 20;
    const y = ((p.y * vh + time * 22 * p.s) % (vh + 40)) - 20;
    ctx.globalAlpha = 0.75; oval(ctx, x, y, 4 * p.s, 2.2 * p.s, p.c, null, 1, time * p.s + p.ph); ctx.globalAlpha = 1;
  }
}
