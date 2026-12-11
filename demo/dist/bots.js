// Người chơi bot cho bản chơi thử
(function () {
  const SOLID = new Set([0, 3, 5, 8, 9]);
  const BOTS = [
    { name: 'Tiểu Vy', bio: 'Cô thợ may trẻ, mơ được may áo cho cả đảo.', look: { skin: '#f3cfae', hair: '#6b3b1f', shirt: '#e07a9a', pants: '#4a3a5a' },
      lines: ['Hôm nay trời đẹp ghê!', 'Ai cần may áo thì ghé tiệm Chỉ Hồng nha~', 'Mình vừa hái được bó hoa siêu xinh.', 'Có ai thấy cuộn chỉ đỏ của mình không?'],
      acts: ['ngồi xuống vuốt lại vạt áo', 'ngắm nghía bó hoa trên tay', 'khẽ ngân nga một điệu hát'] },
    { name: 'Hắc Phong', bio: 'Kiếm khách lang bạt, ít nói, mang vết sẹo dài trên má.', look: { skin: '#c99068', hair: '#111111', shirt: '#2c2c3a', pants: '#1a1a22' },
      lines: ['...', 'Đảo này yên bình quá. Ta không quen.', 'Ai biết đường lên núi đá phía tây không?', 'Đừng hỏi về vết sẹo.'],
      acts: ['tựa lưng vào cột đèn, khoanh tay', 'lau thanh kiếm cũ', 'liếc nhìn về phía rừng'] },
    { name: 'Mai Anh', bio: 'Ngư dân con, câu cá giỏi nhất làng (tự nhận).', look: { skin: '#d9a273', hair: '#3a2a1a', shirt: '#3aa0a0', pants: '#2c3e50', },
      lines: ['Cá ở hồ phía nam to lắm nha!', 'Ai đi câu cá với mình không?', 'Bà Tư trả 5 vàng một con cá đó.', 'Hôm qua suýt câu được cá vàng!'],
      acts: ['vung tay như đang quăng cần câu', 'đếm mấy đồng vàng trong túi', 'cười toe toét'] },
  ];
  let tokens = {};
  try { tokens = JSON.parse(window.__ls.getItem('rpg_bot_tokens') || '{}'); } catch (e) {}

  function startBot(b, i) {
    const ws = new WebSocket('');
    const s = { x: 0, y: 0, map: null, W: 0, target: null, wait: 0, dir: 'down', nextTalk: Date.now() + 6000 + i * 7000 };
    const send = m => ws.send(JSON.stringify(m));
    const tile = (x, y) => (x < 0 || y < 0 || x >= s.W || y >= s.W) ? 0 : s.map.charCodeAt(y * s.W + x) - 65;
    const ok = (x, y) => [[x - 0.3, y - 0.3], [x + 0.3, y - 0.3], [x - 0.3, y - 0.02], [x + 0.3, y - 0.02]].every(([a, c]) => !SOLID.has(tile(Math.floor(a), Math.floor(c))));
    ws.onopen = () => send({ t: 'join', token: tokens[b.name], name: b.name, bio: b.bio, look: b.look });
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'welcome') {
        s.map = m.map; s.W = m.w; s.x = m.me.x + (i - 1) * 2; s.y = m.me.y + 1;
        if (!ok(s.x, s.y)) { s.x = m.me.x; s.y = m.me.y; }
        tokens[b.name] = m.token;
        try { window.__ls.setItem('rpg_bot_tokens', JSON.stringify(tokens)); } catch (e) {}
      } else if (m.t === 'correct') { s.x = m.x; s.y = m.y; s.target = null; }
      else if (m.t === 'chat' && (m.k === 'say' || m.k === 'shout') && !BOTS.some(o => o.name === m.name)) {
        const t = m.text.toLowerCase();
        if (t.includes(b.name.toLowerCase()) || ((t.includes('chào') || t.includes('hello') || t.includes('hi')) && Math.random() < 0.6)) {
          setTimeout(() => send({ t: 'chat', text: [`Chào ${m.name}! Bạn mới đến đảo hả?`, `Ồ, ${m.name}! Rất vui được gặp.`, `Xin chào ${m.name} ~`][Math.floor(Math.random() * 3)] }), 1200 + i * 900);
        }
      }
    };
    setInterval(() => {
      if (!s.map) return;
      const now = Date.now();
      if (now > s.nextTalk) {
        s.nextTalk = now + 15000 + Math.random() * 25000;
        send({ t: 'chat', text: Math.random() < 0.35 ? '/me ' + b.acts[Math.floor(Math.random() * b.acts.length)] : b.lines[Math.floor(Math.random() * b.lines.length)] });
      }
      if (s.wait > 0) { s.wait -= 0.1; send({ t: 'move', x: s.x, y: s.y, dir: s.dir, moving: false }); return; }
      if (!s.target) {
        const tx = 80.5 + (Math.random() * 2 - 1) * 15, ty = 80.5 + (Math.random() * 2 - 1) * 15;
        if (ok(tx, ty)) s.target = [tx, ty];
        return;
      }
      const dx = s.target[0] - s.x, dy = s.target[1] - s.y, d = Math.hypot(dx, dy);
      if (d < 0.15) { s.target = null; s.wait = 2 + Math.random() * 6; return; }
      const st = Math.min(d, 0.3), nx = s.x + dx / d * st, ny = s.y + dy / d * st;
      if (ok(nx, s.y)) s.x = nx; if (ok(s.x, ny)) s.y = ny;
      if (!ok(nx, s.y) && !ok(s.x, ny)) { s.target = null; s.wait = 1; }
      s.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      send({ t: 'move', x: s.x, y: s.y, dir: s.dir, moving: true });
    }, 100);
  }
  BOTS.forEach(startBot);
})();
