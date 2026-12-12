// Kiểm thử bảo mật: khởi động server trên cổng riêng rồi thử các kiểu tấn công.
// Chạy: npm run test:security
'use strict';
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');
const WebSocket = require('ws');

const PORT = 3900 + Math.floor(Math.random() * 90);
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'dgl-sec-'));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${name}${detail ? ' — ' + detail : ''}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function client(origin) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}`, origin ? { origin } : {});
    const inbox = [];
    ws.on('message', d => inbox.push(JSON.parse(d)));
    ws.on('open', () => res({ ws, inbox, send: m => ws.send(typeof m === 'string' ? m : JSON.stringify(m)),
      wait: async (t, ms = 1500) => { const end = Date.now() + ms; while (Date.now() < end) { const i = inbox.findIndex(m => m.t === t); if (i >= 0) return inbox.splice(i, 1)[0]; await sleep(20); } return null; } }));
    ws.on('error', rej);
    ws.on('unexpected-response', () => rej(new Error('rejected')));
  });
}
const join = async (extra = {}) => { const c = await client(); c.send({ t: 'join', name: 'P' + Math.random().toString(36).slice(2, 8), ...extra }); c.welcome = await c.wait('welcome'); c.inv = await c.wait('inv'); return c; };
function get(p) {
  return new Promise(res => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path: p, method: 'GET' }, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: b })); });
    req.on('error', e => res({ status: 0, error: e.message })); req.end();
  });
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR: DATA, NEW_CHARS_PER_IP_HOUR: '30' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let crashed = false; srv.on('exit', () => { crashed = true; });
  srv.stderr.on('data', d => process.env.VERBOSE && process.stderr.write(d));
  await sleep(700);
  try {
    // 1. Ô nhiễm prototype qua token "__proto__"
    const a = await client();
    a.send({ t: 'join', name: 'Hacker', token: '__proto__' });
    const aw = await a.wait('welcome'); await sleep(200);
    const b = await join();
    check('Token "__proto__" không được chấp nhận (chống ô nhiễm prototype)', aw && /^[0-9a-f]{32}$/.test(aw.token) && b.inv && b.inv.gold === 10, `token nhận về: ${aw && aw.token}`);
    a.ws.close(); b.ws.close();

    // 2. Bán/mua bằng khóa đặc biệt của Object
    const c = await join();
    for (const item of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) c.send({ t: 'sell', item, qty: 1 });
    for (const hat of ['constructor', 'toString', '__proto__']) c.send({ t: 'buyhat', hat });
    await sleep(400);
    const invs = c.inbox.filter(m => m.t === 'inv');
    const lastInv = invs.length ? invs[invs.length - 1] : c.inv;
    check('Bán/mua với tên vật phẩm lạ không làm vàng thành NaN', Number.isFinite(lastInv.gold) && !lastInv.hats.some(h => ['constructor', 'toString', '__proto__'].includes(h)), `vàng: ${lastInv.gold}, mũ: ${lastInv.hats}`);
    c.ws.close();

    // 3. Hack tốc độ: gửi dồn dập nhiều bước nhỏ
    const d = await join();
    let { x, y } = d.welcome.me; const x0 = x, t0 = Date.now();
    for (let i = 0; i < 60; i++) { x += 0.34; d.send({ t: 'move', x, y, dir: 'right', moving: true }); await sleep(5); }
    const allowed = 2.5 + 5 * 1.2 * (Date.now() - t0) / 1000 + 0.3; // dồn tối đa + tốc độ thật có dung sai
    await sleep(300);
    const e = await join();
    await e.wait('s'); const st = await e.wait('s');
    const row = st && st.p.find(r => r[0] === d.welcome.id);
    const moved = row ? row[1] - x0 : 0;
    check('Không đi nhanh hơn tốc độ cho phép (chống speed hack)', moved <= allowed, `cố đi 20,4 ô, server cho ${moved.toFixed(2)} ô (giới hạn ${allowed.toFixed(2)})`);
    d.ws.close(); e.ws.close();

    // 4. Gói tin quá lớn
    const f = await join();
    const closed = new Promise(r => f.ws.on('close', () => r(true)));
    try { f.send('{"t":"chat","text":"' + 'A'.repeat(200000) + '"}'); } catch {}
    check('Gói tin quá lớn bị từ chối', await Promise.race([closed, sleep(1500).then(() => false)]));

    // 5. Spam tin nhắn
    const g = await join();
    const gClosed = new Promise(r => g.ws.on('close', () => r(true)));
    for (let i = 0; i < 400; i++) { try { g.send({ t: 'move', x: 0, y: 0 }); } catch { break; } }
    check('Spam hàng trăm gói tin/giây bị ngắt kết nối', await Promise.race([gClosed, sleep(1500).then(() => false)]));

    // 6. Tên giả mạo NPC / ký tự ẩn
    const names = [['Bà Tư', 'trùng tên NPC'], ['A\u202eBC', 'ký tự đảo chiều'], ['Ad\u200bmin', 'ký tự vô hình'], ['admin', 'tên dành riêng'], ['<b>x</b>', 'thẻ HTML']];
    for (const [n, why] of names) {
      const h = await client(); h.send({ t: 'join', name: n });
      const r = await Promise.race([h.wait('welcome', 800), h.wait('err', 800)]);
      // Đạt nếu bị từ chối, hoặc được vào nhưng tên đã bị lọc sạch ký tự ẩn và không trùng tên dành riêng
      const stored = r && r.t === 'welcome' ? (r.players.find(p => p.id === r.id) || {}).name : null;
      const ok = r && (r.t === 'err' || (stored && !/[\u200b\u202e<>]/.test(stored) && !['bà tư', 'admin'].includes(stored.toLowerCase())));
      check(`Chặn tên ${why}`, !!ok, r ? (r.t === 'err' ? r.text : `vào game với tên "${stored}"`) : 'không phản hồi');
      h.ws.close();
    }

    // 7. Tiểu sử chứa mã độc
    const evil = '<p>Chào<img src=x onerror=alert(1)></p><script>alert(2)</script><p onclick="x()">a</p><a href="javascript:alert(3)">b</a><svg onload=alert(4)>';
    const i1 = await join({ bio: evil });
    const j1 = await join();
    const me = j1.welcome.players.find(p => p.id === i1.welcome.id);
    const bio = me ? me.bio : '';
    // Mọi dấu "<" còn lại phải là thẻ định dạng an toàn, không thuộc tính; mã độc chỉ còn là chữ đã thoát ký tự
    check('Tiểu sử không còn thẻ/thuộc tính nguy hiểm', bio.length > 0 && !/<(?!\/?(p|strong|em|b|i|u|ul|ol|li|blockquote|br)>)/i.test(bio), bio.slice(0, 120));
    i1.ws.close(); j1.ws.close();

    // 8. HTTP: URL hỏng, đọc file ngoài thư mục public
    const r1 = await get('/%E0%A4%A');
    await sleep(200);
    check('URL mã hóa sai không làm sập server', !crashed && r1.status === 400, `mã ${r1.status}`);
    const r2 = await get('/../server.js'); const r3 = await get('/%2e%2e/server.js'); const r4 = await get('/..%2fdata/players.json');
    check('Không đọc được file ngoài thư mục public', [r2, r3, r4].every(r => r.status !== 200 || !/WebSocketServer|token/.test(r.body)), [r2, r3, r4].map(r => r.status).join(','));
    const r5 = await get('/');
    const h = r5.headers;
    check('Có header bảo mật (CSP, nosniff, chống nhúng iframe)', !!h['content-security-policy'] && h['x-content-type-options'] === 'nosniff' && /frame-ancestors/.test(h['content-security-policy'] || ''), Object.keys(h).filter(k => /security|content-type-options|frame|referrer|permissions/.test(k)).join(', '));

    // 9. Kết nối WebSocket từ trang web lạ
    let foreign = false;
    try { const k = await client('https://evil.example'); foreign = true; k.ws.close(); } catch { foreign = false; }
    check('Từ chối WebSocket mở từ trang web khác', !foreign);

    // 10. Tặng vàng số lạ
    const g1 = await join(); const g2 = await join();
    for (const amt of ['1e9', '-5', '0x10', '9999999999999999999', 'NaN']) g1.send({ t: 'chat', text: `/give ${g2.welcome && g2.welcome.players.find(p => p.id === g2.welcome.id).name} ${amt}` });
    await sleep(600);
    const gi = g1.inbox.filter(m => m.t === 'inv').pop() || g1.inv;
    check('Lệnh /give không tạo ra hay làm mất vàng sai', gi.gold <= 10 && gi.gold >= 0 && Number.isInteger(gi.gold), `vàng còn ${gi.gold}`);
    const g2name = g2.welcome.players.find(p => p.id === g2.welcome.id).name;
    g1.send({ t: 'chat', text: `/give ${g2name} 3` }); await sleep(500);
    const gi2 = g1.inbox.filter(m => m.t === 'inv').pop();
    check('Lệnh /give hợp lệ vẫn hoạt động bình thường', gi2 && gi2.gold === 7, `vàng còn ${gi2 && gi2.gold}`);
    g1.send({ t: 'chat', text: 'Xin chào <3 & "bạn"' }); await sleep(450);
    const said = g2.inbox.find(m => m.t === 'chat' && m.k === 'say');
    check('Chat thường vẫn gửi được (kể cả ký tự < > & ")', said && said.text === 'Xin chào <3 & "bạn"', said && said.text);
    g1.ws.close(); g2.ws.close();

    // 11. Giới hạn tạo nhân vật mới hàng loạt
    let created = 0, blocked = null;
    for (let i = 0; i < 40 && !blocked; i++) {
      const z = await client(); z.send({ t: 'join', name: 'Spam' + i });
      const r = await Promise.race([z.wait('welcome', 800), z.wait('err', 800)]);
      if (r && r.t === 'welcome') created++; else blocked = r && r.text;
      z.ws.close(); await sleep(10);
    }
    check('Chặn tạo nhân vật hàng loạt từ một IP', !!blocked, blocked || `tạo được ${created}`);

    check('Server vẫn chạy sau mọi cuộc tấn công', !crashed);
  } catch (e) {
    check('Bộ kiểm thử chạy hết', false, e.message);
  } finally {
    srv.kill('SIGTERM');
    fs.rmSync(DATA, { recursive: true, force: true });
    const bad = results.filter(r => !r.ok).length;
    console.log(`\n${results.length - bad}/${results.length} mục đạt`);
    process.exit(bad ? 1 : 0);
  }
})();
