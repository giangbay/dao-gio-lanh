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

function client(origin, cookie) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}`, { ...(origin ? { origin } : {}), ...(cookie ? { headers: { cookie } } : {}) });
    const inbox = [];
    ws.on('message', d => inbox.push(JSON.parse(d)));
    ws.on('open', () => res({ ws, inbox, send: m => ws.send(typeof m === 'string' ? m : JSON.stringify(m)),
      wait: async (t, ms = 1500, f) => { const end = Date.now() + ms; while (Date.now() < end) { const i = inbox.findIndex(m => m.t === t && (!f || f(m))); if (i >= 0) return inbox.splice(i, 1)[0]; await sleep(20); } return null; } }));
    ws.on('error', rej);
    ws.on('unexpected-response', () => rej(new Error('rejected')));
  });
}
// đi từng bước nhỏ (đúng tốc độ cho phép) từ điểm a tới gần điểm b
async function walkTo(c, a, b) {
  let x = a.x, y = a.y;
  for (let i = 0; i < 80 && Math.hypot(b.x - x, b.y - y) > 1; i++) {
    const d = Math.hypot(b.x - x, b.y - y), s = Math.min(0.25, d - 0.9);
    x += (b.x - x) / d * s; y += (b.y - y) / d * s;
    c.send({ t: 'move', x, y, dir: 'down', moving: true }); await sleep(55);
  }
}
const join = async (extra = {}) => { const c = await client(); c.send({ t: 'join', name: 'P' + Math.random().toString(36).slice(2, 8), ...extra }); c.welcome = await c.wait('welcome'); c.inv = await c.wait('inv'); return c; };
function get(p) {
  return new Promise(res => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path: p, method: 'GET' }, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: b })); });
    req.on('error', e => res({ status: 0, error: e.message })); req.end();
  });
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR: DATA, GAME: '1', NEW_CHARS_PER_IP_HOUR: '30' }, stdio: ['ignore', 'pipe', 'pipe'] });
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
    const dn = +String(d.welcome.id).slice(1); // gói 'v': [số id, x*100, y*100, cờ]
    let row = null; for (let k = 0; k < 30 && !row; k++) { const st = await e.wait('v'); if (!st) break; row = (st.p || []).find(r => r[0] === dn); }
    const moved = row ? row[1] / 100 - x0 : 0;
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
    await walkTo(g2, g2.welcome.me, g1.welcome.me); // ai vào cũng xuất hiện rải rác quanh quảng trường: đi lại gần để đưa vàng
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

    // 10b. Tài khoản: đăng ký, đăng nhập, mật khẩu băm, chặn dò mật khẩu
    const reg = await client(); reg.send({ t: 'join', mode: 'register', user: 'Lan_01', pass: 'matkhau123', name: 'LanTest', bio: '<b>hi</b>' });
    const rw = await Promise.race([reg.wait('welcome', 3000), reg.wait('err', 3000)]);
    check('Đăng ký tài khoản mới vào được game', rw && rw.t === 'welcome' && rw.account === 'Lan_01' && rw.name === 'LanTest', JSON.stringify(rw && (rw.text || rw.account)));
    reg.ws.close(); await sleep(150);
    const dup = await client(); dup.send({ t: 'join', mode: 'register', user: 'lan_01', pass: 'khacnhau99', name: 'LanTest2' });
    const dr = await dup.wait('err', 3000);
    check('Không đăng ký trùng tên đăng nhập (không phân biệt hoa thường)', !!dr, dr && dr.text); dup.ws.close();
    const li = await client(); li.send({ t: 'join', mode: 'login', user: 'LAN_01', pass: 'matkhau123' });
    const lw = await Promise.race([li.wait('welcome', 3000), li.wait('err', 3000)]);
    check('Đăng nhập đúng mật khẩu lấy lại đúng nhân vật', lw && lw.t === 'welcome' && lw.name === 'LanTest' && lw.token === rw.token, JSON.stringify(lw && (lw.text || lw.name)));
    const lp = (lw && lw.players || []).find(p => p.id === lw.id);
    check('Đăng nhập lại không làm hỏng tiểu sử đã lọc', lp && lp.bio === '<p>hi</p>' || (lp && /^<(p|strong|b)>/.test(lp.bio) && !/&amp;lt;/.test(lp.bio)), lp && lp.bio);
    // (li còn mở để thử đổi mật khẩu)
    // Đổi mật khẩu bằng lệnh chat: chỉ người gõ thấy, mật khẩu cũ hết dùng được, mật khẩu mới vào được
    const bys = await join(); await sleep(150);
    li.send({ t: 'chat', text: '/doimatkhau matkhau123 matkhaumoi2026' });
    const pwOk = await li.wait('chat', 3000, m => m.k === 'sys' && /đổi mật khẩu/i.test(m.text));
    await sleep(200);
    const leaked = bys.inbox.some(m => JSON.stringify(m).includes('matkhaumoi2026'));
    check('Đổi mật khẩu bằng /doimatkhau, không lộ ra chat của người khác', !!pwOk && !leaked, pwOk ? pwOk.text : 'không có phản hồi');
    li.ws.close(); bys.ws.close(); await sleep(150);
    const oldPw = await client(); oldPw.send({ t: 'join', mode: 'login', user: 'Lan_01', pass: 'matkhau123' });
    const opr = await Promise.race([oldPw.wait('welcome', 3000), oldPw.wait('err', 3000)]); oldPw.ws.close();
    const newPw = await client(); newPw.send({ t: 'join', mode: 'login', user: 'Lan_01', pass: 'matkhaumoi2026' });
    const npr = await Promise.race([newPw.wait('welcome', 3000), newPw.wait('err', 3000)]);
    check('Sau khi đổi: mật khẩu cũ bị từ chối, mật khẩu mới vào đúng nhân vật', opr && opr.t === 'err' && npr && npr.t === 'welcome' && npr.token === rw.token, `${opr && opr.t} / ${npr && npr.t}`);
    newPw.send({ t: 'chat', text: '/doimatkhau sai_mat_khau matkhaukhac2026' });
    const wrongOld = await newPw.wait('chat', 3000, m => m.k === 'sys' && /không đúng/.test(m.text));
    const guestPw = await join(); guestPw.send({ t: 'chat', text: '/doimatkhau abc12345 xyz98765' });
    const gpr = await guestPw.wait('chat', 3000, m => m.k === 'sys' && /mật khẩu/.test(m.text));
    check('Đổi mật khẩu cần đúng mật khẩu cũ, nhân vật khách không đổi được', !!wrongOld && gpr && /Chỉ nhân vật/.test(gpr.text), gpr && gpr.text);
    newPw.ws.close(); guestPw.ws.close(); await sleep(150);
    // Khách mang token của tài khoản (lấy trộm / còn sót trong localStorage) không được nhận nhân vật của tài khoản
    const thief = await client(); thief.send({ t: 'join', name: 'KeTrom', token: rw.token });
    const tw = await thief.wait('welcome', 3000);
    check('Vào kiểu khách bằng token của tài khoản không chiếm được nhân vật', tw && tw.token !== rw.token && tw.name !== 'LanTest' && !tw.account, tw && `${tw.name}`);
    thief.ws.close(); await sleep(150);
    // Ruộng & thú cưng: không mua/trồng từ xa, không dùng khóa đặc biệt của Object
    const frm = await join(); await sleep(150);
    for (const kind of ['cat', 'constructor', '__proto__']) frm.send({ t: 'buypet', kind });
    for (const crop of ['rice', 'toString', '__proto__']) frm.send({ t: 'buyseed', crop, qty: 5 });
    frm.send({ t: 'petout', kind: 'constructor' });
    const fm = frm.welcome.farm;
    if (fm) frm.send({ t: 'act', x: fm.x, y: fm.y, seed: 'seed_rice' });
    await sleep(500);
    const fInv = frm.inbox.filter(m => m.t === 'inv').pop() || frm.inv, fPets = frm.inbox.filter(m => m.t === 'pets').pop();
    check('Không mua hạt/thú cưng từ xa hay bằng tên lạ, không trồng ruộng từ xa', !crashed && !!fm && fInv.gold === 10 && !frm.inbox.some(m => m.t === 'plot') && (!fPets || !Object.keys(fPets.own || {}).length), `vàng ${fInv.gold}, ruộng ${fm ? fm.x + ',' + fm.y : 'không có'}`);
    frm.ws.close();
    const wp = await client(); wp.send({ t: 'join', mode: 'login', user: 'Lan_01', pass: 'saimatkhau' });
    const wr = await wp.wait('err', 3000);
    check('Sai mật khẩu bị từ chối', wr && /Sai/.test(wr.text), wr && wr.text); wp.ws.close();
    const sh = await client(); sh.send({ t: 'join', mode: 'register', user: 'abcd', pass: '123', name: 'Short' });
    const shr = await sh.wait('err', 3000);
    check('Mật khẩu quá ngắn bị từ chối', !!shr, shr && shr.text); sh.ws.close();
    const px = await client(); px.send({ t: 'join', mode: 'register', user: '__proto__', pass: 'matkhau123', name: 'ProtoUser' });
    const pxr = await Promise.race([px.wait('welcome', 3000), px.wait('err', 3000)]); px.ws.close();
    const unk = await client(); unk.send({ t: 'join', mode: 'login', user: 'constructor', pass: 'matkhau123' });
    const unkr = await unk.wait('err', 3000); unk.ws.close();
    check('Tên đăng nhập đặc biệt (__proto__, constructor) không làm sập server', !crashed && !!pxr && !!unkr && /Sai/.test(unkr.text), unkr && unkr.text);
    const accRaw = ['game.db', 'game.db-wal', 'accounts.json'].map(f => path.join(DATA, f)).filter(f => fs.existsSync(f)).map(f => fs.readFileSync(f, 'latin1')).join('');
    check('Database tài khoản không chứa mật khẩu nguyên văn', accRaw.includes('Lan_01') && !accRaw.includes('matkhau123'), accRaw.length + ' byte đã quét');
    let locked = null;
    for (let i = 0; i < 14 && !locked; i++) {
      const b = await client(); b.send({ t: 'join', mode: 'login', user: 'Lan_01', pass: 'doan' + i + 'xxx' });
      const r = await b.wait('err', 3000); if (r && /quá nhiều/.test(r.text)) locked = r.text; b.ws.close();
    }
    check('Dò mật khẩu liên tục bị khoá tạm thời', !!locked, locked || 'không bị khoá');
    const ok2 = await client(); ok2.send({ t: 'join', mode: 'login', user: 'Lan_01', pass: 'matkhaumoi2026' }); // mật khẩu đúng (đã đổi ở trên)
    const ok2r = await Promise.race([ok2.wait('welcome', 3000), ok2.wait('err', 3000)]); ok2.ws.close();
    check('Khi đang bị khoá, ngay cả mật khẩu đúng cũng phải chờ', ok2r && ok2r.t === 'err', ok2r && ok2r.t);
    const ak = await get('/admin?key=doankhoa123456');
    check('Dò khoá trang quản trị cũng bị khoá theo IP', ak.status === 429, `mã ${ak.status}`);

    // 10c. Vào nhà, ra nhà, lướt nhanh
    const hz = await join(); const hw = hz.welcome; await sleep(150);
    const house = hw.houses[0], room = hw.rooms[0];
    // dịch chuyển hợp lệ tới trước cửa bằng nhiều bước nhỏ là quá lâu; thay vào đó kiểm tra: đứng xa mà mở cửa thì không vào được
    hz.send({ t: 'act', x: house.doorX, y: house.doorY });
    const farTp = await hz.wait('tp', 800);
    check('Không mở cửa nhà từ xa', !farTp);
    hz.send({ t: 'exit' }); const badExit = await hz.wait('tp', 600);
    check('Đang ở ngoài thì không "ra khỏi nhà" được', !badExit);
    hz.send({ t: 'dash', x: hw.me.x + 30, y: hw.me.y }); const dc = await hz.wait('correct', 800);
    check('Lướt quá xa bị từ chối', !!dc);
    await sleep(1200);
    hz.send({ t: 'dash', x: hw.me.x + 1.5, y: hw.me.y }); const dc2 = await hz.wait('correct', 250);
    hz.send({ t: 'dash', x: hw.me.x, y: hw.me.y }); const dc4 = await hz.wait('correct', 300);
    check('Lướt liên tục khi chưa hồi chiêu bị từ chối', !!dc4);
    hz.send({ t: 'move', x: hw.me.x + 1.6, y: hw.me.y, dir: 'right', moving: true }); const dc3 = await hz.wait('correct', 400);
    check('Lướt hợp lệ được chấp nhận và vị trí server cập nhật theo', !dc2 && !dc3, dc2 ? 'bị correct' : dc3 ? 'move sau đó bị correct' : '');
    // Flash có tích lực: chưa giữ Space thì không được flash xa hơn mức cơ bản; giữ đủ lâu thì được
    const fz = await join(), fw = fz.welcome; await sleep(150);
    const lim = fw.dash, far = { x: fw.me.x, y: fw.me.y };
    // tìm hướng trống trên quảng trường / đường lớn để flash xa
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: Math.round((far.x + dx * (lim.max + 3)) * 100) / 100, y: Math.round((far.y + dy * (lim.max + 3)) * 100) / 100 }));
    fz.send({ t: 'dash', ...spot[0] }); const fc1 = await fz.wait('correct', 400);
    check('Flash xa hơn mức cơ bản khi không tích lực bị từ chối', !!fc1);
    await sleep(lim.cd + 50);
    fz.send({ t: 'charge', on: 1 }); await sleep(lim.chargeMs + 100);
    let okFar = false;
    for (const sp of spot) { fz.send({ t: 'dash', ...sp }); const r = await fz.wait('correct', 300); if (!r) { okFar = true; break; } await sleep(lim.cd + 50); fz.send({ t: 'charge', on: 1 }); await sleep(lim.chargeMs + 100); }
    check('Giữ Space đủ lâu thì flash xa hơn được chấp nhận', okFar);
    fz.send({ t: 'jump' }); fz.send({ t: 'jump' }); await sleep(100);
    check('Server thông báo cú nhảy cho người xung quanh (có giãn cách)', fz.inbox.filter(m => m.t === 'fx' && m.k === 'jump').length === 1);
    fz.ws.close();
    check('Server gửi bản đồ nội thất cho từng nhà (+ tầng 2 của Cafe 448)', Array.isArray(hw.rooms) && hw.rooms.length >= hw.houses.length && hw.rooms.slice(0, hw.houses.length).every(r => r.grid.length === r.w * r.h) && hw.rooms.filter(r => r.stairs && r.stairs.length).length >= 2);

    // Quyền admin, xây dựng và bay lướt
    const ad = await join(); await sleep(100);
    ad.send({ t: 'build', x: 30, y: 80, v: 8 });
    check('Người thường không xây được công trình', !(await ad.wait('tile', 400)));
    ad.send({ t: 'chat', text: '/admin sai-khoa-sai-khoa' });
    check('Sai khoá quản trị thì không có quyền admin', !(await ad.wait('admin', 400)));
    ad.send({ t: 'fly', on: 1 });
    const fl = await ad.wait('fx', 600, m => m.k === 'fly' && m.id === ad.welcome.id);
    check('Bay lướt được server chấp nhận ngoài trời', !!(fl && fl.k === 'fly' && fl.on === 1));
    const p0 = ad.welcome.me;
    ad.send({ t: 'move', x: p0.x + 2, y: p0.y, dir: 'right', moving: true });
    ad.send({ t: 'move', x: p0.x + 40, y: p0.y, dir: 'right', moving: true });
    check('Đang bay vẫn bị giới hạn tốc độ (không dịch chuyển tức thời)', !!(await ad.wait('correct', 600)));
    ad.send({ t: 'fly', on: 0 }); await sleep(100);
    ad.ws.close();
    hz.ws.close();

    // 10c. Phiên cookie: mỗi trình duyệt một phiên, giữ nhân vật; ai vào cũng ở quảng trường
    const home = await get('/dao-gio-lanh'); // trang game (trang chủ giờ là website quán, không cấp cookie)
    const ck = String((home.headers['set-cookie'] || [])[0] || '');
    check('Trang game cấp cookie phiên HttpOnly', /^dgl_sid=[0-9a-f]{32};/.test(ck) && /HttpOnly/.test(ck) && /SameSite=Lax/.test(ck), ck.replace(/=[0-9a-f]{32}/, '=…'));
    const sidCookie = ck.split(';')[0];
    const s1c = await client(null, sidCookie); s1c.send({ t: 'join', name: 'PhienA' + Math.random().toString(36).slice(2, 5) }); const s1w = await s1c.wait('welcome');
    const onPlaza = w => w && Math.abs(w.me.x - 80.5) <= 5 && Math.abs(w.me.y - 80.5) <= 5;
    check('Người chơi mới xuất hiện ở quảng trường', onPlaza(s1w), s1w && `${s1w.me.x}, ${s1w.me.y}`);
    s1c.ws.close(); await sleep(200);
    const s2c = await client(null, sidCookie); s2c.send({ t: 'join', name: s1w.name }); const s2w = await Promise.race([s2c.wait('welcome'), s2c.wait('err')]);
    check('Cùng cookie, không gửi token: vào lại đúng nhân vật cũ', s2w && s2w.t === 'welcome' && s2w.token === s1w.token && onPlaza(s2w), s2w && (s2w.text || ''));
    s2c.ws.close(); await sleep(150);
    const s3c = await client(null, 'dgl_sid=' + 'ab'.repeat(16)); s3c.send({ t: 'join', name: s1w.name }); const s3w = await Promise.race([s3c.wait('welcome'), s3c.wait('err')]);
    check('Cookie lạ không lấy được nhân vật của phiên khác', s3w && s3w.t === 'err', s3w && s3w.t);
    s3c.ws.close();
    const sess = await get('/api/session');
    check('/api/session không lộ token', sess.status === 200 && !/[0-9a-f]{32}/.test(sess.body));

    // 10b. Cafe 448 + điện thoại trợ lý: dữ liệu gửi lên phải được kiểm tra
    const cf = await join();
    const ph = await cf.wait('phone');
    check('Điện thoại có tin chào của trợ lý khi vào game', !!(ph && ph.list.length && ph.list[0].f === 'a'));
    cf.send({ t: 'sms', text: '<img src=x onerror=alert(1)>‮ quán ở đâu' });
    const s1 = await cf.wait('sms'), s2 = await cf.wait('sms', 3000);
    check('Tin nhắn bị lọc ký tự đảo chiều, trợ lý trả lời', s1 && !/‮/.test(s1.m.t) && s2 && s2.m.f === 'a');
    const gold0 = cf.inv.gold;
    for (const bad of [{ cat: 99, i: 0 }, { cat: 0, i: -1 }, { cat: '0', i: 0 }, { cat: 0.5, i: 0 }, { cat: 0, i: 99 }]) cf.send({ t: 'order', ...bad });
    await sleep(300);
    check('Gọi món sai chỉ số / sai kiểu bị bỏ qua', !(await cf.wait('inv', 400)));
    // giá tính theo nghìn đồng (số dư = vàng × 10 + tiền lẻ); cà phê muối 35k (menu thật) + phí giao 10k = 45k
    const balK = m => m.gold * 10 + (m.change | 0);
    await sleep(900); cf.send({ t: 'order', cat: 0, i: 3 }); const oi = await cf.wait('inv', 800);
    check('Đặt món từ xa trừ đúng giá + phí giao', oi && balK(oi) === gold0 * 10 - 45, oi ? `còn ${balK(oi)}k` : 'không phản hồi');
    await sleep(900); cf.inbox.length = 0; cf.send({ t: 'order', cat: 0, i: 3 }); const oi1 = await cf.wait('inv', 800); // gọi thêm một ly cho cạn tiền
    await sleep(900); const last = cf.inbox.filter(m => m.t === 'inv').pop() || oi1 || oi; cf.inbox.length = 0; // bỏ gói thưởng nhiệm vụ (nếu có)
    cf.send({ t: 'order', cat: 0, i: 3 }); const oi2 = await cf.wait('inv', 800);
    check('Không đủ vàng thì không gọi được món', balK(last) < 45 && !oi2, `số dư ${balK(last)}k`);
    cf.ws.close();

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
    if (!crashed) { srv.kill('SIGTERM'); await Promise.race([new Promise(r => srv.once('exit', r)), sleep(3000)]); }
    // Windows có thể còn khoá file database thêm chốc lát sau khi server tắt
    try { fs.rmSync(DATA, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* thư mục tạm, bỏ qua */ }
    const bad = results.filter(r => !r.ok).length;
    console.log(`\n${results.length - bad}/${results.length} mục đạt`);
    process.exit(bad ? 1 : 0);
  }
})();
