// =============================================================
//  Phòng chung cho bản chơi thử trên Claude (tính năng "room")
//  Mỗi trình duyệt chạy thế giới riêng; file này chia sẻ vị trí, ngoại hình, hồ sơ và lời chat
//  của người chơi thật với những người đang mở cùng trang, để mọi người nhìn thấy nhau.
//  Dữ liệu nhận về từ người khác KHÔNG đáng tin: luôn kiểm tra kiểu, độ dài, và chỉ hiển thị dạng chữ.
// =============================================================
(function () {
  'use strict';
  const UNSAFE = /[\p{Cc}­͏؜ᅟᅠ឴឵᠎​‌‎‏‪-‮⁠-⁤⁦-⁯ㅤ﻿ﾠ￹-￻]/gu;
  const COLOR = /^#[0-9a-fA-F]{6}$/;
  const DIRS = new Set(['up', 'down', 'left', 'right']);
  const KINDS = { say: 14, me: 14, roll: 14, shout: 45, whisper: 3, ooc: Infinity };
  const clip = (v, n) => typeof v === 'string' ? Array.from(v.normalize('NFC').replace(UNSAFE, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim()).slice(0, n).join('') : '';
  const bytes = s => new TextEncoder().encode(s).length;
  const loose = n => n.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');

  let room = null, seq = 0, lastSent = '', ticker = 0;
  const seenChat = {}, known = new Set();

  // Đọc dữ liệu người chơi khác gửi, bỏ mọi thứ sai kiểu hay quá cỡ
  function readPeer(p) {
    const g = p.presence && p.presence.g;
    if (!g || typeof g !== 'object' || g.v !== 1) return null;
    let name = clip(g.n, 16);
    if (Array.from(name).length < 2) return null;
    for (const id in info) if (info[id].npc && loose(info[id].name) === loose(name)) name += '*'; // không cho giả tên NPC
    const l = g.l && typeof g.l === 'object' ? g.l : {};
    const hat = typeof l.hat === 'string' && Object.prototype.hasOwnProperty.call(HATS, l.hat) ? l.hat : 'none';
    const look = { skin: COLOR.test(l.skin) ? l.skin : '#f6cfae', hair: COLOR.test(l.hair) ? l.hair : '#7a4a3a',
      shirt: COLOR.test(l.shirt) ? l.shirt : '#ff8fb1', pants: COLOR.test(l.pants) ? l.pants : '#6f7bd6', hat };
    const num = v => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(W || 160, v)) : null;
    const x = num(g.x), y = num(g.y);
    if (x === null || y === null) return null;
    return { name, look, x, y, dir: DIRS.has(g.d) ? g.d : 'down', moving: g.m === 1, fly: g.f === 1,
      status: clip(g.st, 60), bio: typeof g.b === 'string' ? g.b.slice(0, 3000) : '' };
  }

  function sync(peers) {
    if (!myId) return;
    const present = new Set();
    for (const p of peers) {
      if (p.sameTab || p.kind !== 'viewer') continue;
      const d = readPeer(p);
      const id = 'r_' + String(p.peer).replace(/[^a-z0-9]/gi, '').slice(0, 24);
      if (!d) continue;
      present.add(id);
      info[id] = { id, name: d.name, look: d.look, bio: d.bio, status: d.status, remote: true };
      const e = ents[id] || (ents[id] = { x: d.x, y: d.y, anim: 0, npc: false });
      e.tx = d.x; e.ty = d.y; e.dir = d.dir; e.moving = d.moving; e.fly = d.fly; if (!d.fly) e.flyAlt = 0;
      const c = p.presence.c;
      if (!known.has(id)) {
        known.add(id);
        seenChat[id] = Array.isArray(c) ? c.reduce((x, e) => Math.max(x, e && Number.isInteger(e.i) ? e.i : 0), 0) : 0; // không phát lại lời cũ
        addChat({ k: 'sys', text: `🌐 ${d.name} (người chơi khác) đã vào đảo.` });
      }
      // Lời chat mới nhất của người đó (chỉ hiện nếu mình đứng đủ gần để nghe)
      if (Array.isArray(c)) {
        for (const e of c.slice(-5)) {
          if (!e || typeof e !== 'object' || !Number.isInteger(e.i) || e.i <= seenChat[id]) continue;
          if (!Object.prototype.hasOwnProperty.call(KINDS, e.k)) continue;
          seenChat[id] = e.i;
          const text = clip(e.t, 220);
          const near = Math.hypot(d.x - me.x, d.y - me.y) <= KINDS[e.k];
          if (text && near) addChat({ k: e.k, from: id, name: d.name, text });
        }
      }
    }
    for (const id of [...known]) if (!present.has(id)) {
      known.delete(id);
      if (info[id]) addChat({ k: 'sys', text: `🌐 ${info[id].name} đã rời đảo.` });
      delete ents[id]; delete info[id]; delete bubbles[id]; delete seenChat[id];
    }
    const badge = document.getElementById('netBadge');
    if (badge) badge.textContent = `🌐 ${present.size + 1} người`;
  }

  // Gửi trạng thái của mình (vị trí, ngoại hình, hồ sơ) khi có thay đổi
  function publish() {
    if (!room || !myId || !info[myId]) return;
    const p = info[myId];
    let bio = typeof p.bio === 'string' ? p.bio.replace(UNSAFE, '') : '';
    if (bytes(bio) > 1500) bio = '<p>' + esc(Array.from(new DOMParser().parseFromString(bio, 'text/html').body.textContent || '').slice(0, 400).join('')) + '</p>';
    const g = { v: 1, n: clip(p.name, 16), l: p.look, x: Math.round(me.x * 100) / 100, y: Math.round(me.y * 100) / 100,
      d: me.dir, m: me.moving ? 1 : 0, f: me.fly ? 1 : 0, st: clip(p.status || '', 60), b: bio };
    const json = JSON.stringify(g);
    if (json === lastSent) return;
    lastSent = json;
    room.presence({ g }).catch(() => {});
  }

  document.addEventListener('game:ready', () => {
    const top = document.getElementById('hudTop');
    if (room && top && !document.getElementById('netBadge')) {
      const b = document.createElement('span');
      b.id = 'netBadge'; b.className = 'badge rounded-pill clock-badge'; b.title = 'Số người thật đang ở trên đảo cùng bạn';
      top.appendChild(b);
    }
    if (room) { sync(room.peers()); ticker = setInterval(publish, 100); }
  });
  const outbox = []; // 5 tin gần nhất: tin gửi liền nhau không bị đè mất
  document.addEventListener('game:chat', e => {
    const m = e.detail;
    if (!room || !m || m.from !== myId || !Object.prototype.hasOwnProperty.call(KINDS, m.k)) return;
    outbox.push({ i: ++seq, k: m.k, t: clip(m.text, 220) });
    while (outbox.length > 5) outbox.shift();
    room.presence({ c: outbox.slice() }).catch(() => {});
  });
  document.addEventListener('game:logout', () => { clearInterval(ticker); if (room) room.presence({ g: null, c: null }).catch(() => {}); });

  // Kết nối phòng; nếu trang không chạy trên Claude hoặc không vào được phòng, game vẫn chơi một mình bình thường
  if (!window.claude || typeof window.claude.use !== 'function') return;
  window.claude.use('room').then(r => {
    if (!r) return;
    room = r;
    room.onPeers(ch => sync(ch.peers), () => { room = null; });
    if (myId) document.dispatchEvent(new CustomEvent('game:ready', { detail: { id: myId } }));
  }).catch(() => {});
})();
