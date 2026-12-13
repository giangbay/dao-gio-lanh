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
let CHAR_SHADOW = true; // tắt khi nhân vật đang nhảy (bóng được vẽ riêng dưới đất)
function drawChar(g, x, y, look, dir, anim, moving, scale = 1) {
  g.save(); g.translate(x, y); g.scale(scale, scale);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const s = moving ? Math.sin(anim * 12) : 0;
  const bob = moving ? Math.abs(Math.sin(anim * 12)) * 2 : Math.sin(performance.now() / 600 + x) * 0.4;
  const blink = (performance.now() + x * 37) % 3700 < 140;
  if (CHAR_SHADOW) oval(g, 0, 0, 9, 3.4, 'rgba(90,50,80,0.22)');
  // chân + giày
  const shoe = shade(look.pants, 0.55);
  blob(g, -5.5, -8 + s * 1.5, 4.6, 8 - s * 1.5, 2, look.pants);
  blob(g, 0.9, -8 - s * 1.5, 4.6, 8 + s * 1.5, 2, look.pants);
  oval(g, -3.2 - (dir === 'left' ? 0.8 : dir === 'right' ? -0.8 : 0), -0.9 + Math.max(0, s) * -1.2, 3.1, 1.8, shoe, OUT, 1);
  oval(g, 3.2 - (dir === 'left' ? 0.8 : dir === 'right' ? -0.8 : 0), -0.9 + Math.max(0, -s) * -1.2, 3.1, 1.8, shoe, OUT, 1);
  disc(g, -4, -1.5, 0.6, 'rgba(255,255,255,0.6)', null); disc(g, 2.4, -1.5, 0.6, 'rgba(255,255,255,0.6)', null);
  g.translate(0, -bob);
  // tay phía sau (đi ngang)
  const side = dir === 'left' || dir === 'right';
  // thân
  blob(g, -6.5, -18, 13, 11, 5, look.shirt);
  g.save(); g.beginPath(); g.roundRect(-6.5, -18, 13, 11, 5); g.clip();
  g.fillStyle = shade(look.shirt, 0.86); g.fillRect(-7, -10.2, 14, 4); // gấu áo khuất sáng
  g.fillStyle = shade(look.pants, 0.72); g.fillRect(-7, -9.4, 14, 1.9); // thắt lưng
  g.restore();
  g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.roundRect(-4.5, -16.5, 4, 3, 1.5); g.fill();
  if (dir !== 'up') {
    g.fillStyle = '#fff'; g.strokeStyle = OUT; g.lineWidth = 0.9; // cổ áo
    g.beginPath(); g.moveTo(-3.6, -17.6); g.lineTo(0, -15.4); g.lineTo(-1.2, -13.8); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(3.6, -17.6); g.lineTo(0, -15.4); g.lineTo(1.2, -13.8); g.closePath(); g.fill(); g.stroke();
    if (dir === 'down') { disc(g, 0, -12.6, 0.8, shade(look.shirt, 0.6), null); disc(g, 0, -10.6, 0.8, shade(look.shirt, 0.6), null); blob(g, -1.6, -9.6, 3.2, 2.2, 0.8, '#ffd84d', OUT, 0.8); }
  }
  // tay (ống tay áo + bàn tay)
  if (side) { disc(g, -s * 3, -14.4, 3, look.shirt, OUT, 1.1); disc(g, -s * 3, -12, 2.5, look.skin); }
  else {
    disc(g, -7.4, -14.6 - s * 1.1, 3, look.shirt, OUT, 1.1); disc(g, 7.4, -14.6 + s * 1.1, 3, look.shirt, OUT, 1.1);
    disc(g, -8.3, -12.5 - s * 1.2, 2.6, look.skin); disc(g, 8.3, -12.5 + s * 1.2, 2.6, look.skin);
  }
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
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.1; g.beginPath(); g.arc(0, -27, 9.5, Math.PI * 1.62, Math.PI * 1.8); g.stroke(); // vòng sáng trên tóc
    if (!side) { // vài lọn tóc mai
      g.strokeStyle = shade(hair, 0.7); g.lineWidth = 1; g.beginPath(); g.moveTo(-10, -22); g.quadraticCurveTo(-11, -18, -9.5, -16.5); g.moveTo(10, -22); g.quadraticCurveTo(11, -18, 9.5, -16.5); g.stroke();
    }
    // mắt to long lanh
    const xs = dir === 'down' ? [-4.5, 4.5] : dir === 'left' ? [-7, -1.4] : [1.4, 7];
    const iris = shade(hair, 2.0);
    for (const ex of xs) {
      if (blink) { g.strokeStyle = OUT; g.lineWidth = 1.5; g.beginPath(); g.moveTo(ex - 2, -22.5); g.quadraticCurveTo(ex, -21, ex + 2, -22.5); g.stroke(); continue; }
      oval(g, ex, -22.3, 2.5, 3.4, '#2b1d2e');
      g.strokeStyle = '#2b1d2e'; g.lineWidth = 1; g.beginPath(); const lo = ex < (xs[0] + xs[1]) / 2 ? -1 : 1; g.moveTo(ex + lo * 2.1, -24.6); g.lineTo(ex + lo * 3.4, -25.6); g.stroke(); // hàng mi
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
    case 'helmet': { // mũ bảo hộ vàng của kỹ sư
      g.beginPath(); g.arc(0, -29, 12.6, Math.PI, TAU); g.closePath(); g.fillStyle = '#ffc81e'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = OUT; g.stroke();
      g.fillStyle = '#ffe27a'; g.fillRect(-1.6, -41, 3.2, 11);
      oval(g, 0, -29, 15, 2.8, '#f0a800', OUT); break;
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
  GROUND = { [T.SAND]: ['#fbebb8', '#f6e3a6'], [T.GRASS]: ['#a6e07f', '#9cd876'], [T.ROAD]: ['#f3d9b1', '#eed0a5'], [T.PLAZA]: ['#f6e7e3', '#efdcd9'], [T.SOIL]: ['#b98a5e', '#b3845a'] };
  GRASSY = new Set([T.GRASS, T.TREE, T.STUMP, T.FLOWER, T.ROCK, T.WALL, T.DOOR, T.MUSHROOM, T.BUSH]);
}
function drawGround(x, y, t, time) {
  if (!GROUND) initArt();
  const px = x * TS - cam.x, py = y * TS - cam.y;
  const r = hash(x, y);
  if (t === T.WATER || t === T.BRIDGE) {
    ctx.fillStyle = (x + y) % 2 ? '#74c8f2' : '#6bc0ee'; ctx.fillRect(px, py, TS + 0.75, TS + 0.75);
    if (t === T.WATER) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      const o = Math.sin(time * 1.6 + x * 0.7 + y * 1.3) * 4;
      if (r < 0.4) { ctx.beginPath(); ctx.moveTo(px + 6 + o, py + 12 + r * 10); ctx.quadraticCurveTo(px + 11 + o, py + 8 + r * 10, px + 16 + o, py + 12 + r * 10); ctx.stroke(); }
      else if (r > 0.88) { const tw = Math.sin(time * 3 + r * 40); if (tw > 0.55) { ctx.globalAlpha = (tw - 0.55) * 2.2; star(ctx, px + 8 + r * 14, py + 10 + (r * 37 % 1) * 12, 2.4, '#fff'); ctx.globalAlpha = 1; } } // nắng lấp lánh trên mặt nước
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
    ctx.fillStyle = '#d9a066'; ctx.fillRect(px, py, TS + 0.75, TS + 0.75);
    ctx.fillStyle = '#b97f48';
    for (let i = 0; i < 4; i++) ctx.fillRect(px, py + i * 8 + 7, TS, 1.5);
    ctx.fillStyle = '#8a5a34'; for (let i = 0; i < 4; i++) { ctx.fillRect(px + 6, py + i * 8 + 3, 1.4, 1.4); ctx.fillRect(px + TS - 8, py + i * 8 + 3, 1.4, 1.4); } // đinh
    ctx.fillStyle = '#fff3d6'; ctx.fillRect(px, py, 3, TS); ctx.fillRect(px + TS - 3, py, 3, TS);
    return;
  }
  const base = GROUND[t] || GROUND[T.GRASS];
  ctx.fillStyle = base[(x + y) % 2 === 0 ? 0 : 1]; ctx.fillRect(px, py, TS + 0.75, TS + 0.75);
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
  if (t === T.SAND && r > 0.8) { ctx.fillStyle = '#e8d08a'; ctx.fillRect(px + r * 22, py + (r * 53 % 1) * 24, 2, 2); ctx.fillRect(px + (r * 13 % 1) * 24, py + (r * 29 % 1) * 24, 1.6, 1.6); }
  if (t === T.SAND && r < 0.025) star(ctx, px + 12 + r * 300, py + 14, 3.6, '#ffa36b'); // sao biển nhỏ
  if (t === T.ROAD && r > 0.55) { oval(ctx, px + 6 + r * 18, py + 6 + (r * 71 % 1) * 20, 2.4, 1.6, '#e0c08e'); oval(ctx, px + 5.4 + r * 18, py + 5.4 + (r * 71 % 1) * 20, 0.9, 0.6, 'rgba(255,255,255,0.7)'); }
  if (t === T.ROAD && r < 0.2) { oval(ctx, px + 20 - r * 40, py + 22, 1.6, 1.1, '#d8b47e'); oval(ctx, px + 24 - r * 30, py + 9, 1.3, 0.9, '#d8b47e'); }
  if (t === T.GRASS && r > 0.4 && r < 0.46) { for (let k = 0; k < 3; k++) disc(ctx, px + 14 + Math.cos(k * 2.09) * 2.2, py + 16 + Math.sin(k * 2.09) * 2.2, 2, '#8cd46a', null); } // cỏ ba lá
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
  if (t === T.SOIL) { // luống đất: rãnh cày ngang, đất ẩm sẫm màu khi vừa tưới
    const p = plots.get(y * W + x);
    if (p && p[3]) { ctx.fillStyle = 'rgba(90,55,30,0.28)'; ctx.fillRect(px, py, TS + 0.75, TS + 0.75); }
    ctx.fillStyle = '#9a6c44'; for (let i = 0; i < 3; i++) ctx.fillRect(px + 2, py + 6 + i * 10, TS - 4, 3);
    ctx.fillStyle = 'rgba(255,235,200,0.35)'; for (let i = 0; i < 3; i++) ctx.fillRect(px + 2, py + 5 + i * 10, TS - 4, 1);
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
function softShadow(g, x, y, rx, ry, a = 0.3) { // bóng đổ mềm (đậm ở giữa, nhạt ra mép)
  g.save(); g.translate(x, y); g.scale(1, ry / rx);
  const sg = g.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
  sg.addColorStop(0, `rgba(60,40,80,${a})`); sg.addColorStop(1, 'rgba(60,40,80,0)');
  g.fillStyle = sg; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore();
}
function leaf(g, x, y, r, col, rot) { // một chiếc lá hình giọt
  g.save(); g.translate(x, y); g.rotate(rot);
  g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * 0.85, 0, 0, r); g.quadraticCurveTo(-r * 0.85, 0, 0, -r);
  g.fillStyle = col; g.fill(); g.restore();
}
function petalFlower(g, x, y, r, col = '#fff', mid = '#ffd23f') { // bông hoa 5 cánh
  for (let k = 0; k < 5; k++) disc(g, x + Math.cos(k * 1.2566 - 1.57) * r, y + Math.sin(k * 1.2566 - 1.57) * r, r * 0.78, col, null);
  disc(g, x, y, r * 0.55, mid, null);
}
function drawButterfly(x, y, time, r) {
  const bx = x + Math.sin(time * 0.9 + r * 20) * 15, by = y + Math.cos(time * 1.3 + r * 7) * 8;
  const f = 0.25 + Math.abs(Math.sin(time * 14 + r * 30)) * 0.75, col = r > 0.95 ? '#b79cf2' : '#ffd84d';
  for (const sg of [-1, 1]) {
    oval(ctx, bx + sg * 2.6 * f, by - 1, 2.8 * f, 2.4, col, OUT, 0.8);
    oval(ctx, bx + sg * 2 * f, by + 1.8, 1.9 * f, 1.6, shade(col, 0.9), OUT, 0.8);
  }
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(bx, by - 2.2); ctx.lineTo(bx, by + 2.6); ctx.stroke();
}
// ---- Bộ nhớ đệm hình vẽ (sprite): vẽ chi tiết một lần ra canvas phụ, mỗi khung hình chỉ việc dán ----
const SPR = new Map(); let sprScale = 0;
function sprite(key, w, h, ox, oy, art) { // (ox, oy): điểm neo (chân vật) trong hình
  const sc = Math.min(4, Math.ceil(2 * Math.min(window.devicePixelRatio || 1, 2)));
  if (sc !== sprScale) { SPR.clear(); sprScale = sc; }
  let s = SPR.get(key);
  if (!s) {
    const c = document.createElement('canvas'); c.width = Math.ceil(w * sc); c.height = Math.ceil(h * sc);
    const g = c.getContext('2d'); g.scale(sc, sc); g.translate(ox, oy); g.lineJoin = 'round'; g.lineCap = 'round'; art(g);
    s = { c, w, h, ox, oy }; SPR.set(key, s);
  }
  return s;
}
function blit(s, x, y) { ctx.drawImage(s.c, x - s.ox, y - s.oy, s.w, s.h); }

// ---------------- Cây ----------------
function treeBaseArt(g, r) { // bóng, rễ, thân, cành
  softShadow(g, 3, 0, 18, 6);
  oval(g, -5.5, -0.8, 3.6, 2, '#9c6a40', OUT, 1.1, 0.35); oval(g, 5.5, -0.8, 3.6, 2, '#9c6a40', OUT, 1.1, -0.35);
  g.beginPath(); g.moveTo(-5, 0); g.quadraticCurveTo(-3, -10, -3.6, -21); g.lineTo(3.6, -21); g.quadraticCurveTo(3, -10, 5, 0); g.closePath();
  g.fillStyle = '#b07a4c'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = OUT; g.stroke();
  g.strokeStyle = '#8a5a34'; g.lineWidth = 1; g.beginPath(); // vân vỏ cây
  g.moveTo(-1.5, -2); g.quadraticCurveTo(-2.6, -8, -1, -15); g.moveTo(2.2, -3); g.lineTo(1.6, -9); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(-3.4, -19, 1.5, 15);
  if (r > 0.55) oval(g, 0.6, -9, 1.5, 2.1, '#5b3a2a'); // hốc cây
  g.strokeStyle = '#9c6a40'; g.lineWidth = 2.4;
  g.beginPath(); g.moveTo(-1, -17); g.lineTo(-7, -23); g.moveTo(1, -18); g.lineTo(7, -25); g.stroke();
}
function treeCanopyArt(g, r, sakura) {
  const c = sakura ? { o: '#d96a95', d: '#f4a6c3', a: '#ffc2d6', b: '#ffd9e6', c: '#fff0f5' } : { o: '#3f8a52', d: '#5fbf72', a: '#79d68a', b: '#9be8a0', c: '#c7f5c0' };
  disc(g, -11, -28, 9, c.d, c.o, 1.8); disc(g, 11, -29, 9, c.d, c.o, 1.8); // lớp sau đậm
  disc(g, -8, -25, 10, c.a, c.o, 1.8); disc(g, 8, -25, 10, c.a, c.o, 1.8);
  disc(g, 0, -34, 13, c.a, c.o, 1.8); disc(g, 0, -28, 9.5, c.a, null);
  for (let i = 0; i < 10; i++) { const a = i * 2.39 + r * 6, rr = 3 + (i % 4) * 2.8; leaf(g, Math.cos(a) * rr * 1.45, -30 + Math.sin(a) * rr * 0.95, 2.6, i % 3 ? c.d : c.b, a); } // vân lá
  disc(g, -3, -38, 7.5, c.b, null); disc(g, -6, -40.5, 3.2, c.c, null); disc(g, -13, -30, 2.2, c.c, null); // mảng nắng
  if (sakura) for (let i = 0; i < 7; i++) petalFlower(g, -13 + (i * 37 % 26), -21 - (i * 53 % 22), 1.9, i % 3 ? '#fff' : '#ffe3ee', '#ff8fb1');
  else if (r < 0.42) { // táo đỏ có cuống, lá và đốm sáng
    for (const [ax, ay] of [[6, -29], [-8, -23], [2, -21], [-4, -37]].slice(0, 2 + Math.floor(r * 5))) {
      disc(g, ax, ay, 2.7, '#ff5a6e', OUT, 1); disc(g, ax - 0.9, ay - 0.9, 0.8, '#fff', null);
      g.strokeStyle = '#6b4a2a'; g.lineWidth = 1; g.beginPath(); g.moveTo(ax, ay - 2.5); g.lineTo(ax + 0.6, ay - 4); g.stroke();
      leaf(g, ax + 1.8, ay - 3.6, 1.5, '#4fae5d', 0.9);
    }
  } else { petalFlower(g, 6, -30, 1.5, '#ff8fb1'); petalFlower(g, -8, -24, 1.5, '#fff6a8'); }
}
function pineArt(g, r, alt) { // thông trên núi cao, phủ tuyết khi rất cao
  softShadow(g, 3, 0, 15, 5);
  blob(g, -3, -11, 6, 11, 2, '#a06a40', OUT, 1.2);
  for (const [oy, hw, h, col] of [[0, 16, 13, '#3f9a6a'], [-10, 13, 12, '#4fae7a'], [-19, 10, 11, '#5fbf8a']]) {
    const by = -8 + oy;
    g.beginPath(); g.moveTo(-hw, by); g.lineTo(0, by - h - 6); g.lineTo(hw, by); g.quadraticCurveTo(0, by + 4, -hw, by); g.closePath();
    g.fillStyle = col; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#2f6e4c'; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-1, by - h - 3); g.lineTo(-hw * 0.6, by - 1); g.stroke();
    if (alt >= 6) { g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.ellipse(-hw * 0.35, by - 1, hw * 0.35, 1.8, 0, 0, TAU); g.ellipse(hw * 0.45, by - 0.5, hw * 0.25, 1.5, 0, 0, TAU); g.fill(); }
  }
  if (alt >= 5) { g.beginPath(); g.moveTo(-4, -37); g.lineTo(0, -44); g.lineTo(4, -37); g.quadraticCurveTo(0, -35, -4, -37); g.fillStyle = '#fff'; g.fill(); }
  if (r > 0.7) disc(g, -6, -12, 1.8, '#b5703f', OUT, 0.8); // quả thông
}
function drawTree(x, y, time) {
  const px = x * TS - cam.x + 16, py = y * TS - cam.y + 28;
  const r = hash(x, y), s = Math.sin(time * 1.3 + r * 10) * 1.3, rb = Math.floor(r * 12), rq = (rb + 0.5) / 12;
  const sakura = hash(x + 91, y + 17) > 0.8, alt = tz(x, y);
  if (!sakura && alt >= 4) { const a = Math.min(alt, 6); blit(sprite(`p${a}${r > 0.7 ? 1 : 0}`, 40, 54, 20, 48, g => pineArt(g, r > 0.7 ? 0.8 : 0.2, a)), px, py); return; }
  blit(sprite(`tb${rb}`, 46, 34, 21, 28, g => treeBaseArt(g, rq)), px, py);
  blit(sprite(`tc${sakura ? 1 : 0}${rb}`, 50, 42, 25, 51, g => treeCanopyArt(g, rq, sakura)), px + s, py);
  if (sakura) { // cánh hoa rơi chầm chậm
    const t = (time * 0.35 + r) % 1; ctx.globalAlpha = 1 - t;
    oval(ctx, px + 10 + Math.sin(time * 2 + r * 9) * 6, py - 20 + t * 22, 1.9, 1.1, '#ffb3c9', null, 1, time * 3);
    ctx.globalAlpha = 1;
  }
  if (r > 0.9) drawButterfly(px, py - 30, time, r);
}
// ---------------- Đá ----------------
function rockPath(g, px, py) {
  g.beginPath(); g.moveTo(px - 14, py); g.quadraticCurveTo(px - 15, py - 18, px - 3, py - 21); g.quadraticCurveTo(px + 14, py - 21, px + 14, py); g.closePath();
}
function crystal(g, x, y, h, w, col) {
  g.beginPath(); g.moveTo(x - w, y); g.lineTo(x - w, y - h * 0.68); g.lineTo(x, y - h); g.lineTo(x + w, y - h * 0.68); g.lineTo(x + w, y); g.closePath();
  g.fillStyle = col; g.fill(); g.lineWidth = 1.1; g.strokeStyle = OUT; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - w * 0.3, y - 1); g.lineTo(x - w * 0.3, y - h * 0.7); g.stroke();
}
function rockArt(g, r) {
  const base = r < 0.5 ? '#cfc9e6' : '#c9d3df';
  softShadow(g, 2, 0, 17, 5.5, 0.32);
  oval(g, 15, -0.5, 3, 2, shade(base, 0.92), OUT, 1); oval(g, -15, 0.8, 2.2, 1.5, shade(base, 0.95), OUT, 1); // sỏi nhỏ
  rockPath(g, 0, 0); g.fillStyle = base; g.fill();
  g.save(); rockPath(g, 0, 0); g.clip();
  g.fillStyle = shade(base, 0.84); g.beginPath(); g.ellipse(5, 3, 17, 9, 0, 0, TAU); g.fill(); // chân khuất nắng
  g.fillStyle = shade(base, 1.07); g.beginPath(); g.moveTo(-14, -5); g.quadraticCurveTo(-13, -18, -3, -21); g.lineTo(1, -12); g.closePath(); g.fill(); // mặt đón nắng
  if (r < 0.45) { // rêu xanh
    g.fillStyle = '#8fd06a'; g.beginPath(); g.ellipse(-2, -21, 11, 4.5, -0.1, 0, TAU); g.fill();
    for (let i = 0; i < 4; i++) disc(g, -9 + i * 5, -17.5 + (i % 2) * 1.2, 1.7, '#8fd06a', null);
    for (let i = 0; i < 3; i++) disc(g, -6 + i * 5, -20 + (i % 2), 0.8, '#5fa84a', null);
  }
  g.restore();
  rockPath(g, 0, 0); g.lineWidth = 1.6; g.strokeStyle = OUT; g.stroke();
  g.strokeStyle = shade(base, 0.62); g.lineWidth = 1; g.beginPath(); // vết nứt
  g.moveTo(8, -17); g.lineTo(5, -12.5); g.lineTo(8, -9.5); g.lineTo(6, -5.5); g.moveTo(5, -12.5); g.lineTo(2, -11); g.stroke();
  oval(g, -6, -14, 3.6, 2.2, 'rgba(255,255,255,0.65)', null, 1, -0.5);
  if (r >= 0.3 && r < 0.7) { // gương mặt kawaii (chỉ vài tảng)
    disc(g, -4.5, -8, 1.3, OUT, null); disc(g, 4.5, -8, 1.3, OUT, null);
    disc(g, -4.9, -8.5, 0.45, '#fff', null); disc(g, 4.1, -8.5, 0.45, '#fff', null);
    oval(g, -8, -5.5, 2, 1.1, 'rgba(255,110,150,0.5)'); oval(g, 8, -5.5, 2, 1.1, 'rgba(255,110,150,0.5)');
    g.strokeStyle = OUT; g.lineWidth = 1; g.beginPath(); g.arc(0, -6.5, 1.5, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
  }
  if (r > 0.7) { crystal(g, 8, -15, 10, 2.6, '#8fe3ff'); crystal(g, 12, -13, 7, 2, '#b8f0ff'); crystal(g, 4.5, -14, 6, 1.8, '#c6b3ff'); }
}
function drawRock(x, y) {
  const px = x * TS - cam.x + 16, py = y * TS - cam.y + 27, r = hash(x, y), rb = Math.floor(r * 10);
  blit(sprite(`r${rb}`, 40, 34, 20, 28, g => rockArt(g, (rb + 0.5) / 10)), px, py);
  if (r > 0.7) star(ctx, px + 9, py - 27 + Math.sin(performance.now() / 300 + r * 9) * 1.2, 2, '#fff'); // tinh thể lấp lánh
}
// ---------------- Bụi cây ----------------
function bushArt(g, r) {
  softShadow(g, 2, 0, 15, 5);
  disc(g, -10, -10, 6.5, '#5fbf72', '#3f8a52', 1.5); disc(g, 10, -10, 6.5, '#5fbf72', '#3f8a52', 1.5);
  disc(g, -7, -8, 8, '#79d68a', '#3f8a52', 1.6); disc(g, 7, -8, 8, '#79d68a', '#3f8a52', 1.6);
  disc(g, 0, -13, 9.5, '#8fe39a', '#3f8a52', 1.6); disc(g, 0, -8, 7, '#8fe39a', null);
  for (let i = 0; i < 8; i++) { const a = i * 2.4 + r * 5, rr = 3 + (i % 3) * 3; leaf(g, Math.cos(a) * rr * 1.5, -10 + Math.sin(a) * rr * 0.7, 2.3, i % 2 ? '#6ccb7e' : '#a9eeb0', a); }
  disc(g, -3, -18, 3.2, '#c7f5c0', null);
  const berry = r < 0.5 ? '#ff5c8a' : '#7a6cff';
  for (const [bx, by] of [[-6, -9], [3, -15], [8, -7], [-1, -6], [-9, -13]]) {
    disc(g, bx + 1.2, by + 0.6, 2.4, berry, OUT, 1); disc(g, bx - 0.8, by, 2.4, berry, OUT, 1); disc(g, bx - 1.5, by - 0.9, 0.75, '#fff', null);
  }
  if (r > 0.7) petalFlower(g, 9, -16, 1.7, '#fff', '#ffd23f');
}
function drawBush(x, y, time) {
  const px = x * TS - cam.x + 16, py = y * TS - cam.y + 27, r = hash(x, y), rb = Math.floor(r * 10);
  blit(sprite(`b${rb}`, 38, 34, 19, 28, g => bushArt(g, (rb + 0.5) / 10)), px + Math.sin(time * 1.4 + x) * 0.5, py);
}

// ---------------- Nhà ----------------
const HOUSE_STYLES = [
  { wall: '#fff0e0', roof: '#ff8fb1', roofHi: '#ffb3c9', trim: '#e0658f' },
  { wall: '#e8f5ff', roof: '#6fb7f2', roofHi: '#a3d3fa', trim: '#4a93d0' },
  { wall: '#effff0', roof: '#7fd18b', roofHi: '#a9e6b0', trim: '#4fae5d' },
  { wall: '#f6ecff', roof: '#b79cf2', roofHi: '#d3c1fa', trim: '#8c6fd6' },
  { wall: '#fff8dc', roof: '#ffb454', roofHi: '#ffd08f', trim: '#e08a1e' },
];
const HOUSE_ICON = [['Cafe', '☕'], ['Quán trọ', '🍵'], ['Lò rèn', '⚒️'], ['thuốc', '🌿'], ['Thư viện', '📚'], ['Trưởng làng', '🏡'], ['may', '🧵'], ['lính', '🛡️'], ['Nhà nghỉ', '🛏️']];
function houseIcon(name) { const m = HOUSE_ICON.find(([k]) => name.includes(k)); return m ? m[1] : '🏠'; }
function drawShutter(g, x, y, w, h, col) {
  blob(g, x, y, w, h, 2, col, OUT, 1.3);
  g.strokeStyle = shade(col, 0.78); g.lineWidth = 1; g.beginPath();
  for (let k = y + 3.5; k < y + h - 2; k += 3.5) { g.moveTo(x + 1.6, k); g.lineTo(x + w - 1.6, k); }
  g.stroke();
}
function drawWindow(g, cx, cy, st, night, time) {
  if (night > 0.2) { const gr = g.createRadialGradient(cx, cy, 4, cx, cy, 30); gr.addColorStop(0, `rgba(255,220,130,${0.55 * night})`); gr.addColorStop(1, 'rgba(255,220,130,0)'); g.fillStyle = gr; g.fillRect(cx - 30, cy - 30, 60, 60); }
  drawShutter(g, cx - 19, cy - 10, 7, 20, st.trim); drawShutter(g, cx + 12, cy - 10, 7, 20, st.trim);
  disc(g, cx, cy, 10.5, '#fff', OUT, 2); // khung
  disc(g, cx, cy, 8.3, night > 0.2 ? '#ffe08a' : '#bfe6ff', OUT, 1.2);
  g.save(); g.beginPath(); g.arc(cx, cy, 8.3, 0, TAU); g.clip();
  if (night <= 0.2) { g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(cx - 6, cy + 2); g.lineTo(cx + 1, cy - 7); g.stroke(); } // phản chiếu
  g.fillStyle = '#ffc2d6'; // rèm cửa hai bên
  g.beginPath(); g.moveTo(cx - 9, cy - 9); g.quadraticCurveTo(cx - 2, cy - 4, cx - 6, cy + 6); g.lineTo(cx - 9, cy + 6); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(cx + 9, cy - 9); g.quadraticCurveTo(cx + 2, cy - 4, cx + 6, cy + 6); g.lineTo(cx + 9, cy + 6); g.closePath(); g.fill();
  g.restore();
  g.strokeStyle = OUT; g.lineWidth = 1.3; g.beginPath(); g.moveTo(cx - 8.3, cy); g.lineTo(cx + 8.3, cy); g.moveTo(cx, cy - 8.3); g.lineTo(cx, cy + 8.3); g.stroke();
  // bậu cửa + chậu hoa có lá
  blob(g, cx - 13, cy + 9.5, 26, 4, 2, '#fff7ee', OUT, 1.2);
  blob(g, cx - 11, cy + 12.5, 22, 6.5, [1, 1, 3, 3], '#9b6a44', OUT, 1.2);
  g.strokeStyle = '#7a4f30'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - 10, cy + 15.5); g.lineTo(cx + 10, cy + 15.5); g.stroke();
  for (let i = 0; i < 4; i++) leaf(g, cx - 9 + i * 6, cy + 11, 2.4, '#6ccb7e', (i - 1.5) * 0.6);
  for (let i = 0; i < 3; i++) petalFlower(g, cx - 6.5 + i * 6.5, cy + 9 + Math.sin(time * 2 + i) * 0.4, 1.7, ['#ff8fb1', '#ffe066', '#fff'][i], i === 2 ? '#ff8fb1' : '#fff6a8');
}
// ---- Nhà dựng khối 3D: 4 bức tường + mái chóp 4 mặt, chiếu theo góc xoay/nghiêng của camera ----
// Chiều cao tính bằng px màn hình (như cây, nhân vật); mặt bằng tính bằng ô.
const HM = { wall: 83, eave: 75, apex: 112, ox: 0.375, oy: 0.15 };
function lifted(x, y, z, hpx) { const p = P(x, y, z); p[1] -= hpx; return p; }
// Vẽ lên một mặt tường đứng. Hệ cục bộ: u = 0..len (trái -> phải), v âm = lên trên, gốc ở chân mép trái
function onWall(ax, ay, bx, by, z, hpx, len, fn) {
  const [x1, y1] = lifted(ax, ay, z, hpx), [x2, y2] = lifted(bx, by, z, hpx);
  ctx.save(); ctx.transform((x2 - x1) / len, (y2 - y1) / len, 0, 1, x1, y1); fn(); ctx.restore();
}
// Vẽ lên một mặt mái tam giác. Hệ cục bộ: (0,0)-(L,0) là mép mái, (L/2,-HS) là đỉnh chóp
function onTri(p0, p1, pa, L, HS, fn) {
  const a = (p1[0] - p0[0]) / L, b = (p1[1] - p0[1]) / L;
  const c = (p0[0] + a * L / 2 - pa[0]) / HS, d = (p0[1] + b * L / 2 - pa[1]) / HS;
  ctx.save(); ctx.transform(a, b, c, d, p0[0], p0[1]); fn(); ctx.restore();
}
const SHINGLE = new Map();
function shinglePattern(col) { // một ô hoa văn ngói 12x16, lặp lại theo mặt mái
  let p = SHINGLE.get(col); if (p) return p;
  const sc = 2, c = document.createElement('canvas'); c.width = 12 * sc; c.height = 16 * sc;
  const g = c.getContext('2d'); g.scale(sc, sc); g.strokeStyle = col; g.lineWidth = 1.2;
  g.beginPath(); for (const [x, y] of [[0, 1], [12, 1], [6, 9]]) { g.moveTo(x + 6, y); g.arc(x, y, 6, 0, Math.PI); } g.stroke();
  p = ctx.createPattern(c, 'repeat'); p.setTransform(new DOMMatrix().scale(1 / sc)); SHINGLE.set(col, p); return p;
}
const RHS = 84; // chiều cao chuẩn của mặt mái trong hình vẽ sẵn
function roofFace(p0, p1, pa, L, st, lum, deco, key) {
  const c = houseSprite(key, L, RHS + 4, 12, g => roofFaceArt(g, L, RHS, st, lum, deco));
  onTri(p0, p1, pa, L, RHS, () => ctx.drawImage(c, -8, -RHS - 4, L + 16, RHS + 16));
}
function roofFaceArt(ctx, L, HS, st, lum, deco) {
  const col = shade(st.roof, lum);
  {
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L, 0); ctx.lineTo(L / 2, -HS); ctx.closePath();
    ctx.fillStyle = col; ctx.fill();
    ctx.fillStyle = shinglePattern(shade(st.roof, lum * 0.8)); ctx.fill(); // ngói vảy cá (hoa văn lặp)
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L / 2, -HS); ctx.lineTo(L * 0.28, 0); ctx.closePath(); ctx.fill();
    if (deco) deco(ctx, L, HS);
    for (let u = 4; u < L - 2; u += 16) disc(ctx, u, -1, 7.5, col, null); // viền sò
    ctx.strokeStyle = OUT; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let u = 4; u < L - 2; u += 16) ctx.arc(u, -1, 7.5, 0.05 * Math.PI, 0.95 * Math.PI);
    ctx.stroke();
    ctx.lineJoin = 'round'; ctx.lineWidth = 2.2; ctx.strokeStyle = OUT; // sống mái
    ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(L / 2, -HS); ctx.lineTo(L + 2, 0); ctx.stroke();
  }
}
// Bộ đệm hình cho tường/mái nhà: vùng vẽ u ∈ [-8, len+8], v ∈ [-top, bottom]
const HSPR = new Map();
function houseSprite(key, len, top, bottom, art) {
  let c = HSPR.get(key); if (c) return c;
  if (HSPR.size > 64) { let k = 0; for (const old of HSPR.keys()) { HSPR.delete(old); if (++k >= 24) break; } } // giới hạn bộ nhớ
  const sc = 2; c = document.createElement('canvas'); c.width = Math.ceil((len + 16) * sc); c.height = Math.ceil((top + bottom) * sc);
  const g = c.getContext('2d'); g.scale(sc, sc); g.translate(8, top); g.lineJoin = 'round'; g.lineCap = 'round'; art(g);
  HSPR.set(key, c); return c;
}
function wallBase(g, len, st, wallH) { // tường gỗ + cột góc + móng đá (hệ cục bộ của mặt tường)
  blob(g, 0, -wallH, len, wallH, [2, 2, 8, 8], st.wall, OUT, 2);
  g.save(); g.beginPath(); g.rect(0, -wallH, len, wallH); g.clip();
  g.strokeStyle = shade(st.wall, 0.93); g.lineWidth = 1; g.beginPath();
  for (let v = -wallH + 14; v < -10; v += 9) { g.moveTo(0, v); g.lineTo(len, v); }
  g.stroke();
  g.fillStyle = shade(st.wall, 0.86); g.fillRect(0, -16, len, 16);
  g.restore();
  blob(g, -1, -wallH + 2, 7, wallH - 10, 2, shade(st.trim, 1.15), OUT, 1.3);
  blob(g, len - 6, -wallH + 2, 7, wallH - 10, 2, shade(st.trim, 1.15), OUT, 1.3);
  for (let u = 2, i = 0; u < len - 4; u += 13, i++) oval(g, u + 5, -4, 6.2, 3.6, i % 2 ? '#d9d3ea' : '#cbc4e0', OUT, 1.1);
}
function woodpile(g, u0, base) {
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) { const lx = u0 + j * 9 + i * 4.5, ly = base - 8 - i * 7.5; disc(g, lx, ly, 4.2, '#c98f5a', OUT, 1.1); disc(g, lx, ly, 1.8, '#f0cf9b', null); }
}
function houseFront(g, h, len, st, night, time) {
  wallBase(g, len, st, HM.wall);
  for (const wx of [1, 4]) drawWindow(g, wx * TS + 16, -54, st, night, time);
  // cửa vòm: vòm đá, ván gỗ, ô kính tròn, bản lề, núm cửa
  const dx = (h.doorX - h.x) * TS, dTop = -34;
  g.beginPath(); g.roundRect(dx + 1, dTop - 3, 30, 37, [15, 15, 0, 0]); g.fillStyle = '#e6deef'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = OUT; g.stroke();
  g.strokeStyle = '#c9bfd8'; g.lineWidth = 1; g.beginPath();
  for (let k = 0; k < 7; k++) { const a = Math.PI + k * Math.PI / 6; g.moveTo(dx + 16 + Math.cos(a) * 12, dTop + 12 + Math.sin(a) * 12); g.lineTo(dx + 16 + Math.cos(a) * 15, dTop + 12 + Math.sin(a) * 15); }
  g.stroke();
  blob(g, dx + 4, dTop, 24, 34, [12, 12, 0, 0], '#c58a5a', OUT, 2);
  g.save(); g.beginPath(); g.roundRect(dx + 4, dTop, 24, 34, [12, 12, 0, 0]); g.clip();
  g.strokeStyle = '#a8703f'; g.lineWidth = 1.1; g.beginPath();
  for (const k of [10, 16, 22]) { g.moveTo(dx + k, dTop); g.lineTo(dx + k, 0); }
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(dx + 5, dTop, 4, 34);
  g.restore();
  for (const v of [dTop + 11, dTop + 26]) blob(g, dx + 4, v, 9, 2.6, 1, '#6b5560', null);
  disc(g, dx + 16, dTop + 10, 4.2, night > 0.2 ? '#ffe08a' : '#cfeaff', OUT, 1.2);
  g.strokeStyle = OUT; g.lineWidth = 0.9; g.beginPath(); g.moveTo(dx + 11.8, dTop + 10); g.lineTo(dx + 20.2, dTop + 10); g.stroke();
  disc(g, dx + 23, dTop + 19, 2, '#ffe066', OUT, 1);
  blob(g, dx + 1, -3, 30, 5, 2.5, '#ddd6ec', OUT, 1.2); // bậc đá
  // đèn lồng treo cạnh cửa
  const lx = dx + 36, ly = dTop + 6, lit = night > 0.15;
  g.strokeStyle = OUT; g.lineWidth = 1.2; g.beginPath(); g.moveTo(lx - 4, ly - 8); g.lineTo(lx + 2, ly - 8); g.moveTo(lx, ly - 8); g.lineTo(lx, ly - 4); g.stroke();
  if (lit) { const gr = g.createRadialGradient(lx, ly + 2, 0, lx, ly + 2, 20); gr.addColorStop(0, 'rgba(255,220,120,0.75)'); gr.addColorStop(1, 'rgba(255,220,120,0)'); g.fillStyle = gr; g.fillRect(lx - 20, ly - 18, 40, 40); }
  blob(g, lx - 4, ly - 4, 8, 11, 3, lit ? '#ffe08a' : '#fff3d0', OUT, 1.2);
  blob(g, lx - 5, ly - 5, 10, 2.6, 1, st.trim, OUT, 1); blob(g, lx - 3, ly + 6.5, 6, 2, 1, st.trim, null);
  // chậu cây bên trái cửa
  const pu = dx - 6;
  for (let i = 0; i < 5; i++) leaf(g, pu + (i - 2) * 3, -14 + Math.abs(i - 2) * 1.5, 3.6, i % 2 ? '#6ccb7e' : '#4fae5d', (i - 2) * 0.45);
  g.beginPath(); g.moveTo(pu - 6, -11); g.lineTo(pu + 6, -11); g.lineTo(pu + 4.5, -2); g.lineTo(pu - 4.5, -2); g.closePath(); g.fillStyle = '#e8875f'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = OUT; g.stroke();
  g.fillStyle = '#d46f4a'; g.fillRect(pu - 6, -11, 12, 2.4);
  // hộp thư
  const mu = len - 22;
  blob(g, mu - 1, -20, 3, 18, 1, '#9b6a44', OUT, 1);
  blob(g, mu - 6, -28, 12, 9, [5, 5, 1, 1], '#7ec8f2', OUT, 1.2);
  g.fillStyle = '#ff5c8a'; g.fillRect(mu + 5, -31, 1.6, 6); g.fillRect(mu + 5, -31, 4, 2.4);
}
function houseBack(g, h, len, st, night, time) {
  wallBase(g, len, st, HM.wall);
  drawWindow(g, len / 2, -50, st, night, time);
  woodpile(g, 14, 0);
  blob(g, len - 34, -22, 16, 20, 4, '#c58a5a', OUT, 1.4); // thùng nước mưa
  g.strokeStyle = '#8a5a34'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(len - 34, -16); g.lineTo(len - 18, -16); g.moveTo(len - 34, -8); g.lineTo(len - 18, -8); g.stroke();
  oval(g, len - 26, -22, 7, 2, '#7ec8f2');
}
function houseSide(g, h, len, st, night, time, variant) {
  wallBase(g, len, st, HM.wall);
  drawWindow(g, len / 2, -50, st, night, time);
  if (variant) woodpile(g, 10, 0);
  else { // giàn hoa leo
    g.strokeStyle = '#6ccb7e'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(12, -2); g.bezierCurveTo(4, -20, 20, -34, 10, -56); g.stroke();
    for (let i = 0; i < 6; i++) leaf(g, 10 + Math.sin(i * 1.7) * 5, -8 - i * 8, 3, i % 2 ? '#6ccb7e' : '#4fae5d', i);
    for (let i = 0; i < 3; i++) petalFlower(g, 12 + Math.cos(i * 2) * 5, -16 - i * 14, 1.8, '#ff8fb1');
  }
}
function roofSign(g, h, L, HS, st) { // bảng tên + cửa sổ áp mái + trái tim trên mặt mái trước
  const ax = L / 2, av = -HS * 0.52;
  disc(g, ax, av, 7.5, '#fff', OUT, 1.6); disc(g, ax, av, 5.6, st.n ? '#ffe08a' : '#cfeaff', null);
  g.strokeStyle = OUT; g.lineWidth = 1; g.beginPath(); g.moveTo(ax - 5.6, av); g.lineTo(ax + 5.6, av); g.moveTo(ax, av - 5.6); g.lineTo(ax, av + 5.6); g.stroke();
  heart(g, ax, -HS * 0.76, 3.6, '#fff');
  g.font = `800 11px ${BUBBLE_FONT}`; g.textAlign = 'center';
  const label = houseIcon(h.name) + ' ' + h.name, tw = g.measureText(label).width + 16, sv = -HS * 0.2;
  blob(g, ax - tw / 2, sv - 9, tw, 17, 8, '#fff', st.trim, 2);
  disc(g, ax - tw / 2 + 5, sv - 0.5, 1.1, st.trim, null); disc(g, ax + tw / 2 - 5, sv - 0.5, 1.1, st.trim, null);
  g.fillStyle = OUT; g.fillText(label, ax, sv + 3.5);
}
function chimney(cx, cy, z, hb, time) { // ống khói hình hộp nhỏ + khói
  const s = 0.24, len = s * 2 * TS, ht = hb + 30;
  const faces = [[0, 1, cx - s, cy + s, cx + s, cy + s, 1], [1, 0, cx + s, cy + s, cx + s, cy - s, 0.86], [0, -1, cx + s, cy - s, cx - s, cy - s, 0.78], [-1, 0, cx - s, cy - s, cx - s, cy + s, 0.95]];
  for (const [nx, ny, ax, ay, bx, by, lum] of faces) {
    if (nx * YS + ny * YC <= 0.02) continue;
    onWall(ax, ay, bx, by, z, hb, len, () => {
      ctx.fillStyle = shade('#d98a6a', lum); ctx.fillRect(0, -30, len, 30);
      ctx.strokeStyle = shade('#b86d50', lum); ctx.lineWidth = 1; ctx.beginPath();
      for (let k = 0; k < 4; k++) { const v = -30 + 6 + k * 6; ctx.moveTo(0, v); ctx.lineTo(len, v); ctx.moveTo(k % 2 ? len * 0.3 : len * 0.65, v); ctx.lineTo(k % 2 ? len * 0.3 : len * 0.65, v + 6); }
      ctx.stroke(); ctx.lineWidth = 1.4; ctx.strokeStyle = OUT; ctx.strokeRect(0, -30, len, 30);
    });
  }
  const top = [[cx - s - 0.04, cy + s + 0.04], [cx + s + 0.04, cy + s + 0.04], [cx + s + 0.04, cy - s - 0.04], [cx - s - 0.04, cy - s - 0.04]].map(([x, y]) => lifted(x, y, z, ht));
  ctx.beginPath(); top.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
  ctx.fillStyle = '#c97a5c'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = OUT; ctx.stroke();
  const inner = top.map(([x, y]) => [x + (lifted(cx, cy, z, ht)[0] - x) * 0.35, y + (lifted(cx, cy, z, ht)[1] - y) * 0.35]);
  ctx.beginPath(); inner.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fillStyle = '#5b3a3a'; ctx.fill();
  const [sx, sy] = lifted(cx, cy, z, ht + 2);
  for (let i = 0; i < 4; i++) { // làn khói cuộn lên
    const t = (time * 0.32 + i / 4) % 1;
    const ga = ctx.globalAlpha; ctx.globalAlpha = ga * (1 - t) * 0.7; disc(ctx, sx + Math.sin(t * 5 + i) * 4 + t * 8, sy - t * 36, 3 + t * 5, '#f4f0fa', null); ctx.globalAlpha = ga;
  }
}
// Bóng nhà trên mặt đất (vẽ trong lớp mặt đất, xoay theo thế giới)
function drawHouseShadow(h) {
  ctx.fillStyle = 'rgba(70,50,90,0.2)'; ctx.beginPath();
  ctx.roundRect(h.x * TS - cam.x - 12, h.y * TS - cam.y - 6, h.w * TS + 26, h.h * TS + 14, 16); ctx.fill();
}
function drawHouse(h, time, z) {
  const st = h.st || (h.st = h.theme === 'cafe' ? CAFE_HOUSE : HOUSE_STYLES[[...h.name].reduce((a, c) => a + c.charCodeAt(0), 0) % HOUSE_STYLES.length]);
  const night = nightAmount(), wpx = h.w * TS, dpx = h.h * TS;
  const X0 = h.x, X1 = h.x + h.w, Y0 = h.y, Y1 = h.y + h.h, Xc = (X0 + X1) / 2, Yc = (Y0 + Y1) / 2, ox = HM.ox, oy = HM.oy;
  // nhân vật của mình đứng khuất sau nhà => nhà mờ đi để vẫn thấy mình
  let alpha = 1;
  if (myId && depth(me.x, me.y) < depth(Xc, Yc)) {
    const pts = [[X0, Y0, 0], [X1, Y0, 0], [X0, Y1, 0], [X1, Y1, 0], [Xc, Yc, HM.apex], [X0, Y0, HM.eave], [X1, Y0, HM.eave], [X0, Y1, HM.eave], [X1, Y1, HM.eave]].map(([x, y, hp]) => lifted(x, y, z, hp));
    const [mx, my] = P(me.x, me.y, zAt(me.x, me.y));
    if (mx > Math.min(...pts.map(p => p[0])) - 6 && mx < Math.max(...pts.map(p => p[0])) + 6 && my - 24 > Math.min(...pts.map(p => p[1])) && my - 24 < Math.max(...pts.map(p => p[1]))) alpha = 0.42;
  }
  ctx.save(); ctx.globalAlpha = alpha;
  const n = night > 0.2 ? 1 : 0, nk = h.name + n, sn = n ? 1 : 0;
  const wall = (k, len, art) => { const c = houseSprite(nk + k, len, 88, 8, art); return () => ctx.drawImage(c, -8, -88, len + 16, 96); };
  if (YC > 0.02) onWall(X0, Y1, X1, Y1, z, 0, wpx, wall('F', wpx, g => (h.theme === 'cafe' ? cafeFront : houseFront)(g, h, wpx, st, sn, 0)));
  if (YC < -0.02) onWall(X1, Y0, X0, Y0, z, 0, wpx, wall('B', wpx, g => houseBack(g, h, wpx, st, sn, 0)));
  if (YS > 0.02) onWall(X1, Y1, X1, Y0, z, 0, dpx, wall('E', dpx, g => houseSide(g, h, dpx, st, sn, 0, 0)));
  if (YS < -0.02) onWall(X0, Y0, X0, Y1, z, 0, dpx, wall('W', dpx, g => houseSide(g, h, dpx, st, sn, 0, 1)));
  const E = (x, y) => lifted(x, y, z, HM.eave), A = lifted(Xc, Yc, z, HM.apex);
  const sw = E(X0 - ox, Y1 + oy), se = E(X1 + ox, Y1 + oy), ne = E(X1 + ox, Y0 - oy), nw = E(X0 - ox, Y0 - oy);
  const Lx = wpx + 2 * ox * TS, Ly = dpx + 2 * oy * TS;
  const chx = Xc + 1.55, chy = Yc - 0.6, hw = h.w / 2 + ox, hd = h.h / 2 + oy;
  const roofAt = (x, y) => HM.eave + (HM.apex - HM.eave) * (1 - Math.max(Math.abs(x - Xc) / hw, Math.abs(y - Yc) / hd));
  const parts = [
    [depth(Xc, Y1), () => roofFace(sw, se, A, Lx, st, 1, YC > 0.02 ? (g, L, HS) => roofSign(g, h, L, HS, { ...st, n }) : null, nk + 'rS' + (YC > 0.02 ? 1 : 0))],
    [depth(X1, Yc), () => roofFace(se, ne, A, Ly, st, 0.9, null, nk + 'rE')],
    [depth(Xc, Y0), () => roofFace(ne, nw, A, Lx, st, 0.8, YC < -0.02 ? (g, L, HS) => roofSign(g, h, L, HS, { ...st, n }) : null, nk + 'rN' + (YC < -0.02 ? 1 : 0))],
    [depth(X0, Yc), () => roofFace(nw, sw, A, Ly, st, 1.06, null, nk + 'rW')],
    [depth(X1, Yc) + 1e-3, () => chimney(chx, chy, z, roofAt(chx, chy) - 6, time)],
  ].sort((p, q) => p[0] - q[0]);
  for (const [, fn] of parts) fn();
  ctx.restore();
}
function drawLamp(l, time = 0) {
  const px = l.x * TS - cam.x, py = l.y * TS - cam.y + 10, lit = nightAmount() > 0.15;
  softShadow(ctx, px + 1, py, 9, 3);
  ctx.beginPath(); ctx.moveTo(px - 6, py); ctx.lineTo(px - 4, py - 5); ctx.lineTo(px + 4, py - 5); ctx.lineTo(px + 6, py); ctx.closePath(); // chân đế đá
  ctx.fillStyle = '#d9d3ea'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = OUT; ctx.stroke();
  blob(ctx, px - 2, py - 34, 4, 30, 2, '#8d6e8f', OUT, 1.2);
  for (const yy of [py - 12, py - 26]) blob(ctx, px - 3, yy, 6, 2.4, 1, '#a88aa9', OUT, 0.9); // khoen trang trí
  ctx.strokeStyle = '#6ccb7e'; ctx.lineWidth = 1.2; ctx.beginPath(); // dây leo
  ctx.moveTo(px - 2, py - 5); ctx.bezierCurveTo(px + 4, py - 10, px - 4, py - 16, px + 2, py - 22); ctx.stroke();
  leaf(ctx, px + 3, py - 10, 1.8, '#6ccb7e', 0.8); leaf(ctx, px - 3, py - 17, 1.8, '#6ccb7e', -0.8); petalFlower(ctx, px + 2, py - 22, 1.2, '#ff8fb1');
  if (lit) { const g = ctx.createRadialGradient(px, py - 42, 0, px, py - 42, 28); g.addColorStop(0, 'rgba(255,230,140,0.75)'); g.addColorStop(1, 'rgba(255,230,140,0)'); ctx.fillStyle = g; ctx.fillRect(px - 28, py - 70, 56, 56); }
  // lồng đèn: mái nhọn, khung, kính, ngọn lửa
  ctx.beginPath(); ctx.moveTo(px - 8, py - 47); ctx.lineTo(px, py - 54); ctx.lineTo(px + 8, py - 47); ctx.closePath(); ctx.fillStyle = '#7b5e7c'; ctx.fill(); ctx.stroke();
  disc(ctx, px, py - 55.5, 1.6, '#ffd84d', OUT, 0.9);
  blob(ctx, px - 6, py - 47, 12, 12, 2, lit ? '#ffe58a' : '#fff6d8', OUT, 1.4);
  ctx.strokeStyle = '#7b5e7c'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, py - 47); ctx.lineTo(px, py - 35); ctx.stroke();
  if (lit) { const f = Math.sin(time * 12) * 0.6; oval(ctx, px, py - 40 + f * 0.3, 1.8, 3 + f, '#ff9f43'); oval(ctx, px, py - 39.5, 0.9, 1.6, '#fff6c8'); }
  blob(ctx, px - 7, py - 36, 14, 2.6, 1, '#7b5e7c', OUT, 1);
  oval(ctx, px - 3.5, py - 44, 1.2, 2, 'rgba(255,255,255,0.85)');
  if (lit) for (let i = 0; i < 2; i++) { const a = time * (2.2 + i) + i * 3; disc(ctx, px + Math.cos(a) * 11, py - 42 + Math.sin(a * 1.3) * 6, 1, '#fff8e0', null); } // thiêu thân
}

// ---------------- Tên, bong bóng chat ----------------
function pill(g, cx, cy, text, bg, fg, border) {
  g.font = `800 11.5px ${BUBBLE_FONT}`; g.textAlign = 'center';
  const tw = g.measureText(text).width + 14;
  g.beginPath(); g.roundRect(cx - tw / 2, cy - 9, tw, 18, 9); g.fillStyle = bg; g.fill();
  g.lineWidth = 1.6; g.strokeStyle = border; g.stroke();
  g.fillStyle = fg; g.fillText(text, cx, cy + 4);
}
// Đám mây + ván lướt dưới chân khi bay (bộ vẽ 2D). front = lớp mây phủ trước chân
function drawCloudRide(g, anim, moving, front) {
  const t = performance.now() / 1000, sway = Math.sin(t * 3) * 1.5;
  if (!front) {
    g.fillStyle = '#35c9c0'; g.strokeStyle = '#1d7f7a'; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(sway, 1, 17, 5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.fillRect(-12 + sway, 0, 24, 2);
    if (moving) for (let i = 0; i < 3; i++) { const k = ((t * 2 + i / 3) % 1); g.globalAlpha = 0.5 * (1 - k); g.fillStyle = '#fff'; g.beginPath(); g.arc(-18 - k * 16, 4 + i * 2, 4 + k * 5, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1; return;
  }
  g.fillStyle = 'rgba(255,255,255,0.95)'; g.strokeStyle = 'rgba(150,180,220,0.8)'; g.lineWidth = 1.2;
  for (const [cx, cy, r] of [[-12, 6, 6], [-4, 8, 7], [5, 7, 7], [13, 5, 5.5]]) { g.beginPath(); g.arc(cx + sway, cy, r, 0, Math.PI * 2); g.fill(); g.stroke(); }
  g.beginPath(); g.ellipse(sway, 8, 18, 4.5, 0, 0, Math.PI * 2); g.fill();
}
function drawEntity(id, x, y, dir, anim, moving, hop) {
  const p = info[id]; if (!p) return;
  const px = x * TS - cam.x; let py = y * TS - cam.y;
  const [h, sx, sy] = hop || [0, 1, 1];
  if (h > 0.5 || sx !== 1) { // đang nhảy / vừa tiếp đất: bóng ở mặt đất co lại theo độ cao, thân nhân vật co giãn
    const k = 1 - Math.min(0.55, h / 50);
    if (!hop[3]) oval(ctx, px, py, 9 * k * sx, 3.4 * k, `rgba(90,50,80,${0.22 * k})`); // đứng trên mây: không vẽ bóng mờ dưới chân
    ctx.save(); ctx.translate(px, py - h); ctx.scale(sx, sy);
    if (hop[3]) drawCloudRide(ctx, anim, moving, false);
    CHAR_SHADOW = false; drawChar(ctx, 0, 0, p.look, dir, anim, h > 0.5 ? false : moving); CHAR_SHADOW = true;
    if (hop[3]) drawCloudRide(ctx, anim, moving, true);
    ctx.restore(); py -= h;
  } else drawChar(ctx, px, py, p.look, dir, anim, moving);
  const top = p.look.hat === 'wizard' ? 70 : p.look.hat === 'bunny' ? 62 : 55;
  if (p.npc) pill(ctx, px, py - top, `${p.name}`, 'rgba(225,245,255,0.95)', '#2b6f9c', '#7ac4ee');
  else if (id === myId) pill(ctx, px, py - top, p.name, 'rgba(255,240,200,0.97)', '#a55a00', '#ffb454');
  else pill(ctx, px, py - top, p.name, 'rgba(255,255,255,0.93)', '#8a3b66', '#ffb3c9');
}
// ---------------- Ruộng đồng: cây trồng theo giai đoạn (0 mầm, 1 non, 2 lớn, 3 chín) ----------------
function drawCrop(x, y, crop, st, time) {
  ctx.save(); ctx.translate(x * TS - cam.x + 16, y * TS - cam.y + 26);
  cropArt(ctx, crop, st, Math.sin(time * 2 + x * 1.3 + y) * (st + 1) * 0.5, st === 3 && Math.sin(time * 3 + x + y * 2) > 0.7);
  ctx.restore();
}
function cropArt(ctx, crop, st, sway, sparkle) { // vẽ quanh gốc (0, 0) = chân luống; dùng chung cho 2D và POV
  if (st === 0) { // mầm hai lá
    for (const [dx, dy] of [[-7, -6], [6, -2], [-1, 2]]) { leaf(ctx, dx - 2, dy, 3, '#7fd36a', -0.6); leaf(ctx, dx + 2, dy, 3, '#8fe07a', 0.6); }
    return;
  }
  if (crop === 'rice') {
    const h = st === 1 ? 10 : st === 2 ? 17 : 19, col = st === 3 ? '#e8c24a' : '#6cc55a';
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      const bx = i * 5, tip = bx + sway + i;
      ctx.strokeStyle = st === 3 ? '#c9a23a' : '#5aae4a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx, 2); ctx.quadraticCurveTo(bx, -h * 0.6, tip, -h); ctx.stroke();
      if (st >= 2) { ctx.strokeStyle = col; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(tip, -h); ctx.quadraticCurveTo(tip + 4, -h + 3, tip + 5, -h + 8); ctx.stroke(); } // bông lúa trĩu xuống
    }
  } else if (crop === 'carrot') {
    for (let i = -1; i <= 1; i++) {
      const bx = i * 8;
      if (st === 3) { ctx.fillStyle = '#ff8c2a'; ctx.beginPath(); ctx.moveTo(bx - 3.5, -1); ctx.lineTo(bx + 3.5, -1); ctx.lineTo(bx, 6); ctx.closePath(); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.stroke(); }
      const n = st + 1; for (let k = 0; k < n; k++) leaf(ctx, bx + (k - (n - 1) / 2) * 2.5 + sway * 0.4, -3 - st * 2, 2.6 + st, k % 2 ? '#5fc24f' : '#7ad864', (k - (n - 1) / 2) * 0.5);
    }
  } else { // dưa hấu: dây bò, quả lớn dần
    ctx.strokeStyle = '#4fa641'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-12, 0); ctx.quadraticCurveTo(-4, -6, 2, -1); ctx.quadraticCurveTo(8, 4, 12, -3); ctx.stroke();
    for (const [dx, dy] of [[-9, -3], [0, -4], [10, -5]]) leaf(ctx, dx, dy, 3.4, '#62bf52', dx * 0.05);
    if (st >= 2) {
      const r = st === 3 ? 8 : 5;
      oval(ctx, 3, -r + 3, r * 1.25, r, '#3f9a3a', OUT, 1.3);
      ctx.strokeStyle = '#2b6e2a'; ctx.lineWidth = 1.4; for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.ellipse(3 + k * r * 0.45, -r + 3, r * 0.2, r * 0.9, 0, 0, TAU); ctx.stroke(); }
      if (st === 3) oval(ctx, 0, -r, 2, 1.2, 'rgba(255,255,255,0.6)');
    }
  }
  if (sparkle) star(ctx, 10, -18, 2.6, '#fff6a8'); // lấp lánh: chín rồi, gặt được
}

// ---------------- Thú cưng: nhỏ, đi theo chủ, nhún nhảy khi chạy ----------------
const PET_LOOK = { cat: ['#ffb347', '#fff1dc'], dog: ['#d9a46a', '#fff3e0'], chick: ['#ffe14d', '#fff7b0'], bunny: ['#ffffff', '#ffd6e4'] };
function drawPetArt(g, kind, dir, anim, moving) {
  const [c1, c2] = PET_LOOK[kind] || PET_LOOK.cat, hop = moving ? Math.abs(Math.sin(anim * 12)) * 3 : 0, side = dir === 'left' ? -1 : 1;
  oval(g, 0, 0, 8, 2.8, 'rgba(90,50,80,0.22)');
  g.save(); g.translate(0, -hop);
  if (kind === 'chick') {
    disc(g, 0, -8, 7, c1); disc(g, side * 2, -14, 5, c1);
    g.fillStyle = '#ff9f1c'; g.beginPath(); g.moveTo(side * 6.5, -14.5); g.lineTo(side * 9.5, -13); g.lineTo(side * 6.5, -12); g.fill();
    disc(g, side * 3.5, -15, 1, OUT, null); oval(g, -side * 3, -8, 3.5, 2.5, c2, null);
  } else {
    oval(g, 0, -6, 8.5, 5.5, c1, OUT, 1.3); // thân
    if (kind === 'cat' || kind === 'dog') { g.strokeStyle = OUT; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-side * 7, -7); g.quadraticCurveTo(-side * 12, -10 + Math.sin(anim * 9) * 2, -side * 10, -15); g.stroke(); g.strokeStyle = c1; g.lineWidth = 1.4; g.stroke(); }
    else disc(g, -side * 8, -7, 2.6, c2); // đuôi thỏ bông
    const hx = side * 5, hy = -13;
    if (kind === 'bunny') for (const e of [-1, 1]) { oval(g, hx + e * 2.5, hy - 9, 1.9, 5.5, c1, OUT, 1.2); oval(g, hx + e * 2.5, hy - 9, 0.9, 3.8, c2, null); }
    disc(g, hx, hy, 6, c1);
    if (kind === 'cat') for (const e of [-1, 1]) { g.beginPath(); g.moveTo(hx + e * 1.5, hy - 5); g.lineTo(hx + e * 5.5, hy - 9.5); g.lineTo(hx + e * 5.5, hy - 3.5); g.closePath(); g.fillStyle = c1; g.fill(); g.lineWidth = 1.2; g.strokeStyle = OUT; g.stroke(); }
    if (kind === 'dog') for (const e of [-1, 1]) oval(g, hx + e * 5, hy + 1, 2.2, 4, '#a8743f', OUT, 1.1, e * 0.3);
    oval(g, hx + side * 1.5, hy + 2, 3, 2, c2, null);
    if (dir !== 'up') { disc(g, hx - 2 + side, hy - 1, 1.1, OUT, null); disc(g, hx + 2 + side, hy - 1, 1.1, OUT, null); disc(g, hx + side * 2, hy + 1.6, 0.9, '#ff7aa2', null); }
  }
  g.restore();
}
function drawPet(ownerId, x, y, dir, anim, moving) {
  const p = info[ownerId], pet = p && p.pet; if (!pet) return;
  const px = x * TS - cam.x, py = y * TS - cam.y;
  ctx.save(); ctx.translate(px, py); drawPetArt(ctx, pet.kind, dir, anim, moving); ctx.restore();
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

// ---------------- Nội thất trong nhà ----------------
const ROOM_STYLE = [ // giấy dán tường, sọc, sàn
  ['#ffe3ee', '#ffd1e0', '#f3d3a6'], ['#ffe9d6', '#ffd9b8', '#e8c49a'], ['#e3f7e6', '#cdeed3', '#f0d6ae'], ['#ece6ff', '#ddd3ff', '#e9cfa6'],
  ['#fff1d6', '#ffe4b0', '#f1cf9f'], ['#ffe0f0', '#ffc9e3', '#f5d8b0'], ['#e2f0ff', '#cfe3ff', '#e6c79c'], ['#fff0e6', '#ffdccc', '#f3d6ab'],
];
const roomStyle = r => ROOM_STYLE[Math.floor((r.x0 - 1000) / 60) % ROOM_STYLE.length] || ROOM_STYLE[0];
function drawRoomTile(x, y, t, lx, ly, r, time) {
  if (r.theme === 'cafe') return drawCafeTile(x, y, t, lx, ly, r, time);
  if (r.theme === 'motel') return drawMotelTile(x, y, t, lx, ly, r, time);
  const px = x * TS - cam.x, py = y * TS - cam.y, st = roomStyle(r), S = TS + 0.75;
  if (t === T.WALL) {
    const edge = lx === 0 || lx === r.w - 1;
    ctx.fillStyle = ly === 0 ? '#c98fa8' : edge ? '#d7a6c4' : '#c98fa8'; ctx.fillRect(px, py, S, S);
    ctx.fillStyle = '#ecc6db'; ctx.fillRect(px, py, S, 6);
    return;
  }
  ctx.fillStyle = ly % 2 ? st[2] : shade(st[2], 0.96); ctx.fillRect(px, py, S, S); // ván sàn gỗ
  ctx.fillStyle = 'rgba(150,95,60,0.22)'; ctx.fillRect(px, py + TS - 1.5, S, 1.5);
  ctx.fillRect(px + ((lx * 13 + ly * 7) % 3) * 10 + 4, py, 1.5, TS);
  if (lx >= 4 && lx <= 7 && ly >= 4 && ly <= 6) { // thảm tròn giữa phòng
    ctx.fillStyle = 'rgba(255,143,177,0.35)'; ctx.fillRect(px, py, S, S);
    if (lx === 5 && ly === 5) heart(ctx, px + TS, py + 18, 7, 'rgba(255,255,255,0.8)');
  }
  if (t === T.MAT) {
    blob(ctx, px + 3, py + 6, TS - 6, TS - 10, 6, '#ff9fbf', OUT, 1.2);
    ctx.font = '800 9px "Nunito", system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('RA', px + TS / 2, py + 21);
    ctx.globalAlpha = 0.6 + Math.sin(time * 4) * 0.3; heart(ctx, px + TS / 2, py + 2, 4, '#ff5c8a'); ctx.globalAlpha = 1;
  }
}
// Bức tường phía sau (đứng thẳng), có cửa sổ và biển tên
function drawBackWall(r, time, night) {
  if (r.theme === 'cafe') return drawCafeWall(r, time, night);
  if (r.theme === 'motel') return drawMotelWall(r, time, night);
  const st = roomStyle(r), x0 = (r.x0 + 1) * TS - cam.x, w = (r.w - 2) * TS, base = (r.y0 + 1) * TS - cam.y, hgt = TS * 2.3, top = base - hgt;
  ctx.fillStyle = st[0]; ctx.fillRect(x0, top, w, hgt);
  ctx.fillStyle = st[1]; for (let i = 0; i < w; i += 16) ctx.fillRect(x0 + i, top, 7, hgt);
  ctx.fillStyle = '#c98fa8'; ctx.fillRect(x0, base - 8, w, 8); ctx.fillStyle = '#e8b4cc'; ctx.fillRect(x0, top, w, 5);
  for (const wx of [0.22, 0.78]) { // cửa sổ: ngày xanh trời, đêm tím có sao
    const cx = x0 + w * wx, cy = top + hgt * 0.42;
    blob(ctx, cx - 20, cy - 17, 40, 32, 10, night > 0.5 ? '#3b3172' : '#bfe6ff', OUT, 1.6);
    if (night > 0.5) { star(ctx, cx - 8, cy - 6, 3, '#fff6a8'); star(ctx, cx + 9, cy + 3, 2.2, '#fff'); }
    else { oval(ctx, cx - 4, cy + 2, 9, 4, '#fff', null); oval(ctx, cx + 6, cy, 6, 3, '#fff', null); }
    ctx.strokeStyle = OUT; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(cx, cy - 17); ctx.lineTo(cx, cy + 15); ctx.moveTo(cx - 20, cy - 1); ctx.lineTo(cx + 20, cy - 1); ctx.stroke();
    oval(ctx, cx, cy + 17, 23, 3.5, '#ffb3c9', OUT, 1.2);
  }
  ctx.font = '800 12px "Baloo 2", "Nunito", system-ui'; ctx.textAlign = 'center';
  const tw = ctx.measureText(r.name).width + 20;
  blob(ctx, x0 + w / 2 - tw / 2, top + 6, tw, 20, 10, '#fff7fb', '#ff8fb1', 2);
  ctx.fillStyle = '#c2255c'; ctx.fillText(r.name, x0 + w / 2, top + 20);
}
// Đồ nội thất: (px, py) là góc trên-trái chỗ đặt, w × h là kích thước chỗ đặt; đồ được vẽ "đứng" lên phía trên
function drawFurn(kind, px, py, w, h, time, theme, seg) {
  const b = py + h; // mép dưới (chân đồ)
  oval(ctx, px + w / 2, b - 3, w / 2 - 2, 4, 'rgba(90,50,80,0.18)');
  if (theme === 'motel' && drawMotelFurn(kind, px, py, w, h, time)) return;
  if (theme === 'cafe' && drawCafeFurn(kind, px, py, w, h, time, seg || { i: 0, n: 1 })) return;
  switch (kind) {
    case 'bed':
      blob(ctx, px + 3, py - 8, w - 6, h + 4, 7, '#c58a5a');
      blob(ctx, px + 5, py - 2, w - 10, h - 6, 6, '#fff');
      blob(ctx, px + 5, py + 12, w - 10, h - 20, 6, '#ff9fbf'); heart(ctx, px + w / 2, py + h / 2 + 8, 5, '#fff');
      blob(ctx, px + 8, py, w - 16, 9, 4, '#fff6fb');
      break;
    case 'table':
      blob(ctx, px + 4, b - 16, 4, 13, 2, '#b57a4a'); blob(ctx, px + w - 8, b - 16, 4, 13, 2, '#b57a4a');
      blob(ctx, px + 1, b - 24, w - 2, 10, 5, '#e0a873');
      disc(ctx, px + w * 0.35, b - 25, 4, '#fff'); disc(ctx, px + w * 0.65, b - 26, 3.5, '#ffd1e0');
      break;
    case 'counter':
      blob(ctx, px + 1, b - 26, w - 2, 24, 4, '#d9a066'); blob(ctx, px, b - 30, w, 7, 3, '#f0c48c');
      for (let i = 1; i < w / TS; i++) { ctx.fillStyle = 'rgba(120,70,40,.3)'; ctx.fillRect(px + i * TS, b - 22, 1.5, 18); }
      disc(ctx, px + 12, b - 33, 4, '#ffe066');
      break;
    case 'shelf': case 'books': case 'potions': {
      const hh = kind === 'shelf' ? 36 : 50;
      blob(ctx, px + 1, b - hh - 2, w - 2, hh, 4, '#c58a5a');
      for (let r = 0; r < (kind === 'shelf' ? 2 : 3); r++) {
        const ry = b - hh + 4 + r * 15;
        ctx.fillStyle = '#8f5d3b'; ctx.fillRect(px + 4, ry + 11, w - 8, 2.5);
        for (let i = 0; px + 6 + i * 7 < px + w - 8; i++) {
          const c = ['#ff8fb1', '#8fd0ff', '#ffd23f', '#b79cf2', '#7fd49a'][(i + r * 2) % 5];
          if (kind === 'potions') { disc(ctx, px + 9 + i * 7, ry + 7, 3, c, OUT, 1); }
          else if (kind === 'books') { blob(ctx, px + 6 + i * 7, ry, 5, 11, 1, c, OUT, 0.8); }
          else if (i % 3 === 0) { disc(ctx, px + 9 + i * 7, ry + 7, 3.5, c, OUT, 1); }
        }
      }
      if (kind === 'potions') { ctx.globalAlpha = 0.5 + Math.sin(time * 3) * 0.3; star(ctx, px + w - 10, b - hh + 2, 3, '#fff6a8'); ctx.globalAlpha = 1; }
      break;
    }
    case 'barrel':
      blob(ctx, px + 5, b - 26, w - 10, 24, 8, '#c58a5a'); ctx.fillStyle = '#8f5d3b'; ctx.fillRect(px + 5, b - 20, w - 10, 2.5); ctx.fillRect(px + 5, b - 10, w - 10, 2.5);
      oval(ctx, px + w / 2, b - 26, w / 2 - 5, 3.5, '#e0a873', OUT, 1.2);
      break;
    case 'plant':
      blob(ctx, px + 9, b - 14, 14, 12, 4, '#ff9f7a');
      for (const [ox, oy, r] of [[-5, -20, 6], [5, -22, 6], [0, -28, 6.5]]) disc(ctx, px + 16 + ox, b + oy + Math.sin(time * 2 + ox) * 0.6, r, '#7fd49a');
      break;
    case 'furnace':
      blob(ctx, px + 2, b - 40, w - 4, 38, 8, '#a8a0b8'); blob(ctx, px + w / 2 - 14, b - 24, 28, 18, 8, '#4a3550');
      ctx.globalAlpha = 0.75 + Math.sin(time * 9) * 0.2; oval(ctx, px + w / 2, b - 13, 9, 5 + Math.sin(time * 7) * 1.5, '#ff9a3c'); oval(ctx, px + w / 2, b - 12, 5, 3, '#ffe066'); ctx.globalAlpha = 1;
      break;
    case 'anvil':
      blob(ctx, px + 10, b - 14, 12, 12, 2, '#6d6580'); blob(ctx, px + 3, b - 22, 26, 9, 4, '#8f86a3');
      break;
    case 'rack':
      blob(ctx, px + 2, b - 12, w - 4, 6, 3, '#b57a4a');
      for (let i = 0; i < w / 12 - 1; i++) { const sx = px + 10 + i * 12; ctx.strokeStyle = '#8f5d3b'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(sx, b - 8); ctx.lineTo(sx, b - 44); ctx.stroke(); ctx.fillStyle = '#d6dbe8'; ctx.beginPath(); ctx.moveTo(sx, b - 52); ctx.lineTo(sx - 3, b - 44); ctx.lineTo(sx + 3, b - 44); ctx.closePath(); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.stroke(); }
      break;
    case 'desk':
      blob(ctx, px + 2, b - 22, w - 4, 20, 4, '#c58a5a'); blob(ctx, px, b - 26, w, 7, 3, '#e0a873');
      blob(ctx, px + 10, b - 33, 14, 8, 2, '#fff'); disc(ctx, px + w - 14, b - 30, 3.5, '#4a3550');
      break;
    case 'wardrobe':
      blob(ctx, px + 2, b - 48, w - 4, 46, 6, '#d9a066'); ctx.fillStyle = '#8f5d3b'; ctx.fillRect(px + w / 2 - 0.75, b - 44, 1.5, 38);
      disc(ctx, px + w / 2 - 4, b - 25, 1.8, '#ffe066'); disc(ctx, px + w / 2 + 4, b - 25, 1.8, '#ffe066');
      break;
    case 'fireplace':
      blob(ctx, px + 2, b - 42, w - 4, 40, 6, '#e8b4a0'); blob(ctx, px - 2, b - 46, w + 4, 8, 4, '#c98f7a');
      blob(ctx, px + w / 2 - 18, b - 28, 36, 24, 10, '#4a3550');
      ctx.globalAlpha = 0.8 + Math.sin(time * 8) * 0.15;
      heart(ctx, px + w / 2, b - 12 - Math.sin(time * 6) * 1.5, 7, '#ff9a3c'); heart(ctx, px + w / 2, b - 10, 4, '#ffe066'); ctx.globalAlpha = 1;
      break;
    case 'dummy':
      blob(ctx, px + 15, b - 10, 3, 8, 1, '#8f5d3b'); oval(ctx, px + 16, b - 3, 7, 2.5, '#8f5d3b');
      blob(ctx, px + 8, b - 34, 16, 24, 8, '#ff9fbf'); disc(ctx, px + 16, b - 38, 5, '#f0d3b8');
      break;
    default: blob(ctx, px + 2, b - 20, w - 4, 18, 4, '#d9a066');
  }
}

// ================= Nhà nghỉ Ven Đường: giao diện riêng =================
// Tông bạc hà - gỗ mật ong, thảm đỏ hồng dẫn lối, góc sofa, đèn ngủ vàng ấm
const MOTEL = { paper: '#e6f4ef', paper2: '#cde9df', wood: '#c9a27a', wood2: '#a97c55', floor: ['#ecc896', '#e4bc86'], runner: '#e8577a', gold: '#ffd23f', rug: '#7fcfc0' };
function drawMotelTile(x, y, t, lx, ly, r, time) {
  const px = x * TS - cam.x, py = y * TS - cam.y, S = TS + 0.75;
  if (t === T.WALL) {
    ctx.fillStyle = ly === 0 ? MOTEL.wood2 : '#b88a62'; ctx.fillRect(px, py, S, S);
    ctx.fillStyle = '#e2c09a'; ctx.fillRect(px, py, S, 6);
    if (ly === r.h - 1) { ctx.fillStyle = 'rgba(80,50,30,.25)'; ctx.fillRect(px, py + 6, S, 2); }
    return;
  }
  // sàn gỗ ván chéo (xương cá)
  ctx.fillStyle = MOTEL.floor[(lx + ly) % 2]; ctx.fillRect(px, py, S, S);
  ctx.strokeStyle = 'rgba(140,90,50,0.22)'; ctx.lineWidth = 1.2; ctx.beginPath();
  if ((lx + ly) % 2) { ctx.moveTo(px, py + TS / 2); ctx.lineTo(px + TS, py + TS / 2); } else { ctx.moveTo(px + TS / 2, py); ctx.lineTo(px + TS / 2, py + TS); }
  ctx.stroke();
  const mid = Math.floor(r.w / 2);
  if ((lx === mid - 1 || lx === mid) && ly >= 3) { // thảm đỏ dẫn từ cửa vào
    ctx.fillStyle = MOTEL.runner; ctx.fillRect(px, py, S, S);
    ctx.fillStyle = MOTEL.gold; ctx.fillRect(lx === mid - 1 ? px + 2 : px + TS - 4, py, 2.5, S);
    if (ly % 2) { ctx.globalAlpha = 0.55; heart(ctx, lx === mid - 1 ? px + TS : px, py + 18, 4.5, '#ffd1e0'); ctx.globalAlpha = 1; }
    if (ly === 3) { ctx.fillStyle = MOTEL.gold; ctx.fillRect(px, py, S, 2.5); }
  }
  if (lx >= 1 && lx <= 4 && ly >= 5 && ly <= 9) { // thảm tròn góc sofa
    const cx = (r.x0 + 2.5) * TS - cam.x, cy = (r.y0 + 7.3) * TS - cam.y;
    ctx.save(); ctx.beginPath(); ctx.rect(px, py, S, S); ctx.clip();
    oval(ctx, cx, cy, 2.2 * TS, 1.9 * TS, MOTEL.rug, null); oval(ctx, cx, cy, 1.8 * TS, 1.5 * TS, null, '#fff', 2);
    ctx.restore();
  }
  if (t === T.MAT) {
    blob(ctx, px + 2, py + 6, TS - 4, TS - 10, 6, MOTEL.runner, OUT, 1.2);
    ctx.font = '800 9px "Nunito", system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('RA', px + TS / 2, py + 21);
    ctx.globalAlpha = 0.6 + Math.sin(time * 4) * 0.3; heart(ctx, px + TS / 2, py + 2, 4, MOTEL.gold); ctx.globalAlpha = 1;
  }
}
function drawMotelWall(r, time, night) {
  const x0 = (r.x0 + 1) * TS - cam.x, w = (r.w - 2) * TS, base = (r.y0 + 1) * TS - cam.y, hgt = TS * 2.6, top = base - hgt;
  // giấy dán tường hoạ tiết thoi + ốp gỗ chân tường
  ctx.fillStyle = MOTEL.paper; ctx.fillRect(x0, top, w, hgt);
  ctx.fillStyle = MOTEL.paper2;
  for (let yy = top + 10; yy < base - 26; yy += 18) for (let xx = x0 + ((yy - top) % 36 ? 9 : 0); xx < x0 + w; xx += 18) {
    ctx.beginPath(); ctx.moveTo(xx, yy - 4); ctx.lineTo(xx + 4, yy); ctx.lineTo(xx, yy + 4); ctx.lineTo(xx - 4, yy); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = MOTEL.wood; ctx.fillRect(x0, base - 24, w, 24); ctx.fillStyle = MOTEL.wood2; ctx.fillRect(x0, base - 24, w, 3); ctx.fillRect(x0, base - 3, w, 3);
  for (let xx = x0 + 16; xx < x0 + w; xx += 32) { ctx.fillStyle = 'rgba(120,80,45,.25)'; ctx.fillRect(xx, base - 20, 1.5, 16); }
  ctx.fillStyle = '#b6dccf'; ctx.fillRect(x0, top, w, 6);
  const X = tx => (r.x0 + tx) * TS - cam.x; // toạ độ theo ô trong phòng
  // bảng treo chìa khoá phía trên quầy lễ tân
  blob(ctx, X(1.4), top + 14, TS * 2.6, 34, 6, '#a97c55', OUT, 1.4);
  ctx.font = '800 9px "Nunito", system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff6e0'; ctx.fillText('CHÌA KHOÁ', X(2.7), top + 24);
  for (let i = 0; i < 5; i++) { const kx = X(1.75) + i * 14; disc(ctx, kx, top + 30, 1.5, '#5b3a4a', null); ctx.strokeStyle = MOTEL.gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(kx, top + 30); ctx.lineTo(kx, top + 40); ctx.stroke(); disc(ctx, kx, top + 42, 3, i === 2 ? null : MOTEL.gold, OUT, 1); }
  // biển "Lễ tân"
  blob(ctx, X(1.6), base - 46, TS * 2.2, 15, 7, '#fff', MOTEL.runner, 1.6);
  ctx.fillStyle = MOTEL.runner; ctx.font = '800 10px "Nunito", system-ui'; ctx.fillText('🛎️ LỄ TÂN', X(2.7), base - 35);
  // tranh phong cảnh (con đường ven biển)
  blob(ctx, X(7) - 26, top + 14, 52, 36, 4, '#d9a066', OUT, 1.6);
  ctx.fillStyle = '#bfe6ff'; ctx.fillRect(X(7) - 21, top + 19, 42, 26);
  ctx.fillStyle = '#7fcfc0'; ctx.fillRect(X(7) - 21, top + 33, 42, 12);
  ctx.fillStyle = '#f0d3a8'; ctx.beginPath(); ctx.moveTo(X(7) - 6, top + 45); ctx.lineTo(X(7) + 6, top + 45); ctx.lineTo(X(7) + 1, top + 33); ctx.lineTo(X(7) - 1, top + 33); ctx.closePath(); ctx.fill();
  disc(ctx, X(7) + 12, top + 25, 4, '#ffd23f', null);
  // cửa sổ có rèm, mỗi giường một ô
  for (const wx of [9.5, 12.5, 14.5]) {
    const cx = X(wx), cy = top + hgt * 0.4;
    blob(ctx, cx - 15, cy - 15, 30, 28, 8, night > 0.5 ? '#3b3172' : '#bfe6ff', OUT, 1.5);
    if (night > 0.5) star(ctx, cx + 4, cy - 4, 2.6, '#fff6a8'); else oval(ctx, cx - 2, cy + 2, 7, 3, '#fff', null);
    ctx.fillStyle = '#ff9fbf'; // rèm hai bên, khẽ đung đưa
    const sway = Math.sin(time * 1.5 + wx) * 1.5;
    ctx.beginPath(); ctx.moveTo(cx - 17, cy - 17); ctx.quadraticCurveTo(cx - 8 + sway, cy, cx - 15, cy + 15); ctx.lineTo(cx - 17, cy + 15); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + 17, cy - 17); ctx.quadraticCurveTo(cx + 8 + sway, cy, cx + 15, cy + 15); ctx.lineTo(cx + 17, cy + 15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = MOTEL.wood2; ctx.fillRect(cx - 19, cy - 19, 38, 3);
  }
  // đèn tường toả sáng
  for (const lx_ of [5.5, 11.5]) {
    const cx = X(lx_), cy = base - 48;
    ctx.globalAlpha = 0.25 + night * 0.35 + Math.sin(time * 3 + lx_) * 0.04;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 34); g.addColorStop(0, '#fff2b8'); g.addColorStop(1, 'rgba(255,242,184,0)');
    ctx.fillStyle = g; ctx.fillRect(cx - 34, cy - 34, 68, 68); ctx.globalAlpha = 1;
    blob(ctx, cx - 6, cy - 4, 12, 10, 4, '#fff3c4', OUT, 1.2); ctx.fillStyle = MOTEL.wood2; ctx.fillRect(cx - 1.5, cy + 6, 3, 6);
  }
  // biển tên
  ctx.font = '800 12px "Baloo 2", "Nunito", system-ui'; ctx.textAlign = 'center';
  const label = `${r.name} · 🌙 Nghỉ trọ 20.000₫`, tw = ctx.measureText(label).width + 22;
  blob(ctx, x0 + w / 2 - tw / 2, top - 4, tw, 21, 10, '#fff7fb', MOTEL.runner, 2);
  ctx.fillStyle = '#c2255c'; ctx.fillText(label, x0 + w / 2, top + 11);
}
function drawMotelFurn(kind, px, py, w, h, time) {
  const b = py + h;
  switch (kind) {
    case 'reception': // quầy lễ tân: mặt gỗ, chuông, sổ khách, chậu hoa nhỏ
      blob(ctx, px + 1, b - 30, w - 2, 28, 5, MOTEL.wood); blob(ctx, px - 2, b - 34, w + 4, 8, 4, '#e2c09a');
      ctx.fillStyle = MOTEL.wood2; for (let i = 1; i < 4; i++) ctx.fillRect(px + i * w / 4, b - 26, 1.5, 22);
      ctx.fillStyle = MOTEL.gold; ctx.fillRect(px + 6, b - 15, w - 12, 2);
      blob(ctx, px + 14, b - 42, 22, 9, 2, '#fff', OUT, 1); ctx.fillStyle = '#e8577a'; ctx.fillRect(px + 24.5, b - 42, 1.5, 9); // sổ khách
      { const by = b - 37 - (Math.sin(time * 2) > 0.97 ? 2 : 0); ctx.beginPath(); ctx.arc(px + w - 30, by, 6, Math.PI, 0); ctx.fillStyle = MOTEL.gold; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fillStyle = '#c99a2e'; ctx.fillRect(px + w - 37, by, 14, 2.5); disc(ctx, px + w - 30, by - 7, 1.6, MOTEL.gold, OUT, 1); } // chuông
      blob(ctx, px + w - 14, b - 44, 9, 9, 3, '#ff9f7a', OUT, 1); disc(ctx, px + w - 9.5, b - 47, 3.5, '#ff8fb1', null); disc(ctx, px + w - 6, b - 45, 2.5, '#fff6a8', null);
      return true;
    case 'coatrack':
      ctx.strokeStyle = MOTEL.wood2; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px + 16, b - 4); ctx.lineTo(px + 16, b - 50); ctx.moveTo(px + 16, b - 46); ctx.lineTo(px + 8, b - 52); ctx.moveTo(px + 16, b - 46); ctx.lineTo(px + 24, b - 52); ctx.stroke();
      oval(ctx, px + 16, b - 3, 9, 3, MOTEL.wood2);
      blob(ctx, px + 4, b - 50, 8, 22, 4, '#7fcfc0', OUT, 1); // khăn len
      ctx.strokeStyle = '#ff8fb1'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(px + 24, b - 50); ctx.lineTo(px + 25, b - 20); ctx.stroke(); // ô hồng
      return true;
    case 'clock': { // đồng hồ quả lắc
      blob(ctx, px + 7, b - 58, 18, 56, 5, MOTEL.wood2); disc(ctx, px + 16, b - 47, 7, '#fff8e8', OUT, 1.2);
      const a = (time % 60) / 60 * Math.PI * 2; ctx.strokeStyle = OUT; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(px + 16, b - 47); ctx.lineTo(px + 16 + Math.sin(a) * 5, b - 47 - Math.cos(a) * 5); ctx.moveTo(px + 16, b - 47); ctx.lineTo(px + 19, b - 46); ctx.stroke();
      blob(ctx, px + 11, b - 36, 10, 28, 3, '#5b3a4a');
      const sw = Math.sin(time * 3.2) * 0.35; ctx.strokeStyle = MOTEL.gold; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(px + 16, b - 34); ctx.lineTo(px + 16 + Math.sin(sw) * 18, b - 34 + Math.cos(sw) * 18); ctx.stroke();
      disc(ctx, px + 16 + Math.sin(sw) * 18, b - 34 + Math.cos(sw) * 18, 3, MOTEL.gold, OUT, 1);
      return true;
    }
    case 'nightstand': { // tủ đầu giường + đèn ngủ toả sáng
      blob(ctx, px + 5, b - 20, w - 10, 18, 3, MOTEL.wood); disc(ctx, px + w / 2, b - 12, 1.8, MOTEL.gold, OUT, 0.8);
      const g = ctx.createRadialGradient(px + w / 2, b - 32, 0, px + w / 2, b - 32, 30);
      g.addColorStop(0, `rgba(255,236,160,${0.55 + Math.sin(time * 2.5) * 0.06})`); g.addColorStop(1, 'rgba(255,236,160,0)');
      ctx.fillStyle = g; ctx.fillRect(px + w / 2 - 30, b - 62, 60, 60);
      ctx.fillStyle = MOTEL.wood2; ctx.fillRect(px + w / 2 - 1, b - 28, 2, 8);
      ctx.beginPath(); ctx.moveTo(px + w / 2 - 8, b - 28); ctx.lineTo(px + w / 2 + 8, b - 28); ctx.lineTo(px + w / 2 + 5, b - 38); ctx.lineTo(px + w / 2 - 5, b - 38); ctx.closePath();
      ctx.fillStyle = '#fff3c4'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.stroke();
      return true;
    }
    case 'screen': // bình phong vẽ hoa anh đào
      for (let i = 0; i < 3; i++) {
        const sx = px + 2 + i * 9.5, sy = b - 58 + (i % 2) * 2;
        blob(ctx, sx, sy, 10, 54, 2, '#fff6ef', MOTEL.wood2, 1.6);
        for (let k = 0; k < 2; k++) { const fy = sy + 12 + k * 18 + i * 4; for (let p = 0; p < 5; p++) disc(ctx, sx + 5 + Math.cos(p * 1.257) * 2.2, fy + Math.sin(p * 1.257) * 2.2, 1.5, '#ffb3c9', null); }
      }
      return true;
    case 'bed': // giường nhà nghỉ: chăn bạc hà kẻ ô, gối trắng, gấu bông
      blob(ctx, px + 2, py - 10, w - 4, h + 6, 6, MOTEL.wood2);
      blob(ctx, px + 4, py - 3, w - 8, h - 6, 5, '#fff');
      blob(ctx, px + 4, py + 12, w - 8, h - 20, 5, MOTEL.rug);
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.2; ctx.beginPath();
      for (let i = 1; i < 3; i++) { ctx.moveTo(px + 4 + i * (w - 8) / 3, py + 12); ctx.lineTo(px + 4 + i * (w - 8) / 3, py + h - 8); } ctx.stroke();
      blob(ctx, px + 7, py - 1, w - 14, 9, 4, '#fffafc');
      disc(ctx, px + w / 2, py + 22, 4.5, '#e0a873', OUT, 1); disc(ctx, px + w / 2 - 3.5, py + 18, 1.8, '#e0a873', OUT, 0.8); disc(ctx, px + w / 2 + 3.5, py + 18, 1.8, '#e0a873', OUT, 0.8);
      return true;
    case 'sofa':
      blob(ctx, px + 2, b - 36, w - 4, 20, 9, '#ff8fb1'); // lưng ghế
      blob(ctx, px + 4, b - 22, w - 8, 16, 6, '#ffb3c9');
      blob(ctx, px, b - 28, 10, 24, 5, '#ff8fb1'); blob(ctx, px + w - 10, b - 28, 10, 24, 5, '#ff8fb1');
      ctx.strokeStyle = 'rgba(194,37,92,.35)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px + w / 3, b - 21); ctx.lineTo(px + w / 3, b - 8); ctx.moveTo(px + 2 * w / 3, b - 21); ctx.lineTo(px + 2 * w / 3, b - 8); ctx.stroke();
      blob(ctx, px + 14, b - 32, 14, 11, 5, MOTEL.rug); heart(ctx, px + w - 22, b - 26, 5, '#fff'); // gối tựa
      return true;
    case 'coffeetable':
      blob(ctx, px + 8, b - 12, 4, 10, 2, MOTEL.wood2); blob(ctx, px + w - 12, b - 12, 4, 10, 2, MOTEL.wood2);
      oval(ctx, px + w / 2, b - 15, w / 2 - 4, 7, '#e2c09a', OUT, 1.4);
      oval(ctx, px + w / 2 - 14, b - 17, 8, 3, '#fff', OUT, 1); for (let i = 0; i < 3; i++) disc(ctx, px + w / 2 - 18 + i * 4, b - 18, 1.8, '#c58a5a', null); // đĩa bánh quy
      blob(ctx, px + w / 2 + 6, b - 20, 14, 8, 1, '#fff', OUT, 0.8); ctx.fillStyle = '#5b3a4a'; ctx.fillRect(px + w / 2 + 8, b - 18, 9, 1); ctx.fillRect(px + w / 2 + 8, b - 16, 7, 1); // tờ báo
      blob(ctx, px + w / 2 + 24, b - 23, 6, 7, 2, '#fff', OUT, 1); // tách trà
      ctx.globalAlpha = 0.5; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px + w / 2 + 27, b - 25); ctx.quadraticCurveTo(px + w / 2 + 30 + Math.sin(time * 3) * 2, b - 30, px + w / 2 + 27, b - 35); ctx.stroke(); ctx.globalAlpha = 1;
      return true;
    case 'suitcase': {
      const col = (px | 0) % 2 ? '#7fb2ff' : '#ff9f7a';
      blob(ctx, px + 6, b - 26, 20, 24, 4, col); ctx.strokeStyle = OUT; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(px + 12, b - 26); ctx.lineTo(px + 12, b - 31); ctx.lineTo(px + 20, b - 31); ctx.lineTo(px + 20, b - 26); ctx.stroke();
      disc(ctx, px + 13, b - 17, 3, '#fff6a8', OUT, 0.8); blob(ctx, px + 17, b - 12, 6, 5, 1, '#fff', OUT, 0.8); // tem dán
      return true;
    }
  }
  return false;
}

// ================= Cafe 448: giao diện riêng theo bộ slide menu =================
// Bảng màu lấy từ slide: nâu espresso, caramel, kem sữa, latte, mocha
const CAFE_C = { dark: '#3b2a20', dark2: '#4e392c', caramel: '#c8874a', cream: '#f5ede3', latte: '#d9c2a7', mocha: '#8a7360', milk: '#fffaf3', chalk: '#2f3a33' };
function steam(g, x, y, time, n = 2) {
  g.save(); g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.6; g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const p = (time * 0.7 + i / n) % 1, ox = x + (i - (n - 1) / 2) * 5;
    g.globalAlpha = 0.8 * (1 - p);
    g.beginPath(); g.moveTo(ox, y - p * 10); g.quadraticCurveTo(ox + 4 * Math.sin(time * 3 + i), y - 5 - p * 10, ox, y - 10 - p * 10); g.stroke();
  }
  g.restore();
}
function cup(g, x, y, s, fill = CAFE_C.milk) { // ly cà phê nhỏ có quai
  blob(g, x - 4 * s, y - 7 * s, 8 * s, 7 * s, [1, 1, 3 * s, 3 * s], fill, OUT, 1);
  g.strokeStyle = OUT; g.lineWidth = 1; g.beginPath(); g.arc(x + 4.5 * s, y - 4 * s, 2 * s, -Math.PI / 2, Math.PI / 2); g.stroke();
}
// Mặt tiền quán (vẽ trên mặt tường trước của khối nhà 3D; u = 0..len trái->phải, v âm = lên trên)
const CAFE_HOUSE = { wall: '#f5ede3', roof: '#6b4a36', roofHi: '#8a6248', trim: '#c8874a' };
function cafeFront(g, h, len, st, night, time) {
  const C = CAFE_C, H = HM.wall;
  wallBase(g, len, st, H);
  // chân tường gạch caramel
  g.fillStyle = C.caramel; g.fillRect(3, -20, len - 6, 16);
  g.fillStyle = 'rgba(59,42,32,.35)';
  for (let r = 0; r < 2; r++) for (let u = 3 + (r ? 10 : 0); u < len - 4; u += 20) g.fillRect(u, -20 + r * 8, 1.4, 8);
  g.fillRect(3, -12, len - 6, 1.4);
  // mái hiên sọc caramel - kem, viền hình sò
  const aw = -H + 6;
  g.save(); g.beginPath(); g.moveTo(-6, aw); g.lineTo(len + 6, aw); g.lineTo(len + 10, aw + 16); g.lineTo(-10, aw + 16); g.closePath(); g.clip();
  for (let i = -1; i < len / 14 + 2; i++) { g.fillStyle = i % 2 ? C.cream : C.caramel; g.fillRect(-10 + i * 14, aw, 14, 18); }
  g.restore();
  for (let i = 0, u = -10; u < len + 10; u += 14, i++) disc(g, u + 7, aw + 16, 7, i % 2 ? C.cream : C.caramel, null);
  g.strokeStyle = OUT; g.lineWidth = 1.4; g.beginPath(); for (let u = -10; u < len + 10; u += 14) g.arc(u + 7, aw + 16, 7, 0.05 * Math.PI, 0.95 * Math.PI); g.stroke();
  g.lineWidth = 1.8; g.beginPath(); g.moveTo(-6, aw); g.lineTo(len + 6, aw); g.stroke();
  // cửa kính lớn hai bên cửa (đêm: ánh vàng ấm), trên bệ là các ly cà phê
  const dx = (h.doorX - h.x) * TS;
  for (const [u0, ww] of [[10, dx - 16], [dx + 40, len - dx - 50]]) {
    if (ww < 16) continue;
    const top = aw + 26, hh = -24 - top;
    blob(g, u0, top, ww, hh, 4, night ? '#ffd98a' : '#cfe8f2', C.dark, 2.2);
    g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(u0 + 6, top + hh - 3); g.lineTo(u0 + 15, top + 3); g.lineTo(u0 + 21, top + 3); g.lineTo(u0 + 12, top + hh - 3); g.fill();
    g.fillStyle = C.dark2; g.fillRect(u0 + 2, top + hh - 7, ww - 4, 3);
    for (let i = 0; i < Math.floor(ww / 17); i++) cup(g, u0 + 11 + i * 17, top + hh - 7, 0.8, i % 2 ? C.caramel : C.milk);
  }
  // cửa gỗ có ô kính + biển OPEN
  blob(g, dx + 3, -38, 26, 38, [6, 6, 0, 0], C.dark2, OUT, 1.8);
  blob(g, dx + 8, -33, 16, 15, 3, night ? '#ffd98a' : '#cfe8f2', OUT, 1.1);
  disc(g, dx + 24, -15, 1.8, C.caramel, OUT, 1);
  g.font = `800 6px ${BUBBLE_FONT}`; g.textAlign = 'center'; g.fillStyle = C.milk; g.fillText('OPEN', dx + 16, -6);
  blob(g, dx + 1, -3, 30, 5, 2.5, C.latte, OUT, 1.1); // bậc cửa
  // bảng phấn chữ A ngoài cửa
  const bx = dx + 36;
  g.fillStyle = C.dark2; g.beginPath(); g.moveTo(bx, 0); g.lineTo(bx + 5, -26); g.lineTo(bx + 17, -26); g.lineTo(bx + 22, 0); g.closePath(); g.fill(); g.strokeStyle = OUT; g.lineWidth = 1.2; g.stroke();
  g.fillStyle = C.chalk; g.fillRect(bx + 6, -23, 10, 18);
  g.fillStyle = '#fff'; g.font = `800 4.5px ${BUBBLE_FONT}`; g.fillText('MENU', bx + 11, -17);
  g.fillStyle = C.latte; g.fillRect(bx + 8, -14, 6, 1); g.fillRect(bx + 8, -11, 5, 1); g.fillRect(bx + 8, -8, 6, 1);
}
// Sàn và tường sau của quán không đổi theo thời gian => vẽ sẵn vào bộ đệm hình (2x), mỗi khung chỉ dán lại một lần
const CAFE_SPR = new Map();
function cafeSprite(key, w, h, ox, oy, art) {
  let c = CAFE_SPR.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = Math.ceil(w * 2); c.height = Math.ceil(h * 2);
  const g = c.getContext('2d'); g.scale(2, 2); g.translate(ox, oy); g.lineJoin = 'round'; g.lineCap = 'round'; art(g);
  CAFE_SPR.set(key, c); return c;
}
function cafeFloorArt(g, r) { // toàn bộ sàn + viền tường của phòng, toạ độ cục bộ theo ô
  const C = CAFE_C, S = TS + 0.75;
  for (let ly = 0; ly < r.h; ly++) for (let lx = 0; lx < r.w; lx++) {
    const t = r.grid[ly * r.w + lx], px = lx * TS, py = ly * TS;
    const f1 = r.floor === 1, glassFront = f1 && ly >= r.h - 3 && lx > 0 && lx < r.w - 1;
    if (t === T.WALL && glassFront) { g.fillStyle = 'rgba(160,205,230,.85)'; g.fillRect(px, py, S, S); g.fillStyle = '#3a3a44'; g.fillRect(px, py, S, 3); continue; } // mặt tiền kính xiên
    if (t === T.WALL) { g.fillStyle = ly === 0 ? C.dark : C.dark2; g.fillRect(px, py, S, S); g.fillStyle = C.caramel; g.fillRect(px, py, S, 5); continue; }
    if (!f1 && ly >= r.h - 4) { // ban công tầng 2: gạch đá xám
      g.fillStyle = (lx + ly) % 2 ? '#c9c2b8' : '#bdb5aa'; g.fillRect(px, py, S, S); g.fillStyle = 'rgba(80,70,60,.25)'; g.fillRect(px, py + TS - 1.2, S, 1.2); g.fillRect(px + TS - 1.2, py, 1.2, S);
    } else if (f1 && lx >= 4 && ly >= 5 && ly <= 14) { // khu quầy bar: gạch bông caro kem - mocha
      g.fillStyle = (lx + ly) % 2 ? C.cream : C.latte; g.fillRect(px, py, S, S);
      g.fillStyle = 'rgba(138,115,96,.35)'; g.beginPath(); g.moveTo(px + TS / 2, py + 6); g.lineTo(px + TS - 6, py + TS / 2); g.lineTo(px + TS / 2, py + TS - 6); g.lineTo(px + 6, py + TS / 2); g.closePath(); g.fill();
    } else { // sàn gỗ ván dài màu cà phê sữa
      g.fillStyle = ly % 2 ? '#c9a57f' : '#c19c75'; g.fillRect(px, py, S, S);
      g.fillStyle = 'rgba(78,57,44,0.28)'; g.fillRect(px, py + TS - 1.5, S, 1.5);
      g.fillRect(px + ((lx * 7 + ly * 11) % 4) * 8, py, 1.5, TS);
    }
    if (!f1 && lx >= 5 && lx <= 7 && ly >= 4 && ly <= 11) { // thảm dưới 2 bàn dài tầng 2
      g.fillStyle = 'rgba(200,135,74,0.22)'; g.fillRect(px, py, S, S);
      if (ly === 4 || ly === 11) { g.fillStyle = 'rgba(245,237,227,.6)'; g.fillRect(px, ly === 4 ? py + 4 : py + TS - 6, S, 2); }
    }
    if (t === T.MAT) {
      blob(g, px + 2, py + 6, TS - 4, TS - 10, 6, C.caramel, OUT, 1.2);
      g.font = '800 9px "Nunito", system-ui'; g.textAlign = 'center'; g.fillStyle = C.milk; g.fillText('RA', px + TS / 2, py + 21);
    }
  }
}
function drawCafeTile(x, y, t, lx, ly, r, time) {
  const px = x * TS - cam.x, py = y * TS - cam.y;
  if (lx === 0 && ly === 0) { // ô đầu tiên: dán cả sàn đã vẽ sẵn
    const c = cafeSprite('floor' + r.w + 'x' + r.h + 'f' + r.floor, r.w * TS + 1, r.h * TS + 1, 0, 0, g => cafeFloorArt(g, r));
    ctx.drawImage(c, px, py, r.w * TS + 1, r.h * TS + 1);
  }
  if (t === T.MAT) { ctx.globalAlpha = 0.6 + Math.sin(time * 4) * 0.3; cup(ctx, px + TS / 2, py + 4, 0.7); ctx.globalAlpha = 1; }
}
const CAFE_WALL_H = 96; // cao 3 ô (TS = 32 khai báo trong game.js, nạp sau file này)
function cafeWallArt(g, r, night) { // toạ độ cục bộ: x tính từ mép trái phòng, y = 0 là chân tường
  const C = CAFE_C, x0 = TS, w = (r.w - 2) * TS, base = 0, hgt = CAFE_WALL_H, top = base - hgt, X = tx => tx * TS;
  g.fillStyle = C.cream; g.fillRect(x0, top, w, hgt); // nửa phải vữa kem
  const brickEnd = X(5);
  g.fillStyle = '#b97a45'; g.fillRect(x0, top, brickEnd - x0, hgt); // nửa trái gạch trần caramel
  g.fillStyle = 'rgba(245,237,227,.5)';
  for (let yy = top, row = 0; yy < base; yy += 9, row++) { g.fillRect(x0, yy, brickEnd - x0, 1.2); for (let xx = x0 + (row % 2 ? 9 : 0); xx < brickEnd; xx += 18) g.fillRect(xx, yy, 1.2, 9); }
  g.fillStyle = C.dark2; g.fillRect(x0, base - 22, w, 22); g.fillStyle = C.caramel; g.fillRect(x0, base - 22, w, 3);
  g.fillStyle = C.dark; g.fillRect(x0, top, w, 6);
  for (const sy of [top + 30, top + 52]) { // kệ ly trên tường gạch
    g.fillStyle = C.dark2; g.fillRect(X(1.2), sy, TS * 3.4, 4);
    for (let i = 0; i < 6; i++) cup(g, X(1.45) + i * 17, sy, 0.85, i % 3 === 1 ? C.caramel : C.milk);
  }
  const nx = X(5.4);
  blob(g, nx - 46, top + 9, 92, 22, 6, C.dark, OUT, 1.4); // tấm gỗ của biển neon
  // bảng phấn menu lớn trên tường (nội dung lấy từ bộ slide)
  const my = top + 36, mw = TS * 2.9, mh = 36;
  blob(g, nx - mw / 2 - 4, my - 3, mw + 8, mh + 6, 4, C.dark2, OUT, 1.6);
  g.fillStyle = C.chalk; g.fillRect(nx - mw / 2, my, mw, mh);
  g.font = '800 6.4px "Nunito", system-ui';
  [['Cà phê sữa đá', '29k'], ['Bạc xỉu', '32k'], ['Trà đào cam sả', '42k'], ['448 Coconut Coffee', '49k']].forEach(([n, p], i) => {
    g.fillStyle = i === 3 ? '#ffcf94' : '#f5ede3';
    g.textAlign = 'left'; g.fillText(n, nx - mw / 2 + 5, my + 9 + i * 8.2); g.textAlign = 'right'; g.fillText(p, nx + mw / 2 - 5, my + 9 + i * 8.2);
  });
  for (const wx of [10.5, 12.3]) { // cửa sổ có rèm nâu bên phải
    const cx = X(wx), cy = top + hgt * 0.42;
    blob(g, cx - 17, cy - 18, 34, 32, 4, night ? '#2e2a4f' : '#cfe8f2', C.dark2, 2.2);
    if (night) star(g, cx + 5, cy - 6, 2.5, '#fff6a8'); else oval(g, cx - 3, cy, 8, 3.5, '#fff', null);
    g.strokeStyle = C.dark2; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx, cy - 18); g.lineTo(cx, cy + 14); g.stroke();
    g.fillStyle = C.latte; g.fillRect(cx - 19, cy - 21, 38, 6);
  }
  for (const lx_ of [9.5, 11.5, 3]) { // chụp đèn thả trần (phần không đổi)
    const cx = X(lx_), cy = top + 18 + (lx_ === 3 ? 0 : 4);
    g.strokeStyle = C.dark; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx, top); g.lineTo(cx, cy); g.stroke();
    g.beginPath(); g.moveTo(cx - 8, cy + 6); g.lineTo(cx - 3, cy); g.lineTo(cx + 3, cy); g.lineTo(cx + 8, cy + 6); g.closePath(); g.fillStyle = C.caramel; g.fill(); g.strokeStyle = OUT; g.lineWidth = 1; g.stroke();
    disc(g, cx, cy + 7, 2.6, '#fff3c4', null);
  }
}
function drawCafeWall(r, time, night) {
  const n = night > 0.5 ? 1 : 0, lx0 = r.x0 * TS - cam.x, base = (r.y0 + 1) * TS - cam.y, top = base - CAFE_WALL_H, wpx = r.w * TS;
  const c = cafeSprite('wall' + r.w + n, wpx, CAFE_WALL_H + 2, 0, CAFE_WALL_H, g => cafeWallArt(g, r, n));
  ctx.drawImage(c, lx0, top, wpx, CAFE_WALL_H + 2);
  const X = tx => (r.x0 + tx) * TS - cam.x;
  // phần động: chữ neon nhấp nháy + quầng sáng đèn thả trần
  const nx = X(5.4), glow = 0.65 + Math.sin(time * 2) * 0.08 + night * 0.25;
  ctx.save(); ctx.shadowColor = '#ffb36b'; ctx.shadowBlur = 12 * glow;
  ctx.font = '800 15px "Baloo 2", "Nunito", system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffcf94'; ctx.fillText('Cafe 448', nx, top + 26);
  ctx.restore();
  for (const lx_ of [9.5, 11.5, 3]) {
    const cx = X(lx_), cy = top + 18 + (lx_ === 3 ? 0 : 4) + 6;
    ctx.globalAlpha = 0.3 + night * 0.35 + Math.sin(time * 2.4 + lx_) * 0.04;
    const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, 30); gr.addColorStop(0, '#ffe3a8'); gr.addColorStop(1, 'rgba(255,227,168,0)');
    ctx.fillStyle = gr; ctx.fillRect(cx - 30, cy - 30, 60, 60);
  }
  ctx.globalAlpha = 1;
}
function drawCafeFurn(kind, px, py, w, h, time, seg) {
  const C = CAFE_C, b = py + h, { i: si, n: sn, opt } = seg, cx = px + w / 2;
  const stool2 = (x, y) => { ctx.fillStyle = '#2d2d33'; ctx.fillRect(x - 1.2, y, 2.4, 14); ctx.fillRect(x - 5, y + 9, 10, 1.6); oval(ctx, x, y + 14, 5, 1.8, '#2d2d33'); oval(ctx, x, y, 7, 3, '#3a2d26', OUT, 1); };
  switch (kind) {
    // ---- Cafe 448 theo bản vẽ (1 ô = 0,5 m) ----
    case 'bench': // ghế tựa dọc tường trái, đệm da nâu
      blob(ctx, px + 1, b - 30, 9, 28, [4, 2, 2, 4], '#7a4f33', OUT, 1);
      blob(ctx, px + 7, b - 15, w - 9, 13, 3, '#9a6643', OUT, 1); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(px + 9, b - 14, w - 14, 2);
      return true;
    case 'banq': // sofa nệm tầng 2, vải xám xanh, tay vịn ở đầu mỗi đoạn
      blob(ctx, px + 1, b - 32, 10, 30, [5, 2, 2, 5], '#6f8a7c', OUT, 1);
      blob(ctx, px + 8, b - 15, w - 9, 13, 3, '#9fb8aa', OUT, 1);
      if (si === sn - 1) blob(ctx, px + 7, b - 19, w - 8, 6, 3, '#5f7a6c', OUT, 1);
      if (si === 1) { blob(ctx, px + 9, b - 24, 11, 9, 4, '#f3e4c8', OUT, 1); }
      return true;
    case 'rtable': // bàn tròn nhỏ + lọ hoa
      ctx.fillStyle = C.dark; ctx.fillRect(cx - 1.5, b - 18, 3, 16); oval(ctx, cx, b - 2, 6, 2, C.dark);
      oval(ctx, cx, b - 19, 11, 4.5, '#e9d4b6', OUT, 1.2);
      blob(ctx, cx + 1, b - 27, 4, 8, 2, '#fff', OUT, 0.8); disc(ctx, cx + 3, b - 29, 2.4, '#ff8fb1', null); cup(ctx, cx - 4, b - 19, 0.6);
      return true;
    case 'stable': // bàn vuông nhỏ cạnh sofa
      ctx.fillStyle = C.dark2; ctx.fillRect(cx - 1.5, b - 18, 3, 16);
      blob(ctx, px + 4, b - 22, w - 8, 6, 2, '#d9a066', OUT, 1.1);
      if (si === 0) cup(ctx, cx, b - 22, 0.6);
      return true;
    case 'chair': // ghế tròn nệm chấm bi
      for (const dx of [-7, 7]) { ctx.fillStyle = C.dark2; ctx.fillRect(cx + dx - 1, b - 12, 2, 10); }
      oval(ctx, cx, b - 13, 10, 5, '#e9d4b6', OUT, 1.1);
      ctx.fillStyle = C.caramel; for (const [a, c] of [[-4, -1], [2, -2], [-1, 1], [5, 1]]) { ctx.beginPath(); ctx.arc(cx + a, b - 13 + c, 1.1, 0, 7); ctx.fill(); }
      return true;
    case 'ltable': { // bàn dài 4 ghế
      for (const dx of [10, w - 12]) { ctx.fillStyle = C.dark2; ctx.fillRect(px + dx, b - 22, 3, 20); }
      blob(ctx, px + 4, b - 28, w - 8, 10, 3, '#d9a066', OUT, 1.3); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(px + 8, b - 26, w - 16, 2);
      cup(ctx, cx - 14, b - 28, 0.65); cup(ctx, cx + 14, b - 28, 0.65); steam(ctx, cx - 14, b - 35, time + px * 0.01, 1);
      return true;
    }
    case 'fridge': // tủ mát inox cửa kính
      blob(ctx, px + 2, b - 60, w - 4, 58, 3, '#d9dde3', OUT, 1.2);
      blob(ctx, px + 5, b - 55, w - 10, 44, 2, 'rgba(190,230,255,.6)', '#9aa1ad', 1);
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) blob(ctx, px + 7 + k * 6, b - 52 + r * 14, 4, 10, 1.5, ['#fffaf3', '#ffd56b', '#9fe0c0', '#ff8fb1'][(k + r + si) % 4], null);
      return true;
    case 'backbar': { // quầy sau: máy espresso, máy xay, ly
      blob(ctx, px + 1, b - 30, w - 2, 28, 3, C.dark2, OUT, 1); blob(ctx, px - 1, b - 34, w + 2, 6, 3, '#e9d4b6', OUT, 1);
      if (si === 1) { blob(ctx, px + 4, b - 56, w - 8, 22, 4, '#c9ced6', OUT, 1.3); disc(ctx, cx - 5, b - 48, 2.6, C.dark, '#fff', 1); disc(ctx, cx + 5, b - 48, 2.6, C.dark, '#fff', 1); cup(ctx, cx, b - 34, 0.7); steam(ctx, cx, b - 42, time, 1); }
      else if (si === 3) { blob(ctx, cx - 6, b - 50, 12, 16, 3, C.dark, OUT, 1.1); ctx.fillStyle = C.caramel; ctx.beginPath(); ctx.moveTo(cx - 8, b - 50); ctx.lineTo(cx + 8, b - 50); ctx.lineTo(cx + 4, b - 60); ctx.lineTo(cx - 4, b - 60); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      else if (si >= 4) for (let k = 0; k < 3; k++) cup(ctx, px + 7 + k * 9, b - 34, 0.6, k === 1 ? C.caramel : C.milk);
      else blob(ctx, px + 8, b - 46, 7, 12, 2, '#8a5e3d', OUT, 1);
      return true;
    }
    case 'altar': // bàn thờ Thần Tài: tủ đỏ viền vàng, tượng, đĩa quả, nhang
      blob(ctx, px + 2, b - 30, w - 4, 28, 3, '#b0302a', OUT, 1.2); ctx.fillStyle = '#e0b040'; ctx.fillRect(px + 2, b - 30, w - 4, 3); ctx.fillRect(px + 5, b - 16, w - 10, 2);
      disc(ctx, cx - 7, b - 35, 4, '#e0b040', OUT, 1); disc(ctx, cx + 7, b - 35, 4, '#e0b040', OUT, 1);
      oval(ctx, cx, b - 32, 5, 2, '#fffaf3', OUT, 0.8); disc(ctx, cx - 2, b - 34, 2, '#ff7a2a', null); disc(ctx, cx + 2, b - 34, 2, '#7fd18b', null);
      ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, b - 32); ctx.lineTo(cx, b - 44); ctx.stroke();
      ctx.globalAlpha = 0.5; steam(ctx, cx, b - 46, time, 1); ctx.globalAlpha = 1;
      return true;
    case 'vach': // vách ngăn gỗ nan
      blob(ctx, px, b - 62, w, 60, 2, C.dark2, OUT, 1.2);
      ctx.fillStyle = '#c59360'; for (let x = px + 3; x < px + w - 2; x += 6) ctx.fillRect(x, b - 59, 3, 54);
      return true;
    case 'glass': // cửa kính lùa
      blob(ctx, px, b - 70, w, 68, 2, 'rgba(190,230,255,.35)', '#3a3a44', 2);
      ctx.fillStyle = '#3a3a44'; for (let x = px + TS; x < px + w - 2; x += TS) ctx.fillRect(x - 1, b - 70, 2, 68);
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(px + 6, b - 64, 3, 40);
      return true;
    case 'ledge': { // ban công: ghế cao + quầy tựa + lan can kính
      for (let k = 0; k < 5; k++) stool2(px + TS * 0.75 + k * (w - TS * 1.5) / 4, b - 40);
      blob(ctx, px, b - 30, w, 6, 2, '#7a5a46', OUT, 1.1);
      blob(ctx, px, b - 24, w, 22, 2, 'rgba(190,230,255,.45)', '#3a3a44', 1.4);
      ctx.fillStyle = '#3a3a44'; for (let x = px + TS; x < px + w; x += TS) ctx.fillRect(x - 1, b - 24, 2, 22);
      for (const x of [px + 6, px + w - 6]) { blob(ctx, x - 6, b - 14, 12, 10, 3, '#c97a52', OUT, 1); disc(ctx, x, b - 18, 7, '#4aa844', OUT, 1); }
      return true;
    }
    case 'stairs': { // cầu thang gỗ (chữ L ở tầng 1, lỗ cầu thang ở tầng 2)
      if (opt === 'down') { blob(ctx, px + 2, b - 6, w - 4, 4, 1, '#2a2420', null); ctx.fillStyle = '#3a3a44'; ctx.fillRect(px, b - 22, w, 2.5); for (let x = px + 2; x < px + w; x += 8) ctx.fillRect(x, b - 22, 1.5, 20); ctx.fillRect(px + w - 3, b - 22 - h + TS, 2.5, h - TS + 20); return true; }
      if (opt === 's1') { for (let k = 0; k < 5; k++) blob(ctx, px + 2, b - 8 - k * 9, w - 4, 9 + k * 0, 1.5, k % 2 ? '#c79a62' : '#d6a96f', OUT, 0.9); ctx.fillStyle = '#3a3a44'; ctx.fillRect(px + w - 3, b - 54, 2.5, 52); return true; }
      if (opt === 's2') { const n = 8, sw = (w - 2 * TS) / n; blob(ctx, px, b - 30, 2 * TS, 28, 2, '#c79a62', OUT, 1); for (let k = 0; k < n; k++) { const hh = 30 + (k + 1) * 4; blob(ctx, px + 2 * TS + k * sw, b - hh, sw + 0.5, hh - 2, 1, k % 2 ? '#c79a62' : '#d6a96f', OUT, 0.8); } ctx.strokeStyle = '#3a3a44'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px + 2 * TS, b - 52); ctx.lineTo(px + w, b - 82); ctx.stroke(); return true; }
      return false;
    }
    case 'bar': if (sn > 1) { // quầy bar dọc (từng ô): mặt nan trắng, mặt gỗ, ghế quầy phía lối đi (6 ghế như bản vẽ)
      if (si >= 1 && si <= 6) stool2(px - 4, b - 22);
      blob(ctx, px + 2, b - 30, w - 4, 28, 3, '#f6f3ee', OUT, 1); ctx.fillStyle = '#d9d3c8'; for (let x = px + 5; x < px + w - 3; x += 4) ctx.fillRect(x, b - 27, 1.2, 23);
      blob(ctx, px - 1, b - 34, w + 2, 6, 3, '#4a3326', OUT, 1);
      return true;
    } else if (w <= 3 * TS) { // nhánh ngang khép chữ U: máy tính tiền
      blob(ctx, px + 1, b - 30, w - 2, 28, 3, '#f6f3ee', OUT, 1); ctx.fillStyle = '#d9d3c8'; for (let x = px + 5; x < px + w - 3; x += 4) ctx.fillRect(x, b - 27, 1.2, 23);
      blob(ctx, px - 1, b - 34, w + 2, 6, 3, '#4a3326', OUT, 1);
      blob(ctx, px + w - 26, b - 46, 20, 12, 3, C.dark, OUT, 1.1); blob(ctx, px + w - 24, b - 44, 11, 5, 1, '#9fe0c0', null);
      return true;
    } else { // quầy bar: mặt gỗ caramel, máy espresso, máy xay, ly, máy tính tiền
      blob(ctx, px + 1, b - 30, w - 2, 28, 5, C.dark2); blob(ctx, px - 3, b - 35, w + 6, 8, 4, C.caramel);
      ctx.fillStyle = 'rgba(245,237,227,.25)'; for (let i = 1; i < 4; i++) ctx.fillRect(px + i * w / 4, b - 26, 1.5, 22);
      ctx.fillStyle = C.latte; ctx.fillRect(px + 6, b - 14, w - 12, 2);
      // máy espresso
      const ex = px + 10;
      blob(ctx, ex, b - 58, 34, 24, 4, '#c9ced6', OUT, 1.4); blob(ctx, ex + 2, b - 62, 30, 6, 2, '#9aa1ad', OUT, 1);
      disc(ctx, ex + 10, b - 50, 3.2, C.dark, '#fff', 1); disc(ctx, ex + 24, b - 50, 3.2, C.dark, '#fff', 1);
      ctx.fillStyle = OUT; ctx.fillRect(ex + 8, b - 39, 4, 4); ctx.fillRect(ex + 22, b - 39, 4, 4);
      cup(ctx, ex + 10, b - 35, 0.8); steam(ctx, ex + 10, b - 44, time); steam(ctx, ex + 3, b - 62, time + 0.5, 1);
      // máy xay hạt
      blob(ctx, px + 52, b - 52, 14, 17, 3, C.dark, OUT, 1.2); ctx.fillStyle = C.caramel; ctx.beginPath(); ctx.moveTo(px + 50, b - 52); ctx.lineTo(px + 68, b - 52); ctx.lineTo(px + 63, b - 64); ctx.lineTo(px + 55, b - 64); ctx.closePath(); ctx.fill(); ctx.stroke();
      // ly take-away và máy tính tiền
      for (let i = 0; i < 3; i++) { blob(ctx, px + 76 + i * 9, b - 46, 7, 11, [1, 1, 2, 2], C.milk, OUT, 1); ctx.fillStyle = C.caramel; ctx.fillRect(px + 76 + i * 9, b - 42, 7, 3); }
      blob(ctx, px + w - 28, b - 48, 22, 13, 3, C.dark, OUT, 1.2); blob(ctx, px + w - 26, b - 46, 12, 5, 1, '#9fe0c0', null);
      return true;
    }
    case 'beans': // kệ hạt cà phê: bao tải + hũ thuỷ tinh
      blob(ctx, px + 1, b - 46, w - 2, 44, 4, C.dark2);
      for (let r = 0; r < 2; r++) {
        const ry = b - 42 + r * 20; ctx.fillStyle = C.dark; ctx.fillRect(px + 3, ry + 16, w - 6, 2.5);
        for (let i = 0; i < 4; i++) {
          const jx = px + 6 + i * 14;
          if (r === 0) { blob(ctx, jx, ry + 3, 10, 13, 3, 'rgba(230,240,245,.85)', OUT, 1); ctx.fillStyle = '#5a3a26'; ctx.fillRect(jx + 1.5, ry + 8, 7, 7); disc(ctx, jx + 5, ry + 3, 2, C.caramel, null); }
          else { blob(ctx, jx, ry + 2, 11, 14, [5, 5, 2, 2], '#d8b98a', OUT, 1); ctx.fillStyle = C.dark2; ctx.fillRect(jx + 3, ry + 8, 5, 1.5); }
        }
      }
      return true;
    case 'menuboard': { // bảng phấn đứng: tên quán + món nổi bật
      ctx.strokeStyle = C.dark2; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px + 4, b - 2); ctx.lineTo(px + 8, b - 60); ctx.moveTo(px + w - 4, b - 2); ctx.lineTo(px + w - 8, b - 60); ctx.stroke();
      blob(ctx, px + 1, b - 62, w - 2, 46, 4, C.dark2, OUT, 1.6); ctx.fillStyle = C.chalk; ctx.fillRect(px + 4, b - 58, w - 8, 38);
      ctx.textAlign = 'center'; ctx.font = '800 6.5px "Baloo 2", "Nunito", system-ui'; ctx.fillStyle = '#ffcf94'; ctx.fillText('MENU', px + w / 2, b - 49);
      ctx.font = '700 9px "Nunito", system-ui';
      ['☕', '🧋', '🥤'].forEach((t, i) => ctx.fillText(t, px + w / 2, b - 38 + i * 8));
      ctx.globalAlpha = 0.6 + Math.sin(time * 3) * 0.3; star(ctx, px + w - 6, b - 56, 2.4, '#fff6a8'); ctx.globalAlpha = 1;
      return true;
    }
    case 'pastry': // tủ bánh kính
      blob(ctx, px + 1, b - 24, w - 2, 22, 4, C.dark2);
      blob(ctx, px + 1, b - 44, w - 2, 22, [8, 8, 2, 2], 'rgba(220,240,250,.55)', OUT, 1.4);
      ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(px + 6, b - 41, 3, 15);
      blob(ctx, px + 10, b - 33, 12, 8, [4, 4, 1, 1], '#f3c07a', OUT, 1); // croissant
      blob(ctx, px + 27, b - 34, 10, 9, 2, '#fff3d6', OUT, 1); ctx.fillStyle = '#7a4a2a'; ctx.fillRect(px + 27, b - 34, 10, 3); // flan
      blob(ctx, px + 43, b - 34, 12, 9, 1, '#e7cfa9', OUT, 1); ctx.fillStyle = '#5a3a26'; ctx.fillRect(px + 43, b - 31, 12, 2); // tiramisu
      return true;
    case 'ctable': { // bàn tròn + 2 ghế gỗ, ly cà phê bốc khói
      for (const sx of [-15, 15]) { // ghế
        const cx = px + w / 2 + sx;
        blob(ctx, cx - 6, b - 26, 12, 14, 4, C.dark2, OUT, 1.2); blob(ctx, cx - 7, b - 14, 14, 5, 2, C.caramel, OUT, 1);
        ctx.fillStyle = C.dark2; ctx.fillRect(cx - 5, b - 9, 2, 8); ctx.fillRect(cx + 3, b - 9, 2, 8);
      }
      ctx.fillStyle = C.dark; ctx.fillRect(px + w / 2 - 2, b - 18, 4, 16); oval(ctx, px + w / 2, b - 2, 7, 2.2, C.dark);
      oval(ctx, px + w / 2, b - 19, 14, 6, C.caramel, OUT, 1.3); oval(ctx, px + w / 2, b - 20, 11, 4, '#d9a066', null);
      cup(ctx, px + w / 2 - 4, b - 18, 0.75); steam(ctx, px + w / 2 - 4, b - 26, time + px * 0.01, 1);
      disc(ctx, px + w / 2 + 6, b - 22, 2.2, '#ff8fb1', null);
      return true;
    }
    case 'csofa':
      blob(ctx, px + 2, b - 36, w - 4, 20, 9, '#7a4f33'); blob(ctx, px + 4, b - 22, w - 8, 16, 6, '#9a6643');
      blob(ctx, px, b - 28, 10, 24, 5, '#7a4f33'); blob(ctx, px + w - 10, b - 28, 10, 24, 5, '#7a4f33');
      ctx.strokeStyle = 'rgba(59,42,32,.45)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px + w / 3, b - 21); ctx.lineTo(px + w / 3, b - 8); ctx.moveTo(px + 2 * w / 3, b - 21); ctx.lineTo(px + 2 * w / 3, b - 8); ctx.stroke();
      blob(ctx, px + 14, b - 32, 14, 11, 5, C.cream); blob(ctx, px + w - 28, b - 32, 14, 11, 5, C.caramel);
      return true;
  }
  return false;
}
