// Kiểm thử trang quản trị Cafe 448 (cms.js): đăng nhập, chống CSRF, bài viết, sản phẩm, người dùng, số liệu.
// Chạy: npm run test:cms
'use strict';
const { spawn } = require('child_process'); const http = require('http'); const path = require('path'); const fs = require('fs'); const os = require('os');
const WebSocket = require('ws');
const PORT = 4000 + Math.floor(Math.random() * 90), DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-'));
const results = [];
const out = (n, ok, d = '') => { results.push(ok); console.log(ok ? 'ĐẠT ' : 'LỖI ', n, ok ? '' : d); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function req(method, p, body, headers = {}) { return new Promise(res => { const b = body ? JSON.stringify(body) : null; const r = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers: { ...(b ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) } : {}), ...headers } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res({ s: x.statusCode, h: x.headers, b: d })); }); r.on('error', e => res({ s: 0, b: e.message })); if (b) r.write(b); r.end(); }); }
(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR: DATA, GAME: '1', ADMIN_USERS: 'giang448', ADMIN_KEY: 'khoa-quan-tri-dai-12345' }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stderr.on('data', d => process.env.VERBOSE && process.stderr.write(d));
  await sleep(800);
  // register account
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}`); const inbox = []; ws.on('message', d => inbox.push(JSON.parse(d)));
  await new Promise(r => ws.on('open', r));
  ws.send(JSON.stringify({ t: 'join', mode: 'register', user: 'giang448', pass: 'matkhau-dai-123', name: 'Giang DJ' })); await sleep(800);
  const ws2 = new WebSocket(`ws://127.0.0.1:${PORT}`); const in2 = []; ws2.on('message', d => in2.push(JSON.parse(d)));
  await new Promise(r => ws2.on('open', r)); ws2.send(JSON.stringify({ t: 'join', name: 'Khach Quen' })); await sleep(500);
  const H = { Origin: `http://127.0.0.1:${PORT}`, Host: `127.0.0.1:${PORT}`, 'X-CMS': '1' };
  
  out('Chưa đăng nhập bị chặn', (await req('GET', '/api/cms/overview')).s === 401);
  out('Thiếu header X-CMS bị chặn', (await req('POST', '/api/cms/login', { user: 'giang448', pass: 'matkhau-dai-123' }, { Origin: H.Origin })).s === 403);
  out('Origin lạ bị chặn', (await req('POST', '/api/cms/login', { user: 'giang448', pass: 'matkhau-dai-123' }, { ...H, Origin: 'http://evil.com' })).s === 403);
  out('Sai mật khẩu', (await req('POST', '/api/cms/login', { user: 'giang448', pass: 'sai' }, H)).s === 401);
  const lg = await req('POST', '/api/cms/login', { user: 'giang448', pass: 'matkhau-dai-123' }, H);
  out('Đăng nhập admin', lg.s === 200, lg.b + ' ' + lg.h['set-cookie']);
  const ck = { Cookie: String(lg.h['set-cookie']).split(';')[0] };
  const lk = await req('POST', '/api/cms/login', { key: 'khoa-quan-tri-dai-12345' }, H); out('Đăng nhập bằng khoá', lk.s === 200);
  const p = await req('POST', '/api/cms/posts/save', { title: 'Cà phê muối Cafe 448 <script>', platform: 'web', status: 'published', topic: 'cafe', body: '# Xin chào', publishAt: '2026-12-21', seoTitle: 'x'.repeat(100) }, { ...H, ...ck });
  const pj = JSON.parse(p.b); out('Tạo bài', p.s === 200 && pj.slug === 'ca-phe-muoi-cafe-448-script' && pj.seoTitle.length === 70, p.b.slice(0, 160));
  const p2 = await req('POST', '/api/cms/posts/save', { id: pj.id, title: 'Cà phê muối', status: 'review' }, { ...H, ...ck }); out('Sửa bài', p2.s === 200 && JSON.parse(p2.b).id === pj.id);
  const pr = await req('POST', '/api/cms/products/save', { name: 'Kẹo Alenka', price: 85000, stock: 20, gamePrice: 5 }, { ...H, ...ck }); out('Tạo sản phẩm', pr.s === 200, pr.b.slice(0, 120));
  const mt = await req('POST', '/api/cms/metrics/save', { week: '2026-12-14', platform: 'tiktok', views: 1200, clicks: 30 }, { ...H, ...ck }); out('Nhập số liệu', mt.s === 200);
  await req('POST', '/api/cms/metrics/save', { week: '2026-12-21', platform: 'tiktok', views: 2500, clicks: 70 }, { ...H, ...ck });
  const ov = JSON.parse((await req('GET', '/api/cms/overview', null, ck)).b); out('Tổng quan', ov.series.length === 2 && ov.products.active === 1, JSON.stringify(ov).slice(0, 300));
  const us = JSON.parse((await req('GET', '/api/cms/users?q=khach', null, ck)).b); out('Tìm người dùng', us.length === 1, JSON.stringify(us[0]).slice(0, 200));
  const su = await req('POST', '/api/cms/users/save', { token: us[0].token, role: 'vip', title: 'Khách quen', gold: 500 }, { ...H, ...ck }); out('Sửa hồ sơ', su.s === 200 && JSON.parse(su.b).role === 'vip');
  await sleep(200); out('Người chơi nhận thông báo', in2.some(m => m.t === 'chat' && /Hồ sơ của bạn/.test(m.text)) && in2.some(m => m.t === 'inv' && m.gold === 500));
  ws.send(JSON.stringify({ t: 'chat', text: '/hoso Khach Quen' })); await sleep(500); // chat cách nhau tối thiểu 400 ms
  ws.send(JSON.stringify({ t: 'chat', text: '/thich Khach Quen' })); await sleep(500);
  ws.send(JSON.stringify({ t: 'chat', text: '/thich Khach Quen' })); await sleep(600);
  const sysText = inbox.filter(m => m.t === 'chat' && m.k === 'sys').map(m => m.text).join('\n');
  out('Lệnh /hoso hiện danh hiệu và vai trò', /Khách quen · ⭐ Khách VIP/.test(sysText), sysText);
  out('Lệnh /thich chỉ tính một lần mỗi người', /đã thả tim cho Khach Quen\./.test(sysText) && /đã thả tim cho Khach Quen rồi/.test(sysText), sysText);
  const pub = JSON.parse((await req('GET', '/api/public/products')).b); out('API công khai sản phẩm', pub.length === 1 && !('stock' in pub[0]));
  const pp = await req('GET', '/api/public/profile?name=khach%20quen'); out('Hồ sơ công khai', pp.s === 200, pp.b.slice(0, 150));
  const ban = await req('POST', '/api/cms/users/save', { token: us[0].token, banned: true }, { ...H, ...ck }); await sleep(600);
  out('Khoá người chơi đá ra khỏi game', ban.s === 200 && ws2.readyState !== 1);
  const big = await req('POST', '/api/cms/posts/save', { title: 'a', body: 'x'.repeat(300000) }, { ...H, ...ck }); out('Chặn nội dung quá lớn', big.s === 413, big.s);
  const pg = await req('GET', '/quan-tri'); out('Trang /quan-tri', pg.s === 200 && /Cafe 448/.test(pg.b));
  out('Game vẫn chặn POST tĩnh', (await req('POST', '/index.html')).s === 405);
  // Website quán ở trang chủ, game ở /dao-gio-lanh
  const home = await req('GET', '/');
  out('Trang chủ là website Cafe 448 có menu thật', home.s === 200 && /<h1>Cafe 448<\/h1>/.test(home.b) && /Cà phê muối/.test(home.b) && /35k/.test(home.b) && !/<!--MENU-->/.test(home.b));
  out('Trang chủ có dữ liệu quán cho Google', /"@type":"CafeOrCoffeeShop"/.test(home.b) && /tel:0348211711/.test(home.b));
  const gp = await req('GET', '/dao-gio-lanh'); out('Game ở /dao-gio-lanh', gp.s === 200 && /id="login"/.test(gp.b));
  out('/dao-gio-lanh/ chuyển về /dao-gio-lanh', (await req('GET', '/dao-gio-lanh/')).h.location === '/dao-gio-lanh');
  const lo = await req('POST', '/api/cms/logout', {}, { ...H, ...ck }); out('Đăng xuất', lo.s === 200 && (await req('GET', '/api/cms/me', null, ck)).s === 401);
  srv.kill('SIGTERM'); await sleep(500);
  // restart: data persists (lần này không có GAME=1: chế độ chỉ website, game tạm tắt)
  const srv2 = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR: DATA, ADMIN_KEY: 'khoa-quan-tri-dai-12345' }, stdio: 'ignore' }); await sleep(800);
  const lk2 = await req('POST', '/api/cms/login', { key: 'khoa-quan-tri-dai-12345' }, H); const ck2 = { Cookie: String(lk2.h['set-cookie']).split(';')[0] };
  const posts = JSON.parse((await req('GET', '/api/cms/posts', null, ck2)).b); out('Dữ liệu còn sau khởi động lại', posts.length === 1 && posts[0].title === 'Cà phê muối');
  // Game tắt: website React (site/) ở trang chủ và /blog, không nhận kết nối game
  const h2 = await req('GET', '/');
  out('Game tắt: trang chủ là website React', h2.s === 200 && /<h1>Cafe 448<\/h1>/.test(h2.b) && /id="page-data"/.test(h2.b) && /35k/.test(h2.b) && !/Đảo Gió Lành/.test(h2.b));
  out('Game tắt: /dao-gio-lanh chuyển về trang chủ', (await req('GET', '/dao-gio-lanh')).h.location === '/');
  const wsOff = await new Promise(res => { const w = new WebSocket(`ws://127.0.0.1:${PORT}`); w.on('open', () => { w.close(); res(false); }); w.on('error', () => res(true)); w.on('unexpected-response', () => res(true)); });
  out('Game tắt: không nhận kết nối WebSocket', wsOff);
  const bl = await req('GET', '/blog'); out('Trang /blog có danh sách bài', bl.s === 200 && /href="\/blog\/[a-z0-9-]+"/.test(bl.b));
  const slug = (bl.b.match(/href="\/blog\/([a-z0-9-]+)"/) || [])[1];
  const art = await req('GET', '/blog/' + slug); out('Bài viết có HTML đầy đủ và dữ liệu cho Google', art.s === 200 && /"@type":"BlogPosting"/.test(art.b) && /<link rel="canonical" href="https:\/\/cafe448\.com\/blog\//.test(art.b));
  out('Bài không có trả 404', (await req('GET', '/blog/khong-co-bai-nay')).s === 404);
  const sm = await req('GET', '/sitemap.xml'); out('Sitemap có các bài blog', sm.s === 200 && sm.b.includes('/blog/' + slug));
  const css = (h2.b.match(/href="(\/assets\/[^"]+\.css)"/) || [])[1];
  const cr = css ? await req('GET', css) : { h: {} }; out('File assets lưu bộ nhớ đệm lâu', /immutable/.test(cr.h['cache-control'] || ''));
  out('Trang /quan-tri vẫn mở', /Cafe 448/.test((await req('GET', '/quan-tri')).b));
  srv2.kill();
  const ok = results.filter(Boolean).length;
  console.log(`\n${ok}/${results.length} mục đạt`);
  process.exit(ok === results.length ? 0 : 1);
})();
