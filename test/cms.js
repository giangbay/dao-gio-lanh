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
  const big = await req('POST', '/api/cms/posts/save', { title: 'a', body: 'x'.repeat(700000) }, { ...H, ...ck }); out('Chặn nội dung quá lớn', big.s === 413, big.s);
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
  // Tải ảnh, video; bài viết HTML từ trình soạn thảo lên /blog
  const raw = (method, p2, buf, headers = {}) => new Promise(res => { const r = http.request({ host: '127.0.0.1', port: PORT, path: p2, method, headers: { ...(buf ? { 'Content-Length': buf.length } : {}), ...headers } }, x => { const c = []; x.on('data', d => c.push(d)); x.on('end', () => res({ s: x.statusCode, h: x.headers, b: Buffer.concat(c) })); }); r.on('error', e => res({ s: 0, b: Buffer.from(e.message) })); if (buf) r.write(buf); r.end(); });
  const H2 = { Origin: `http://127.0.0.1:${PORT}`, Host: `127.0.0.1:${PORT}`, 'X-CMS': '1', ...ck2 };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const up = await raw('POST', '/api/cms/upload', png, { ...H2, 'Content-Type': 'image/png' }); const upj = JSON.parse(up.b.toString() || '{}');
  out('Tải ảnh lên', up.s === 200 && /^\/uploads\/\d{4}-\d{2}\/[0-9a-f]{20}\.png$/.test(upj.url || ''), up.b.toString().slice(0, 120));
  const fake = await raw('POST', '/api/cms/upload', Buffer.from('<script>alert(1)</script>xxxxxxxx'), { ...H2, 'Content-Type': 'image/png' });
  out('Chặn file giả làm ảnh', fake.s === 415);
  out('Tải lên cần đăng nhập', (await raw('POST', '/api/cms/upload', png, { Origin: H2.Origin, Host: H2.Host, 'X-CMS': '1', 'Content-Type': 'image/png' })).s === 401);
  const img = await raw('GET', upj.url); out('Ảnh tải lên xem được, lưu cache lâu', img.s === 200 && img.h['content-type'] === 'image/png' && /immutable/.test(img.h['cache-control'] || ''));
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(200, 1)]);
  const vj = JSON.parse((await raw('POST', '/api/cms/upload', mp4, { ...H2, 'Content-Type': 'video/mp4' })).b.toString() || '{}');
  const rg = await raw('GET', vj.url || '/uploads/x', null, { Range: 'bytes=0-9' }); out('Video tua được (Range)', rg.s === 206 && rg.b.length === 10 && /^bytes 0-9\//.test(rg.h['content-range'] || ''));
  out('Thư viện ảnh liệt kê file', JSON.parse((await req('GET', '/api/cms/media', null, ck2)).b).length === 2);
  const hp = await req('POST', '/api/cms/posts/save', { title: 'Trà đào cam sả ở Tây Sơn', format: 'html', status: 'published', platform: 'web', topic: 'drink', publishAt: '2026-01-01', mediaUrl: upj.url,
    body: `<h2>Vì sao</h2><p onclick="x()">Ngon <strong>thật</strong><script>alert(1)</script></p><img src="${upj.url}" alt="ly trà"><img src="javascript:alert(1)"><div data-youtube-video=""><iframe src="https://www.youtube.com/embed/abc123"></iframe></div><iframe src="https://evil.example/x"></iframe>` }, { ...H, ...ck2 });
  const hj = JSON.parse(hp.b);
  out('Bài HTML được lọc an toàn', hp.s === 200 && !/script|onclick|javascript:|evil\.example/.test(hj.body) && /youtube-nocookie\.com\/embed\/abc123/.test(hj.body) && hj.body.includes(upj.url), hj.body && hj.body.slice(0, 200));
  await sleep(100);
  const pg2 = await req('GET', '/blog/' + hj.slug);
  out('Bài đăng ở /quan-tri có trang /blog riêng', pg2.s === 200 && /<h1>Trà đào cam sả ở Tây Sơn<\/h1>/.test(pg2.b) && /"@type":"BlogPosting"/.test(pg2.b) && pg2.b.includes(upj.url), pg2.s);
  out('Bài mới vào danh sách blog và sitemap', (await req('GET', '/blog')).b.includes('/blog/' + hj.slug) && (await req('GET', '/sitemap.xml')).b.includes('/blog/' + hj.slug));
  const ops = await req('GET', '/api/cms/ops', null, ck2); const oj = JSON.parse(ops.b);
  out('Mục Lịch trình & kết nối có dữ liệu', ops.s === 200 && Array.isArray(oj.plan) && Array.isArray(oj.connections) && oj.site && oj.site.ok && oj.posts.published >= 4);
  out('Game tắt: ẩn mục người chơi', (await req('GET', '/api/cms/users', null, ck2)).s === 404 && JSON.parse((await req('GET', '/api/cms/me', null, ck2)).b).gameOn === false);
  srv2.kill(); await sleep(400);

  // Duyệt bài của đội nội dung: bài chờ duyệt không lên web; góp ý, yêu cầu sửa, duyệt; khoá đọc kết quả cho đội
  const POSTS = path.join(DATA, 'posts-test.json');
  const mk = (slug, extra) => ({ slug, title: 'Bài ' + slug, description: 'Mô tả ' + slug, date: '2026-01-05', tag: 'Đồ uống', keywords: '', image: '', cover: '', minutes: 1, html: '<p>Nội dung</p><script>alert(1)</script>', source: 'repo', status: '', rev: 1, ...extra });
  const vnDay = n => new Date(Date.now() + 7 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  fs.writeFileSync(POSTS, JSON.stringify([mk('bai-cu'), mk('cho-duyet', { status: 'review', date: '2099-01-10' }), mk('da-len-lich', { status: 'scheduled', date: vnDay(3) }),
    mk('tu-dang', { status: 'review', date: '2000-01-10' }), mk('qua-ngay-can-sua', { status: 'review', date: '2000-01-11' })]));
  const TOKEN = 'a'.repeat(40), HASH = require('crypto').createHash('sha256').update(TOKEN).digest('hex');
  const srv3 = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR: DATA, ADMIN_KEY: 'khoa-quan-tri-dai-12345', SSR_POSTS: POSTS, REVIEW_TOKEN_SHA256: HASH }, stdio: 'ignore' }); await sleep(1200);
  const lk3 = await req('POST', '/api/cms/login', { key: 'khoa-quan-tri-dai-12345' }, H); const ck3 = { Cookie: String(lk3.h['set-cookie']).split(';')[0] };
  const H3 = { ...H, ...ck3 };
  out('Bài chưa duyệt chưa đến ngày không lên web', (await req('GET', '/blog/cho-duyet')).s === 404 && (await req('GET', '/blog/da-len-lich')).s === 404 && (await req('GET', '/blog/bai-cu')).s === 200);
  out('Đến ngày mà chưa duyệt: bài tự đăng', (await req('GET', '/blog/tu-dang')).s === 200);
  const rl = JSON.parse((await req('GET', '/api/cms/review', null, ck3)).b);
  const st = s2 => (rl.find(x => x.slug === s2) || {}).state;
  out('Trang quản trị thấy bài của đội và trạng thái', rl.length === 5 && st('bai-cu') === 'published' && st('cho-duyet') === 'pending' && st('tu-dang') === 'auto' && !/script/.test(rl.find(x => x.slug === 'cho-duyet').html), JSON.stringify(rl.map(x => x.state)));
  out('Yêu cầu sửa phải có góp ý', (await req('POST', '/api/cms/review/decide', { slug: 'cho-duyet', action: 'changes', text: '' }, H3)).s === 400);
  const ch = JSON.parse((await req('POST', '/api/cms/review/decide', { slug: 'cho-duyet', action: 'changes', text: 'Thêm giá trà gừng' }, H3)).b);
  out('Yêu cầu sửa: bài chờ đội sửa', ch.state === 'changes');
  await req('POST', '/api/cms/review/decide', { slug: 'qua-ngay-can-sua', action: 'changes', text: 'Sửa giá' }, H3);
  out('Có yêu cầu sửa thì không tự đăng', (await req('GET', '/blog/qua-ngay-can-sua')).s === 404);
  const at = JSON.parse((await req('POST', '/api/cms/review/decide', { slug: 'tu-dang', action: 'approve', text: '' }, H3)).b);
  out('Duyệt bài đã tự đăng: vẫn giữ trên web', at.live === true && (await req('GET', '/blog/tu-dang')).s === 200, JSON.stringify(at).slice(0, 160));
  out('Khoá sai không đọc được góp ý', (await req('GET', '/api/review/feed?t=' + 'b'.repeat(40))).s === 403);
  const feed = JSON.parse((await req('GET', '/doi-noi-dung/duyet.json?t=' + TOKEN)).b);
  const fi = feed.posts.find(x => x.slug === 'cho-duyet');
  out('Đội đọc được góp ý bằng khoá', fi && fi.state === 'changes' && fi.comments[0].text === 'Thêm giá trà gừng' && !('html' in fi));
  const ap = JSON.parse((await req('POST', '/api/cms/review/decide', { slug: 'da-len-lich', action: 'approve', text: '' }, H3)).b);
  out('Duyệt: bài lên web sớm nhất 7 ngày sau ngày duyệt', ap.state === 'scheduled' && ap.live === false && (await req('GET', '/blog/da-len-lich')).s === 404, JSON.stringify(ap).slice(0, 200));
  const ov3 = JSON.parse((await req('GET', '/api/cms/overview', null, ck3)).b);
  out('Tổng quan có bài chờ duyệt và sắp đăng', ov3.blog.pending.length === 0 && ov3.blog.working.length === 2 && ov3.blog.upcoming.some(x => x.slug === 'da-len-lich'), JSON.stringify(ov3.blog).slice(0, 200));
  // Góp ý của khách (/gop-y): trang có form, kiểm tra dữ liệu, ảnh, ô bẫy, giới hạn, trang quản trị đọc được
  const gyp = await req('GET', '/gop-y');
  out('Trang góp ý có form', gyp.s === 200 && /Góp ý cho Cafe 448/.test(gyp.b) && /noindex/.test(gyp.b));
  out('Nút trên đầu trang là Góp ý', /href="\/gop-y"[^>]*>.*?Góp ý/s.test((await req('GET', '/')).b));
  const FH = { Origin: H.Origin, Host: H.Host, 'X-Feedback': '1' };
  const fbPng = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a2b7b3d40000000049454e44ae426082', 'hex').toString('base64');
  out('Góp ý: thiếu Origin bị chặn', (await req('POST', '/api/feedback', { name: 'A', phone: '0912345678', message: 'Ngon lắm' }, { 'X-Feedback': '1' })).s === 403);
  const fb_bad = await req('POST', '/api/feedback', { name: '', phone: '123', message: '' }, FH);
  const fb_bj = JSON.parse(fb_bad.b);
  out('Góp ý: báo lỗi từng ô', fb_bad.s === 400 && fb_bj.errors.name && fb_bj.errors.phone && fb_bj.errors.message);
  out('Góp ý: ảnh giả bị chặn', (await req('POST', '/api/feedback', { name: 'A', phone: '0912345678', message: 'Ngon lắm', images: ['data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64')] }, FH)).s === 400);
  out('Góp ý: quá 2 ảnh bị chặn', (await req('POST', '/api/feedback', { name: 'A', phone: '0912345678', message: 'Ngon lắm', images: [fbPng, fbPng, fbPng] }, FH)).s === 400);
  const fb_okf = await req('POST', '/api/feedback', { name: 'Lan <b>', phone: '+84 912 345 678', message: 'Trà đào ngon, đèn ban công hơi tối', images: [fbPng, fbPng] }, FH);
  out('Góp ý hợp lệ được nhận', fb_okf.s === 200, fb_okf.b);
  out('Góp ý: ô bẫy cho bot trả ok nhưng không lưu', (await req('POST', '/api/feedback', { name: 'Bot', phone: '0912345678', message: 'spam spam', website: 'x' }, FH)).s === 200);
  await sleep(300);
  out('Khách không xem được danh sách góp ý', (await req('GET', '/api/cms/feedback')).s === 401);
  const fb_fl = JSON.parse((await req('GET', '/api/cms/feedback', null, ck3)).b);
  const fit = fb_fl.items[0] || {};
  out('Quản trị thấy góp ý, số điện thoại chuẩn hoá, có 2 ảnh, chưa bật mail', fb_fl.items.length === 1 && fit.phone === '0912345678' && fit.name === 'Lan <b>' && fit.images.length === 2 && fit.mailed === false && fb_fl.mailReady === false && fb_fl.to === 'toidencafe@gmail.com', JSON.stringify(fb_fl).slice(0, 200));
  const fb_img = await req('GET', `/api/cms/feedback/file/${fit.id}/1.png`, null, ck3);
  out('Quản trị xem được ảnh khách gửi', fb_img.s === 200 && fb_img.h['content-type'] === 'image/png');
  out('Đường dẫn ảnh lạ bị chặn', (await req('GET', `/api/cms/feedback/file/${fit.id}/..%2Fdata.json`, null, ck3)).s === 404 && (await req('GET', `/api/cms/feedback/file/${fit.id}/1.png`)).s === 401);
  for (let i = 0; i < 5; i++) await req('POST', '/api/feedback', { name: 'A', phone: '0912345678', message: 'Ngon lắm ' + i }, FH);
  out('Góp ý: giới hạn 5 lần mỗi giờ', (await req('POST', '/api/feedback', { name: 'A', phone: '0912345678', message: 'Lần thứ bảy' }, FH)).s === 429);
  srv3.kill();
  const ok = results.filter(Boolean).length;
  console.log(`\n${ok}/${results.length} mục đạt`);
  process.exit(ok === results.length ? 0 : 1);
})();
