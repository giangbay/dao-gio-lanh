// Kiểm thử trang quản trị Cafe 448 (cms.js):
//  1. Hai kho dữ liệu (SQLite và file JSON) trả cùng kết quả cho cùng thao tác.
//  2. Máy chủ thật: đăng nhập, chống CSRF, bài viết, sản phẩm, người dùng, số liệu, tìm kiếm không dấu,
//     thao tác hàng loạt, tham số /object (kiểm tra giá trị và tác dụng ngay trong game), cấu trúc database.
//  3. Website khi tắt game: blog, ảnh và video tải lên, bài HTML từ trình soạn thảo, lịch trình và kết nối.
//  4. Duyệt bài của đội nội dung và góp ý của khách (/gop-y).
//  5. Chuyển dữ liệu từ bảng cms của phiên bản 1, và từ bảng cms_post của bản 2, sang các bảng mới.
// Chạy: npm run test:cms
'use strict';
const { spawn } = require('child_process'); const http = require('http'); const path = require('path'); const fs = require('fs'); const os = require('os');
const WebSocket = require('ws');
const createCms = require('../cms.js');
const PORT = 4000 + Math.floor(Math.random() * 90), DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-'));
const results = [];
const out = (n, ok, d = '') => { results.push(!!ok); console.log(ok ? 'ĐẠT ' : 'LỖI ', n, ok ? '' : d); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let port = PORT;
function req(method, p, body, headers = {}) { return new Promise(res => { const b = body ? JSON.stringify(body) : null; const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: { ...(b ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) } : {}), ...headers } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res({ s: x.statusCode, h: x.headers, b: d, j: (() => { try { return JSON.parse(d); } catch { return null; } })() })); }); r.on('error', e => res({ s: 0, b: e.message })); if (b) r.write(b); r.end(); }); }
const start = (dir, env = {}) => spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: port, DATA_DIR: dir, ADMIN_KEY: 'khoa-quan-tri-dai-12345', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
async function waitUp() { for (let i = 0; i < 40; i++) { if ((await req('GET', '/api/stats')).s === 200) return true; await sleep(150); } return false; }
function wsJoin(msg) { return new Promise(r => { const ws = new WebSocket(`ws://127.0.0.1:${port}`); const inbox = []; ws.on('message', d => inbox.push(JSON.parse(d))); ws.on('open', () => { ws.send(JSON.stringify(msg)); r({ ws, inbox }); }); }); }

// ---------- 1. Hai kho dữ liệu cho cùng kết quả ----------
function repoParity() {
  let DatabaseSync; try { ({ DatabaseSync } = require('node:sqlite')); } catch { console.log('BỎ QUA so sánh kho: máy không có node:sqlite'); return; }
  const { sqlRepo, memRepo } = createCms._repos;
  const S = sqlRepo(new DatabaseSync(':memory:')), M = memRepo(fs.mkdtempSync(path.join(os.tmpdir(), 'cms-mem-')));
  const posts = [
    ['a1', { title: 'Cà phê đen Tây Sơn', slug: 'ca-phe-den', platform: 'facebook', media: 'article', status: 'published', topic: 'cafe', lang: 'vi', publishAt: '2026-12-15', body: 'Đậm đà buổi sáng', keywords: 'đen, đá' }],
    ['a2', { title: 'DJ set tối thứ bảy', slug: 'dj-set', platform: 'tiktok', media: 'video', status: 'review', topic: 'dj', lang: 'vi', publishAt: '2026-12-20', body: 'Nhạc house', keywords: '' }],
    ['a3', { title: 'Salted coffee recipe', slug: 'salted', platform: 'youtube', media: 'video', status: 'draft', topic: 'cafe', lang: 'en', publishAt: '', body: 'Cà phê muối', keywords: 'coffee' }],
    ['a4', { title: 'Bánh mì Nga', slug: 'banh-mi', platform: 'facebook', media: 'image', status: 'draft', topic: 'nauan', lang: 'vi', publishAt: '2026-12-18', body: 'Hàng xách tay', keywords: '' }],
  ];
  const fill = { seoTitle: '', seoDesc: '', mediaUrl: '', link: '', note: '', author: 'test', created: 1 };
  for (const R of [S, M]) for (const [id, p] of posts) R.put('post', id, { ...fill, ...p });
  const norm = x => (Array.isArray(x) ? x.map(norm) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, norm(x[k])])) : x);
  const same = (name, f) => { const a = JSON.stringify(norm(f(S))), b = JSON.stringify(norm(f(M))); out('Hai kho giống nhau: ' + name, a === b, `\n  sqlite ${a}\n  json   ${b}`); };
  const ids = r => r.rows.map(x => x.id);
  same('tìm không dấu "ca phe"', R => ids(R.query('post', { q: 'ca phe', sort: 'publishAt', dir: 'asc' })));
  same('tìm có dấu "đen"', R => ids(R.query('post', { q: 'đen' })));
  same('lọc + đếm theo nhóm', R => { const q = R.query('post', { where: { status: 'draft' }, facets: ['status', 'platform'] }); return { ids: ids(q).sort(), total: q.total, facets: q.facets }; });
  same('sắp ngày đăng, bài chưa hẹn ngày nằm cuối', R => [ids(R.query('post', { sort: 'publishAt', dir: 'asc' })), ids(R.query('post', { sort: 'publishAt', dir: 'desc' }))]);
  same('phân trang', R => { const q = R.query('post', { sort: 'title', dir: 'asc', per: 2, page: 2 }); return [ids(q), q.total]; });
  same('khoảng ngày', R => ids(R.query('post', { where: { publishAt: { gte: '2026-12-16', lte: '2026-12-31' } }, sort: 'publishAt', dir: 'asc' })));
  same('gom nhóm', R => R.group('post', { by: ['platform'], order: ['platform', 'asc'] }));
  for (const R of [S, M]) { R.remove('post', 'a2'); R.setObjects({ 'game.cafeOpen': false }, 'test'); }
  same('xoá + tham số', R => [R.query('post', {}).total, R.objects()]);
  out('SQLite có FTS5', S.fts === true, S.fts);
  for (const R of [S, M]) R.put('review', 'bai-moi', { decision: 'changes', rev: 2, approvedOn: '', comments: [{ at: 1, user: 'g', rev: 2, kind: 'changes', text: 'Sửa giá' }] });
  same('góp ý duyệt bài lưu dạng JSON', R => { const r = R.get('review', 'bai-moi'); delete r.updated; return r; });

  // Bảng cms_post của bản 2: cột format chứa loại bài. Mở bằng bản mới phải chuyển sang cột media, giữ tìm kiếm.
  const old = new DatabaseSync(':memory:');
  old.exec(`CREATE TABLE cms_post (id TEXT PRIMARY KEY, title TEXT NOT NULL, slug TEXT NOT NULL, lang TEXT NOT NULL DEFAULT 'vi', platform TEXT NOT NULL DEFAULT 'web',
    format TEXT NOT NULL DEFAULT 'article', topic TEXT NOT NULL DEFAULT 'other', status TEXT NOT NULL DEFAULT 'draft', publish_at TEXT, body TEXT NOT NULL DEFAULT '',
    seo_title TEXT NOT NULL DEFAULT '', seo_desc TEXT NOT NULL DEFAULT '', keywords TEXT NOT NULL DEFAULT '', media_url TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, updated INTEGER NOT NULL);
    CREATE INDEX cms_post_platform ON cms_post (platform, format);
    INSERT INTO cms_post (id, title, slug, format, body, created, updated) VALUES ('v1', 'Video pha phin', 'video-pha-phin', 'video', 'Rót nước sôi thật chậm', 1, 1);`);
  const U = sqlRepo(old), up = U.get('post', 'v1');
  out('Nâng cấp bảng bản 2: loại bài sang cột media', up && up.media === 'video' && up.format === 'md' && up.bodyText === 'Rót nước sôi thật chậm', JSON.stringify(up));
  out('Nâng cấp bảng bản 2: vẫn tìm được bài', U.query('post', { q: 'rot nuoc' }).total === 1);
  const MD = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-json-'));
  fs.writeFileSync(path.join(MD, 'cms.json'), JSON.stringify({ post: [{ id: 'j1', title: 'Cũ', format: 'video', body: 'x' }, { id: 'j2', title: 'HTML', format: 'html', body: '<p>Chào <b>bạn</b></p>' }] }));
  const J = memRepo(MD), j1 = J.get('post', 'j1'), j2 = J.get('post', 'j2');
  out('File JSON cũ được đọc theo dạng mới', j1.media === 'video' && j1.format === 'md' && j2.format === 'html' && j2.media === 'article' && j2.bodyText === 'Chào bạn', JSON.stringify([j1, j2]));
}

(async () => {
  repoParity();

  // ---------- 2. Máy chủ thật ----------
  const srv = start(DATA, { ADMIN_USERS: 'giang448', GAME: '1' });
  srv.stderr.on('data', d => process.env.VERBOSE && process.stderr.write(d));
  await waitUp();
  const a = await wsJoin({ t: 'join', mode: 'register', user: 'giang448', pass: 'matkhau-dai-123', name: 'Giang DJ' }); await sleep(600);
  const g = await wsJoin({ t: 'join', name: 'Khach Quen' }); await sleep(500);
  const H = { Origin: `http://127.0.0.1:${port}`, Host: `127.0.0.1:${port}`, 'X-CMS': '1' };

  out('Chưa đăng nhập bị chặn', (await req('GET', '/api/cms/overview')).s === 401);
  out('Thiếu header X-CMS bị chặn', (await req('POST', '/api/cms/login', { user: 'giang448', pass: 'matkhau-dai-123' }, { Origin: H.Origin })).s === 403);
  out('Origin lạ bị chặn', (await req('POST', '/api/cms/login', { user: 'giang448', pass: 'matkhau-dai-123' }, { ...H, Origin: 'http://evil.com' })).s === 403);
  out('Sai mật khẩu', (await req('POST', '/api/cms/login', { user: 'giang448', pass: 'sai' }, H)).s === 401);
  const lg = await req('POST', '/api/cms/login', { user: 'giang448', pass: 'matkhau-dai-123' }, H);
  out('Đăng nhập admin', lg.s === 200, lg.b + ' ' + lg.h['set-cookie']);
  const ck = { Cookie: String(lg.h['set-cookie']).split(';')[0] }, W = { ...H, ...ck };
  out('Đăng nhập bằng khoá', (await req('POST', '/api/cms/login', { key: 'khoa-quan-tri-dai-12345' }, H)).s === 200);
  const me = await req('GET', '/api/cms/me', null, ck); out('/me trả tham số giao diện', me.s === 200 && me.j.ui.pageSize === 20 && me.j.brand.name === 'Cafe 448' && me.j.gameOn === true, me.b);

  // Bài viết
  const p = await req('POST', '/api/cms/posts/save', { title: 'Cà phê muối Cafe 448 <script>', platform: 'web', status: 'published', topic: 'cafe', body: '# Xin chào', publishAt: '2026-12-21', seoTitle: 'x'.repeat(100) }, W);
  const pj = p.j || {}; out('Tạo bài', p.s === 200 && pj.slug === 'ca-phe-muoi-cafe-448-script' && pj.seoTitle.length === 70 && pj.media === 'article' && pj.format === 'md', p.b.slice(0, 160));
  const ed = (await req('POST', '/api/cms/posts/save', { id: pj.id, title: 'Cà phê muối', status: 'review' }, W)).j || {};
  out('Sửa một phần giữ các ô khác', ed.id === pj.id && ed.status === 'review' && ed.body === '# Xin chào' && ed.slug === pj.slug && ed.publishAt === '2026-12-21', JSON.stringify(ed).slice(0, 200));
  const v = await req('POST', '/api/cms/posts/save', { title: 'Cà phê đen Tây Sơn', platform: 'tiktok', media: 'video', status: 'draft', topic: 'cafe', body: 'Video 30 giây', keywords: 'đen đá' }, W);
  out('Tạo bài dạng video', v.s === 200 && v.j.media === 'video');
  const dup = await req('POST', '/api/cms/posts/save', { title: 'Cà phê đen Tây Sơn', platform: 'facebook', status: 'draft' }, W);
  out('Đường dẫn trùng được thêm đuôi', dup.s === 200 && dup.j.slug !== v.j.slug && dup.j.slug.startsWith(v.j.slug), dup.j && dup.j.slug);
  out('Ngày đăng sai bị từ chối', (await req('POST', '/api/cms/posts/save', { title: 'x', publishAt: '21/12/2026' }, W)).s === 400);
  const s1 = (await req('GET', '/api/cms/posts?q=ca%20phe%20den', null, ck)).j;
  out('Tìm không dấu "ca phe den"', s1 && s1.total === 2 && s1.rows.every(r => /đen/.test(r.title)), JSON.stringify(s1));
  const s2 = (await req('GET', '/api/cms/posts?q=' + encodeURIComponent('muối'), null, ck)).j;
  out('Tìm có dấu "muối"', s2 && s2.total === 1 && s2.rows[0].id === pj.id, JSON.stringify(s2));
  const ls = (await req('GET', '/api/cms/posts?status=draft&per=1&sort=title&dir=asc', null, ck)).j;
  out('Danh sách có lọc, phân trang, đếm nhóm', ls && ls.total === 2 && ls.rows.length === 1 && ls.facets.status.review === 1 && ls.facets.status.draft === 2 && ls.facets.media.video === 1 && !('body' in ls.rows[0]) && 'excerpt' in ls.rows[0], JSON.stringify(ls));
  const gp = await req('GET', '/api/cms/posts/get?id=' + pj.id, null, ck); out('Mở một bài có đủ nội dung, bài Markdown kèm bản HTML', gp.s === 200 && gp.j.body === '# Xin chào' && /<h2[^>]*>Xin chào<\/h2>/.test(gp.j.bodyHtml || ''), gp.b.slice(0, 200));
  const bk = await req('POST', '/api/cms/posts/bulk', { ids: [v.j.id, dup.j.id], action: 'set', field: 'status', value: 'scheduled' }, W);
  out('Đổi trạng thái hàng loạt', bk.s === 200 && bk.j.changed === 2, bk.b);
  out('Thao tác hàng loạt sai bị chặn', (await req('POST', '/api/cms/posts/bulk', { ids: [v.j.id], action: 'set', field: 'title', value: 'x' }, W)).s === 400);
  const s3 = (await req('GET', '/api/cms/posts?q=den&status=scheduled', null, ck)).j; out('Chỉ mục tìm kiếm cập nhật sau khi sửa', s3 && s3.total === 2, JSON.stringify(s3));
  const bd = await req('POST', '/api/cms/posts/bulk', { ids: [dup.j.id], action: 'delete' }, W);
  out('Xoá hàng loạt', bd.j?.changed === 1 && (await req('GET', '/api/cms/posts?q=den', null, ck)).j.total === 1);

  // Sản phẩm, số liệu
  const pr = await req('POST', '/api/cms/products/save', { name: 'Kẹo Alenka', price: 85000, stock: 20, gamePrice: 5, category: 'Kẹo' }, W); out('Tạo sản phẩm', pr.s === 200, pr.b.slice(0, 120));
  await req('POST', '/api/cms/products/save', { name: 'Bánh mì đen Borodinsky', price: 60000, stock: 2, category: 'Bánh' }, W);
  out('Giá âm bị từ chối', (await req('POST', '/api/cms/products/save', { name: 'x', price: -1 }, W)).s === 400);
  const low = (await req('GET', '/api/cms/products?low=1', null, ck)).j; out('Lọc sản phẩm sắp hết', low && low.total === 1 && low.rows[0].stock === 2, JSON.stringify(low));
  out('Nhập số liệu', (await req('POST', '/api/cms/metrics/save', { week: '2026-12-14', platform: 'tiktok', views: 1200, clicks: 30 }, W)).s === 200);
  await req('POST', '/api/cms/metrics/save', { week: '2026-12-21', platform: 'tiktok', views: 2500, clicks: 70 }, W);
  await req('POST', '/api/cms/metrics/save', { week: '2026-12-21', platform: 'facebook', views: 500, clicks: 9 }, W);
  out('Số liệu cùng tuần + kênh ghi đè', (await req('POST', '/api/cms/metrics/save', { week: '2026-12-14', platform: 'tiktok', views: 1300 }, W)).s === 200 && (await req('GET', '/api/cms/metrics', null, ck)).j.total === 3);
  const ov = (await req('GET', '/api/cms/overview', null, ck)).j || {};
  out('Tổng quan', ov.series?.length === 2 && ov.series[1].views === 3000 && ov.products?.active?.n === 2 && ov.lowStock?.length === 1 && Array.isArray(ov.heat?.days) && ov.heat.from < ov.week.from && ov.goals?.articles?.target === 7 && ov.activity?.length > 0, JSON.stringify(ov).slice(0, 400));

  // Người dùng
  const us = (await req('GET', '/api/cms/users?q=khach', null, ck)).j || {};
  out('Tìm người dùng', us.total === 1 && us.rows[0].online === true, JSON.stringify(us).slice(0, 200));
  const su = await req('POST', '/api/cms/users/save', { token: us.rows[0].token, role: 'vip', title: 'Khách quen', gold: 500 }, W); out('Sửa hồ sơ', su.s === 200 && su.j.role === 'vip');
  out('Đếm theo vai trò', (await req('GET', '/api/cms/users?role=vip', null, ck)).j.facets.role.vip === 1);
  await sleep(200); out('Người chơi nhận thông báo', g.inbox.some(m => m.t === 'chat' && /Hồ sơ của bạn/.test(m.text)) && g.inbox.some(m => m.t === 'inv' && m.gold === 500));
  a.ws.send(JSON.stringify({ t: 'chat', text: '/hoso Khach Quen' })); await sleep(500); // chat cách nhau tối thiểu 400 ms
  a.ws.send(JSON.stringify({ t: 'chat', text: '/thich Khach Quen' })); await sleep(500);
  a.ws.send(JSON.stringify({ t: 'chat', text: '/thich Khach Quen' })); await sleep(600);
  const sysText = a.inbox.filter(m => m.t === 'chat' && m.k === 'sys').map(m => m.text).join('\n');
  out('Lệnh /hoso hiện danh hiệu và vai trò', /Khách quen · ⭐ Khách VIP/.test(sysText), sysText);
  out('Lệnh /thich chỉ tính một lần mỗi người', /đã thả tim cho Khach Quen\./.test(sysText) && /đã thả tim cho Khach Quen rồi/.test(sysText), sysText);

  // Tham số /object
  const ob = (await req('GET', '/api/cms/objects', null, ck)).j || {};
  out('Đọc tham số', Array.isArray(ob.groups) && ob.groups.length >= 4 && ob.values['game.cafeMaxQty'] === 6 && ob.defaults['ui.pageSize'] === 20, JSON.stringify(ob).slice(0, 200));
  const bad = await req('POST', '/api/cms/objects/save', { values: { 'game.cafeMaxQty': 99, 'brand.accent': 'red;}', 'ui.easing': 'eval' } }, W);
  out('Tham số sai bị từ chối, chỉ rõ ô sai', bad.s === 400 && Object.keys(bad.j.errors || {}).length === 3 && (await req('GET', '/api/cms/objects', null, ck)).j.values['game.cafeMaxQty'] === 6, bad.b);
  const ok = await req('POST', '/api/cms/objects/save', { values: { 'game.cafeOpen': false, 'game.startGold': 50, 'game.welcome': 'Chào mừng đến Đảo Gió Lành', 'brand.accent': '#3A7BD5', 'ui.pageSize': 50, 'khong.co': 1 } }, W);
  out('Lưu tham số', ok.s === 200 && ok.j.changed.length === 5 && ok.j.values['brand.accent'] === '#3a7bd5' && ok.j.meta['game.cafeOpen'].by, ok.b.slice(0, 300));
  out('Lưu lại cùng giá trị không ghi gì', (await req('POST', '/api/cms/objects/save', { values: { 'game.startGold': 50 } }, W)).j.changed.length === 0);
  out('Cỡ trang mặc định theo tham số', (await req('GET', '/api/cms/products', null, ck)).j.per === 50);
  const n = await wsJoin({ t: 'join', name: 'Nguoi Moi' }); await sleep(600);
  const wl = n.inbox.find(m => m.t === 'welcome');
  out('Người chơi mới nhận vàng khởi đầu mới', wl && (wl.gold === 50 || (n.inbox.find(m => m.t === 'inv') || {}).gold === 50), JSON.stringify(wl || {}).slice(0, 200));
  out('Lời chào hiện cho người chơi', n.inbox.some(m => m.t === 'chat' && m.text === '📢 Chào mừng đến Đảo Gió Lành'));
  out('Quán đóng: game báo cho client', wl && wl.cafe && wl.cafe.open === false);
  n.ws.send(JSON.stringify({ t: 'order', cat: 0, i: 0 })); await sleep(400);
  out('Quán đóng: gọi món qua điện thoại bị từ chối', n.inbox.some(m => m.t === 'sms' && /tạm nghỉ/.test(m.m.t)), JSON.stringify(n.inbox.filter(m => m.t === 'sms')));
  const site = (await req('GET', '/api/public/site')).j || {};
  out('API công khai thông tin quán', site.name === 'Cafe 448' && site.accent === '#3a7bd5' && !('cafeOpen' in site), JSON.stringify(site));
  out('Ghi tham số cần đăng nhập', (await req('POST', '/api/cms/objects/save', { values: { 'game.cafeOpen': true } }, H)).s === 401);

  // Cấu trúc database
  const sc = (await req('GET', '/api/cms/schema', null, ck)).j || {};
  const tb = Object.fromEntries((sc.tables || []).map(t => [t.name, t]));
  out('Cấu trúc database', /SQLite/.test(sc.engine) && sc.fts === true && tb.cms_post?.rows === 2 && tb.cms_post.indexes.length >= 4 && tb.cms_metric?.withoutRowid && tb.cms_review?.withoutRowid && sc.views.length === 2 && sc.triggers.length === 3, JSON.stringify(sc).slice(0, 300));
  const act = (await req('GET', '/api/cms/activity', null, ck)).j || [];
  out('Nhật ký thao tác', act.length >= 8 && act.some(x => x.action === 'objects') && act.some(x => x.action === 'bulk'), JSON.stringify(act.slice(0, 3)));

  // Trang, công khai, an toàn
  const pub = (await req('GET', '/api/public/products')).j || []; out('API công khai sản phẩm', pub.length === 2 && !('stock' in pub[0]));
  const pp = await req('GET', '/api/public/profile?name=khach%20quen'); out('Hồ sơ công khai', pp.s === 200, pp.b.slice(0, 150));
  const ban = await req('POST', '/api/cms/users/save', { token: us.rows[0].token, banned: true }, W); await sleep(600);
  out('Khoá người chơi đá ra khỏi game', ban.s === 200 && g.ws.readyState !== 1);
  out('Chặn nội dung quá lớn', (await req('POST', '/api/cms/posts/save', { title: 'a', body: 'x'.repeat(700000) }, W)).s === 413);
  const pg = await req('GET', '/quan-tri'); out('Trang /quan-tri', pg.s === 200 && /Cafe 448/.test(pg.b) && /quan-tri\.js/.test(pg.b));
  for (const u of ['/quan-tri/object', '/object']) { const r = await req('GET', u); out('Trang ' + u, r.s === 200 && /quan-tri-object\.js/.test(r.b) && /default-src/.test(r.h['content-security-policy'] || '')); }
  out('robots.txt chặn /object', /Disallow: \/object/.test((await req('GET', '/robots.txt')).b));
  out('Game vẫn chặn POST tĩnh', (await req('POST', '/index.html')).s === 405);
  // Website quán ở trang chủ, game ở /dao-gio-lanh
  const home = await req('GET', '/');
  out('Trang chủ là website Cafe 448 có menu thật', home.s === 200 && /<h1>Cafe 448<\/h1>/.test(home.b) && /Cà phê muối/.test(home.b) && /35k/.test(home.b) && !/<!--MENU-->/.test(home.b));
  out('Trang chủ có dữ liệu quán cho Google', /"@type":"CafeOrCoffeeShop"/.test(home.b) && /tel:0348211711/.test(home.b));
  const gpg = await req('GET', '/dao-gio-lanh'); out('Game ở /dao-gio-lanh', gpg.s === 200 && /id="login"/.test(gpg.b));
  out('/dao-gio-lanh/ chuyển về /dao-gio-lanh', (await req('GET', '/dao-gio-lanh/')).h.location === '/dao-gio-lanh');
  const lo = await req('POST', '/api/cms/logout', {}, W); out('Đăng xuất', lo.s === 200 && (await req('GET', '/api/cms/me', null, ck)).s === 401);
  for (const c of [a, n]) c.ws.close();
  srv.kill('SIGTERM'); await sleep(600);

  // Khởi động lại: dữ liệu và tham số còn nguyên
  const srv2 = start(DATA, { GAME: '1' }); await waitUp();
  const ck2 = { Cookie: String((await req('POST', '/api/cms/login', { key: 'khoa-quan-tri-dai-12345' }, H)).h['set-cookie']).split(';')[0] };
  const posts = (await req('GET', '/api/cms/posts?sort=title&dir=asc', null, ck2)).j || {};
  const kept = (posts.rows || []).find(r => r.id === pj.id);
  out('Dữ liệu còn sau khởi động lại', posts.total === 2 && kept && kept.title === 'Cà phê muối' && kept.publishAt === '2026-12-21' && kept.topic === 'cafe', JSON.stringify(posts).slice(0, 300));
  const n2 = await wsJoin({ t: 'join', name: 'Khach Sau' }); await sleep(600);
  out('Tham số game còn sau khởi động lại', n2.inbox.find(m => m.t === 'welcome')?.cafe?.open === false);
  n2.ws.close(); srv2.kill(); await sleep(400);

  // ---------- 3. Game tắt: website React (site/) ở trang chủ và /blog, không nhận kết nối game ----------
  const srvW = start(DATA); await waitUp();
  const ckW = { Cookie: String((await req('POST', '/api/cms/login', { key: 'khoa-quan-tri-dai-12345' }, H)).h['set-cookie']).split(';')[0] }, WW = { ...H, ...ckW };
  const h2 = await req('GET', '/');
  out('Game tắt: trang chủ là website React', h2.s === 200 && /<h1>Cafe 448<\/h1>/.test(h2.b) && /id="page-data"/.test(h2.b) && /35k/.test(h2.b) && !/Đảo Gió Lành/.test(h2.b));
  out('Game tắt: /dao-gio-lanh chuyển về trang chủ', (await req('GET', '/dao-gio-lanh')).h.location === '/');
  const wsOff = await new Promise(res => { const w = new WebSocket(`ws://127.0.0.1:${port}`); w.on('open', () => { w.close(); res(false); }); w.on('error', () => res(true)); w.on('unexpected-response', () => res(true)); });
  out('Game tắt: không nhận kết nối WebSocket', wsOff);
  const bl = await req('GET', '/blog'); out('Trang /blog có danh sách bài', bl.s === 200 && /href="\/blog\/[a-z0-9-]+"/.test(bl.b));
  const slug = (bl.b.match(/href="\/blog\/([a-z0-9-]+)"/) || [])[1];
  const art = await req('GET', '/blog/' + slug); out('Bài viết có HTML đầy đủ và dữ liệu cho Google', art.s === 200 && /"@type":"BlogPosting"/.test(art.b) && /<link rel="canonical" href="https:\/\/cafe448\.com\/blog\//.test(art.b));
  out('Bài không có trả 404', (await req('GET', '/blog/khong-co-bai-nay')).s === 404);
  const sm = await req('GET', '/sitemap.xml'); out('Sitemap có các bài blog', sm.s === 200 && sm.b.includes('/blog/' + slug));
  const css = (h2.b.match(/href="(\/assets\/[^"]+\.css)"/) || [])[1];
  const cr = css ? await req('GET', css) : { h: {} }; out('File assets lưu bộ nhớ đệm lâu', /immutable/.test(cr.h['cache-control'] || ''));
  const qt = await req('GET', '/quan-tri'); out('Trang /quan-tri vẫn mở, có trình soạn thảo', qt.s === 200 && /Cafe 448/.test(qt.b) && /\/admin\/editor\.js/.test(qt.b));
  // Tải ảnh, video; bài viết HTML từ trình soạn thảo lên /blog
  const raw = (method, p2, buf, headers = {}) => new Promise(res => { const r = http.request({ host: '127.0.0.1', port, path: p2, method, headers: { ...(buf ? { 'Content-Length': buf.length } : {}), ...headers } }, x => { const c = []; x.on('data', d => c.push(d)); x.on('end', () => res({ s: x.statusCode, h: x.headers, b: Buffer.concat(c) })); }); r.on('error', e => res({ s: 0, b: Buffer.from(e.message) })); if (buf) r.write(buf); r.end(); });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const up = await raw('POST', '/api/cms/upload', png, { ...WW, 'Content-Type': 'image/png' }); const upj = JSON.parse(up.b.toString() || '{}');
  out('Tải ảnh lên', up.s === 200 && /^\/uploads\/\d{4}-\d{2}\/[0-9a-f]{20}\.png$/.test(upj.url || ''), up.b.toString().slice(0, 120));
  out('Chặn file giả làm ảnh', (await raw('POST', '/api/cms/upload', Buffer.from('<script>alert(1)</script>xxxxxxxx'), { ...WW, 'Content-Type': 'image/png' })).s === 415);
  out('Tải lên cần đăng nhập', (await raw('POST', '/api/cms/upload', png, { ...H, 'Content-Type': 'image/png' })).s === 401);
  const img = await raw('GET', upj.url); out('Ảnh tải lên xem được, lưu cache lâu', img.s === 200 && img.h['content-type'] === 'image/png' && /immutable/.test(img.h['cache-control'] || ''));
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(200, 1)]);
  const vj = JSON.parse((await raw('POST', '/api/cms/upload', mp4, { ...WW, 'Content-Type': 'video/mp4' })).b.toString() || '{}');
  const rg = await raw('GET', vj.url || '/uploads/x', null, { Range: 'bytes=0-9' }); out('Video tua được (Range)', rg.s === 206 && rg.b.length === 10 && /^bytes 0-9\//.test(rg.h['content-range'] || ''));
  out('Thư viện ảnh liệt kê file', ((await req('GET', '/api/cms/media', null, ckW)).j || []).length === 2);
  out('Nhật ký ghi lần tải lên', ((await req('GET', '/api/cms/activity', null, ckW)).j || []).filter(x => x.action === 'upload').length === 2);
  const hp = await req('POST', '/api/cms/posts/save', { title: 'Trà đào cam sả ở Tây Sơn', format: 'html', status: 'published', platform: 'web', topic: 'drink', publishAt: '2026-01-01', mediaUrl: upj.url,
    body: `<h2>Vì sao</h2><p onclick="x()">Ngon <strong>thật</strong><script>alert(1)</script></p><img src="${upj.url}" alt="ly trà"><img src="javascript:alert(1)"><div data-youtube-video=""><iframe src="https://www.youtube.com/embed/abc123"></iframe></div><iframe src="https://evil.example/x"></iframe>` }, WW);
  const hj = hp.j || {};
  out('Bài HTML được lọc an toàn', hp.s === 200 && !/script|onclick|javascript:|evil\.example/.test(hj.body) && /youtube-nocookie\.com\/embed\/abc123/.test(hj.body) && hj.body.includes(upj.url), hj.body && hj.body.slice(0, 200));
  out('Bài HTML: đoạn trích và tìm kiếm dùng chữ, không dùng thẻ', /Ngon thật/.test(hj.bodyText) && !/</.test(hj.bodyText)
    && (await req('GET', '/api/cms/posts?q=ngon%20that', null, ckW)).j.total === 1 && (await req('GET', '/api/cms/posts?q=strong', null, ckW)).j.total === 0, hj.bodyText);
  await sleep(100);
  const pg2 = await req('GET', '/blog/' + hj.slug);
  out('Bài đăng ở /quan-tri có trang /blog riêng', pg2.s === 200 && /<h1>Trà đào cam sả ở Tây Sơn<\/h1>/.test(pg2.b) && /"@type":"BlogPosting"/.test(pg2.b) && pg2.b.includes(upj.url), pg2.s);
  out('Bài mới vào danh sách blog và sitemap', (await req('GET', '/blog')).b.includes('/blog/' + hj.slug) && (await req('GET', '/sitemap.xml')).b.includes('/blog/' + hj.slug));
  const ops = await req('GET', '/api/cms/ops', null, ckW); const oj = ops.j || {};
  out('Mục Lịch trình & kết nối có dữ liệu', ops.s === 200 && Array.isArray(oj.plan) && Array.isArray(oj.connections) && oj.site && oj.site.ok && oj.posts.published >= 4);
  out('Game tắt: ẩn mục người chơi', (await req('GET', '/api/cms/users', null, ckW)).s === 404 && (await req('GET', '/api/cms/me', null, ckW)).j.gameOn === false);
  const ovW = (await req('GET', '/api/cms/overview', null, ckW)).j || {};
  out('Game tắt: tổng quan không có doanh thu game', ovW.gameOn === false && ovW.sales === null && ovW.blog && ovW.blog.cms >= 1, JSON.stringify({ gameOn: ovW.gameOn, sales: ovW.sales, blog: ovW.blog }).slice(0, 200));
  srvW.kill(); await sleep(400);

  // ---------- 4. Duyệt bài của đội nội dung; góp ý của khách ----------
  const POSTS = path.join(DATA, 'posts-test.json');
  const mk = (s, extra) => ({ slug: s, title: 'Bài ' + s, description: 'Mô tả ' + s, date: '2026-01-05', tag: 'Đồ uống', keywords: '', image: '', cover: '', minutes: 1, html: '<p>Nội dung</p><script>alert(1)</script>', source: 'repo', status: '', rev: 1, ...extra });
  const vnDay = d => new Date(Date.now() + 7 * 3600e3 + d * 864e5).toISOString().slice(0, 10);
  fs.writeFileSync(POSTS, JSON.stringify([mk('bai-cu'), mk('cho-duyet', { status: 'review', date: '2099-01-10' }), mk('da-len-lich', { status: 'scheduled', date: vnDay(3) }),
    mk('tu-dang', { status: 'review', date: '2000-01-10' }), mk('qua-ngay-can-sua', { status: 'review', date: '2000-01-11' })]));
  const TOKEN = 'a'.repeat(40), HASH = require('crypto').createHash('sha256').update(TOKEN).digest('hex');
  const srvR = start(DATA, { SSR_POSTS: POSTS, REVIEW_TOKEN_SHA256: HASH }); await waitUp();
  const ckR = { Cookie: String((await req('POST', '/api/cms/login', { key: 'khoa-quan-tri-dai-12345' }, H)).h['set-cookie']).split(';')[0] }, HR = { ...H, ...ckR };
  out('Bài chưa duyệt chưa đến ngày không lên web', (await req('GET', '/blog/cho-duyet')).s === 404 && (await req('GET', '/blog/da-len-lich')).s === 404 && (await req('GET', '/blog/bai-cu')).s === 200);
  out('Đến ngày mà chưa duyệt: bài tự đăng', (await req('GET', '/blog/tu-dang')).s === 200);
  const rl = (await req('GET', '/api/cms/review', null, ckR)).j || [];
  const stOf = s => (rl.find(x => x.slug === s) || {}).state;
  out('Trang quản trị thấy bài của đội và trạng thái', rl.length === 5 && stOf('bai-cu') === 'published' && stOf('cho-duyet') === 'pending' && stOf('tu-dang') === 'auto' && !/script/.test(rl.find(x => x.slug === 'cho-duyet').html), JSON.stringify(rl.map(x => x.state)));
  out('Yêu cầu sửa phải có góp ý', (await req('POST', '/api/cms/review/decide', { slug: 'cho-duyet', action: 'changes', text: '' }, HR)).s === 400);
  out('Bài không có thì báo 404', (await req('POST', '/api/cms/review/decide', { slug: 'khong-co', action: 'approve' }, HR)).s === 404);
  const ch = (await req('POST', '/api/cms/review/decide', { slug: 'cho-duyet', action: 'changes', text: 'Thêm giá trà gừng' }, HR)).j || {};
  out('Yêu cầu sửa: bài chờ đội sửa', ch.state === 'changes', JSON.stringify(ch).slice(0, 200));
  await req('POST', '/api/cms/review/decide', { slug: 'qua-ngay-can-sua', action: 'changes', text: 'Sửa giá' }, HR);
  out('Có yêu cầu sửa thì không tự đăng', (await req('GET', '/blog/qua-ngay-can-sua')).s === 404);
  const at = (await req('POST', '/api/cms/review/decide', { slug: 'tu-dang', action: 'approve', text: '' }, HR)).j || {};
  out('Duyệt bài đã tự đăng: vẫn giữ trên web', at.live === true && (await req('GET', '/blog/tu-dang')).s === 200, JSON.stringify(at).slice(0, 160));
  out('Khoá sai không đọc được góp ý', (await req('GET', '/api/review/feed?t=' + 'b'.repeat(40))).s === 403);
  const feed = JSON.parse((await req('GET', '/doi-noi-dung/duyet.json?t=' + TOKEN)).b);
  const fi = feed.posts.find(x => x.slug === 'cho-duyet');
  out('Đội đọc được góp ý bằng khoá', fi && fi.state === 'changes' && fi.comments[0].text === 'Thêm giá trà gừng' && !('html' in fi));
  const ap = (await req('POST', '/api/cms/review/decide', { slug: 'da-len-lich', action: 'approve', text: '' }, HR)).j || {};
  out('Duyệt: bài lên web sớm nhất 7 ngày sau ngày duyệt', ap.state === 'scheduled' && ap.live === false && (await req('GET', '/blog/da-len-lich')).s === 404, JSON.stringify(ap).slice(0, 200));
  const ov3 = (await req('GET', '/api/cms/overview', null, ckR)).j || {};
  out('Tổng quan có bài chờ duyệt và sắp đăng', ov3.blog.pending.length === 0 && ov3.blog.working.length === 2 && ov3.blog.upcoming.some(x => x.slug === 'da-len-lich'), JSON.stringify(ov3.blog).slice(0, 200));
  out('Nhật ký ghi quyết định duyệt', ((await req('GET', '/api/cms/activity', null, ckR)).j || []).filter(x => x.kind === 'review').length === 4);
  const rsv = (await req('POST', '/api/cms/posts/save', { title: 'Bài cũ', slug: 'bai-cu' }, HR)).j || {};
  out('Đường dẫn trùng bài của đội được thêm đuôi', rsv.slug && rsv.slug !== 'bai-cu' && rsv.slug.startsWith('bai-cu-'), rsv.slug);
  // Góp ý của khách (/gop-y): trang có form, kiểm tra dữ liệu, ảnh, ô bẫy, giới hạn, trang quản trị đọc được
  const gyp = await req('GET', '/gop-y');
  out('Trang góp ý có form', gyp.s === 200 && /Góp ý cho Cafe 448/.test(gyp.b) && /noindex/.test(gyp.b));
  out('Nút trên đầu trang là Góp ý', /href="\/gop-y"[^>]*>.*?Góp ý/s.test((await req('GET', '/')).b));
  const FH = { Origin: H.Origin, Host: H.Host, 'X-Feedback': '1' };
  const fbPng = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a2b7b3d40000000049454e44ae426082', 'hex').toString('base64');
  out('Góp ý: thiếu Origin bị chặn', (await req('POST', '/api/feedback', { name: 'A', phone: '0912345678', message: 'Ngon lắm' }, { 'X-Feedback': '1' })).s === 403);
  const fbBad = await req('POST', '/api/feedback', { name: '', phone: '123', message: '' }, FH);
  out('Góp ý: báo lỗi từng ô', fbBad.s === 400 && fbBad.j.errors.name && fbBad.j.errors.phone && fbBad.j.errors.message);
  out('Góp ý: ảnh giả bị chặn', (await req('POST', '/api/feedback', { name: 'A', phone: '0912345678', message: 'Ngon lắm', images: ['data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64')] }, FH)).s === 400);
  out('Góp ý: quá 2 ảnh bị chặn', (await req('POST', '/api/feedback', { name: 'A', phone: '0912345678', message: 'Ngon lắm', images: [fbPng, fbPng, fbPng] }, FH)).s === 400);
  const fbOk = await req('POST', '/api/feedback', { name: 'Lan <b>', phone: '+84 912 345 678', message: 'Trà đào ngon, đèn ban công hơi tối', images: [fbPng, fbPng] }, FH);
  out('Góp ý hợp lệ được nhận', fbOk.s === 200, fbOk.b);
  out('Góp ý: ô bẫy cho bot trả ok nhưng không lưu', (await req('POST', '/api/feedback', { name: 'Bot', phone: '0912345678', message: 'spam spam', website: 'x' }, FH)).s === 200);
  await sleep(300);
  out('Khách không xem được danh sách góp ý', (await req('GET', '/api/cms/feedback')).s === 401);
  const fbl = (await req('GET', '/api/cms/feedback', null, ckR)).j || { items: [] };
  const fit = fbl.items[0] || {};
  out('Quản trị thấy góp ý, số điện thoại chuẩn hoá, có 2 ảnh, chưa bật mail', fbl.items.length === 1 && fit.phone === '0912345678' && fit.name === 'Lan <b>' && fit.images.length === 2 && fit.mailed === false && fbl.mailReady === false && fbl.to === 'toidencafe@gmail.com', JSON.stringify(fbl).slice(0, 200));
  const fbImg = await req('GET', `/api/cms/feedback/file/${fit.id}/1.png`, null, ckR);
  out('Quản trị xem được ảnh khách gửi', fbImg.s === 200 && fbImg.h['content-type'] === 'image/png');
  out('Đường dẫn ảnh lạ bị chặn', (await req('GET', `/api/cms/feedback/file/${fit.id}/..%2Fdata.json`, null, ckR)).s === 404 && (await req('GET', `/api/cms/feedback/file/${fit.id}/1.png`)).s === 401);
  out('Đánh dấu đã đọc', (await req('POST', '/api/cms/feedback/read', { id: fit.id }, HR)).s === 200 && (await req('GET', '/api/cms/feedback', null, ckR)).j.items[0].read === true);
  for (let i = 0; i < 5; i++) await req('POST', '/api/feedback', { name: 'A', phone: '0912345678', message: 'Ngon lắm ' + i }, FH);
  out('Góp ý: giới hạn 5 lần mỗi giờ', (await req('POST', '/api/feedback', { name: 'A', phone: '0912345678', message: 'Lần thứ bảy' }, FH)).s === 429);
  srvR.kill(); await sleep(400);

  // ---------- 5. Chuyển dữ liệu từ phiên bản 1 ----------
  try {
    const { DatabaseSync } = require('node:sqlite');
    const D1 = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-v1-'));
    const db = new DatabaseSync(path.join(D1, 'game.db'));
    db.exec('CREATE TABLE cms (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (kind, id))');
    const ins = db.prepare('INSERT INTO cms VALUES (?, ?, ?, ?)');
    ins.run('post', 'p1', JSON.stringify({ title: 'Bài cũ về đàn bầu', platform: 'facebook', status: 'published', topic: 'nhac', body: 'Nội dung cũ', publishAt: '2026-12-10', slug: 'bai-cu' }), 1765000000000);
    ins.run('product', 'k1', JSON.stringify({ name: 'Socola Nga', price: 120000, stock: 5 }), 1765000000000);
    ins.run('metric', '2026-12-07_facebook', JSON.stringify({ week: '2026-12-07', platform: 'facebook', views: 900 }), 1765000000000);
    ins.run('post', 'h1', JSON.stringify({ title: 'Bài viết bằng trình soạn thảo', format: 'html', body: '<p>Đàn <em>tranh</em></p>', status: 'draft' }), 1765000000000);
    ins.run('review', 'bai-doi', JSON.stringify({ slug: 'bai-doi', decision: 'approved', rev: 1, approvedOn: '2026-12-20', comments: [{ at: 1, user: 'giang', rev: 1, kind: 'approve', text: '' }] }), 1765000000000);
    ins.run('post', 'hong', '{không phải json', 1);
    db.close();
    port = PORT + 100;
    const srv3 = start(D1); let log = ''; srv3.stdout.on('data', d => log += d); await waitUp();
    out('Chuyển dữ liệu phiên bản 1', /Đã chuyển 5 mục/.test(log), log.split('\n').filter(l => /chuyển|Chuyển/.test(l)).join(' | '));
    const ck3 = { Cookie: String((await req('POST', '/api/cms/login', { key: 'khoa-quan-tri-dai-12345' }, H)).h['set-cookie']).split(';')[0] };
    const old = (await req('GET', '/api/cms/posts?q=dan%20bau', null, ck3)).j || {};
    out('Bài cũ tìm được sau khi chuyển', old.total === 1 && old.rows[0].id === 'p1' && old.rows[0].updated === 1765000000000, JSON.stringify(old));
    const h1 = (await req('GET', '/api/cms/posts/get?id=h1', null, ck3)).j || {};
    out('Bài HTML bản 1 giữ cách viết, tìm được theo chữ', h1.format === 'html' && h1.media === 'article' && h1.bodyText === 'Đàn tranh' && (await req('GET', '/api/cms/posts?q=dan%20tranh', null, ck3)).j.total === 1, JSON.stringify(h1).slice(0, 200));
    const sc3 = (await req('GET', '/api/cms/schema', null, ck3)).j || {};
    out('Bảng cũ được giữ làm bản sao', sc3.tables?.some(t => t.name === 'cms_v1_backup' && t.rows === 6) && sc3.tables?.some(t => t.name === 'cms_review' && t.rows === 1), JSON.stringify((sc3.tables || []).map(t => t.name)));
    srv3.kill(); await sleep(300);
  } catch (e) { out('Chuyển dữ liệu phiên bản 1', false, e.stack); }

  const ok2 = results.filter(Boolean).length;
  console.log(`\n${ok2}/${results.length} mục đạt`);
  process.exit(ok2 === results.length ? 0 : 1);
})();
