// Trang quản trị Cafe 448 (/quan-tri): bài viết (trình soạn thảo, ảnh, video), sản phẩm, số liệu mạng xã hội,
// lịch trình và kết nối; người dùng (hồ sơ trong game) chỉ hiện khi bật game (GAME=1).
// server.js gọi createCms(ctx) một lần rồi chuyển mọi yêu cầu /api/cms/* và /api/public/* sang handle().
//
// Bảo mật:
// - Chỉ tài khoản có tên trong ADMIN_USERS (đăng nhập bằng mật khẩu game) hoặc người có ADMIN_KEY mới vào được.
// - Phiên quản trị là cookie dgl_admin ngẫu nhiên 256 bit, HttpOnly, SameSite=Strict, hết hạn sau 12 giờ.
// - Mọi yêu cầu ghi (POST) phải cùng nguồn (Origin/Host) và có header X-CMS: 1, chống giả mạo yêu cầu (CSRF).
// - Đăng nhập sai bị khoá theo IP chung với đăng nhập game và trang /admin.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const KINDS = ['post', 'product', 'metric', 'review'];
const MAX_BODY = 640 * 1024;
const content = require('./content.js');
// Tải ảnh, video lên bài viết: lưu trong DATA_DIR/uploads/<năm-tháng>/, phục vụ ở /uploads/...
const UPLOAD_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'video/mp4': 'mp4', 'video/webm': 'webm' };
const UPLOAD_MAX = { image: 10 * 1024 * 1024, video: 80 * 1024 * 1024 };
// Nhận diện loại file theo vài byte đầu, không tin tên hay Content-Type trình duyệt gửi
function sniff(b) {
  if (b.length < 12) return '';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.slice(0, 4).toString('latin1') === 'GIF8') return 'image/gif';
  if (b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (b.slice(4, 8).toString('latin1') === 'ftyp') { const brand = b.slice(8, 12).toString('latin1'); return /^avi[fs]$/.test(brand) ? 'image/avif' : 'video/mp4'; }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'video/webm';
  return '';
}
const SESSION_MS = 12 * 3600 * 1000;
const PLATFORMS = ['web', 'facebook', 'tiktok', 'youtube', 'x'];
const POST_STATUS = ['idea', 'draft', 'review', 'scheduled', 'published'];
const PRODUCT_STATUS = ['active', 'hidden', 'soldout'];
const ROLES = ['player', 'vip', 'staff', 'dj'];
const TOPICS = ['cafe', 'drink', 'menu', 'space', 'event', 'cooking', 'life', 'other'];

// Làm sạch dữ liệu nhập: cắt độ dài, bỏ ký tự điều khiển. Nội dung bài viết lưu dạng văn bản thô (Markdown),
// khi hiển thị trên web phải escape, không bao giờ chèn thẳng làm HTML.
const CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g;
const str = (v, max) => (typeof v === 'string' ? v.replace(CTRL, '').trim().slice(0, max) : '');
const int = (v, min, max) => { const n = Math.round(Number(v)); return Math.min(max, Math.max(min, Number.isFinite(n) ? n : 0)); }; // thiếu hoặc sai = 0
const oneOf = (v, list, def) => (list.includes(v) ? v : def);
const slugify = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
const isUrl = s => { try { const u = new URL(s); return u.protocol === 'https:' || u.protocol === 'http:'; } catch { return false; } };
const newId = () => crypto.randomBytes(8).toString('hex');

function cleanPost(b, old) {
  const title = str(b.title, 200);
  if (!title) return { error: 'Bài viết cần có tiêu đề.' };
  const publishAt = str(b.publishAt, 10);
  const format = b.format === 'html' ? 'html' : 'md';
  const cover = str(b.mediaUrl, 500);
  return { value: {
    title,
    slug: slugify(str(b.slug, 120) || title) || newId(),
    lang: oneOf(b.lang, ['vi', 'en'], 'vi'),
    platform: oneOf(b.platform, PLATFORMS, 'web'),
    topic: oneOf(b.topic, TOPICS, 'other'),
    status: oneOf(b.status, POST_STATUS, 'draft'),
    publishAt: isDate(publishAt) ? publishAt : '',
    format,
    body: format === 'html' ? content.clean(typeof b.body === 'string' ? b.body.slice(0, 400000) : '') : str(b.body, 60000),
    seoTitle: str(b.seoTitle, 70),
    seoDesc: str(b.seoDesc, 170),
    keywords: str(b.keywords, 300),
    mediaUrl: content.isLocalMedia(cover) || (isUrl(cover) && cover.startsWith('https://')) ? cover : '', // ảnh bìa
    created: old ? old.created : Date.now(),
  } };
}
function cleanProduct(b, old) {
  const name = str(b.name, 120);
  if (!name) return { error: 'Sản phẩm cần có tên.' };
  return { value: {
    name,
    category: str(b.category, 60) || 'Hàng Nga',
    price: int(b.price, 0, 1e10), // VND
    stock: int(b.stock, 0, 1e6),
    status: oneOf(b.status, PRODUCT_STATUS, 'active'),
    description: str(b.description, 4000),
    imageUrl: isUrl(str(b.imageUrl, 500)) ? str(b.imageUrl, 500) : '',
    gamePrice: int(b.gamePrice, 0, 1e6), // giá bằng vàng nếu muốn bán món này trong game (0 = không bán)
    created: old ? old.created : Date.now(),
  } };
}
function cleanMetric(b) {
  const week = str(b.week, 10);
  if (!isDate(week)) return { error: 'Chọn ngày đầu tuần (Thứ Hai).' };
  const platform = oneOf(b.platform, PLATFORMS, '');
  if (!platform) return { error: 'Chọn nền tảng.' };
  return { id: `${week}_${platform}`, value: {
    week, platform,
    posts: int(b.posts, 0, 1e4), views: int(b.views, 0, 1e12), followers: int(b.followers, 0, 1e10),
    newFollowers: int(b.newFollowers, -1e9, 1e10), clicks: int(b.clicks, 0, 1e10), orders: int(b.orders, 0, 1e7),
    note: str(b.note, 500),
  } };
}

module.exports = function createCms(ctx) {
  const { db, dataDir, accounts, saves, online, adminUsers, adminKey, scrypt, dummySalt, authBlocked, authFail, ipOf, securityHeaders, isHttps } = ctx;

  // ---- Kho dữ liệu: một bảng cms (kind, id, data JSON) trong SQLite; không có SQLite thì dùng data/cms.json ----
  const FILE = path.join(dataDir, 'cms.json');
  const store = Object.fromEntries(KINDS.map(k => [k, new Map()]));
  try {
    if (db) {
      db.exec('CREATE TABLE IF NOT EXISTS cms (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (kind, id))');
      for (const r of db.prepare('SELECT kind, id, data, updated FROM cms').all()) {
        if (!store[r.kind]) continue;
        try { store[r.kind].set(r.id, { ...JSON.parse(r.data), id: r.id, updated: r.updated }); } catch { /* bỏ dòng hỏng */ }
      }
    } else if (fs.existsSync && fs.existsSync(FILE)) {
      const all = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {};
      for (const k of KINDS) for (const it of all[k] || []) if (it && typeof it.id === 'string') store[k].set(it.id, it);
    }
  } catch (e) { console.warn('Không đọc được dữ liệu quản trị:', e && e.message); }
  let fileT = 0;
  function put(kind, id, value) {
    const it = { ...value, id, updated: Date.now() };
    store[kind].set(id, it);
    persist(kind, id, it);
    return it;
  }
  function remove(kind, id) {
    if (!store[kind].delete(id)) return false;
    persist(kind, id, null);
    return true;
  }
  function persist(kind, id, it) {
    try {
      if (db) {
        if (it) { const { id: _i, updated, ...data } = it; db.prepare('INSERT INTO cms (kind, id, data, updated) VALUES (?, ?, ?, ?) ON CONFLICT(kind, id) DO UPDATE SET data = excluded.data, updated = excluded.updated').run(kind, id, JSON.stringify(data), updated); }
        else db.prepare('DELETE FROM cms WHERE kind = ? AND id = ?').run(kind, id);
        return;
      }
      if (!fs.renameSync) return; // bản chơi thử trong trình duyệt
      clearTimeout(fileT);
      fileT = setTimeout(() => {
        try {
          fs.mkdirSync(dataDir, { recursive: true });
          fs.writeFileSync(FILE + '.tmp', JSON.stringify(Object.fromEntries(KINDS.map(k => [k, [...store[k].values()]]))));
          fs.renameSync(FILE + '.tmp', FILE);
        } catch (e) { console.error('Lưu dữ liệu quản trị thất bại', e); }
      }, 500);
    } catch (e) { console.error('Lưu dữ liệu quản trị thất bại', e); }
  }
  const list = kind => [...store[kind].values()].sort((a, b) => (b.updated || 0) - (a.updated || 0));

  // ---- Phiên quản trị ----
  const adminSessions = new Map(); // sid -> { user, exp }
  const ADMIN_RE = /(?:^|;\s*)dgl_admin=([0-9a-f]{64})(?:;|$)/;
  function adminOf(req) {
    const m = ADMIN_RE.exec(String(req.headers.cookie || ''));
    const s = m && adminSessions.get(m[1]);
    if (!s) return null;
    if (s.exp < Date.now()) { adminSessions.delete(m[1]); return null; }
    return s;
  }
  const cookie = (req, sid, maxAge) => `dgl_admin=${sid}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${isHttps(req) ? '; Secure' : ''}`;
  setInterval(() => { const t = Date.now(); for (const [k, s] of adminSessions) if (s.exp < t) adminSessions.delete(k); }, 600000).unref?.();

  // ---- Trả lời ----
  function json(res, req, code, obj, extra = {}) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...securityHeaders(req), ...extra });
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(obj));
  }
  function readBody(req) {
    return new Promise(resolve => {
      let size = 0; const chunks = [];
      if (Number(req.headers['content-length']) > MAX_BODY) { req.resume(); return resolve({ tooBig: true }); }
      req.on('data', d => { size += d.length; if (size <= MAX_BODY) chunks.push(d); else if (chunks.length) chunks.length = 0; }); // quá lớn: bỏ dữ liệu, trả 413
      req.on('end', () => { if (size > MAX_BODY) return resolve({ tooBig: true }); try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); resolve(v && typeof v === 'object' && !Array.isArray(v) ? { v } : { bad: true }); } catch { resolve({ bad: true }); } });
      req.on('error', () => resolve({ bad: true }));
    });
  }
  function sameOrigin(req) {
    const origin = req.headers.origin;
    if (!origin) return false; // trình duyệt luôn gửi Origin với fetch POST
    try { return new URL(origin).host === req.headers.host; } catch { return false; }
  }

  // ---- Người dùng: tài khoản + nhân vật trong game ----
  const accOfToken = () => new Map([...accounts.values()].filter(a => a.token).map(a => [a.token, a]));
  const onlineTokens = () => new Set([...online.values()].map(c => c.d.token));
  function userRow(d, acc, on) {
    return {
      token: d.token, name: d.name || '', account: acc ? acc.user : null, admin: !!(acc && adminUsers.has(acc.user.toLowerCase())),
      gold: d.gold | 0, role: oneOf(d.role, ROLES, 'player'), title: d.title || '', bio: d.bio || '', banned: !!d.banned,
      likes: (d.likes || []).length, online: on.has(d.token), lastSeen: d.lastSeen || 0, created: acc ? acc.created : 0,
      status: d.status || '',
    };
  }
  function users(q) {
    const accs = accOfToken(), on = onlineTokens(), key = (q || '').toLowerCase();
    return Object.values(saves)
      .filter(d => d && d.name && (!key || d.name.toLowerCase().includes(key) || (accs.get(d.token) && accs.get(d.token).user.toLowerCase().includes(key))))
      .sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0)).slice(0, 300)
      .map(d => userRow(d, accs.get(d.token), on));
  }
  function saveUser(b) {
    const token = typeof b.token === 'string' && /^[0-9a-f]{32}$/.test(b.token) && Object.prototype.hasOwnProperty.call(saves, b.token) ? b.token : null;
    if (!token) return { error: 'Không tìm thấy người dùng.' };
    const d = saves[token];
    if (b.role !== undefined) d.role = oneOf(b.role, ROLES, 'player');
    if (b.title !== undefined) d.title = str(b.title, 40);
    if (b.gold !== undefined) d.gold = int(b.gold, 0, 1e7);
    if (b.bio !== undefined) d.bio = ctx.cleanBio(str(b.bio, 4000));
    if (b.banned !== undefined) d.banned = !!b.banned;
    ctx.markDirty();
    ctx.onProfileChange(d);
    const on = onlineTokens();
    return { value: userRow(d, accOfToken().get(token), on) };
  }

  // ---- Tổng quan ----
  function overview() {
    const posts = list('post'), products = list('product'), metrics = list('metric');
    const byStatus = Object.fromEntries(POST_STATUS.map(s => [s, posts.filter(p => p.status === s).length]));
    const weeks = [...new Set(metrics.map(m => m.week))].sort().slice(-12);
    const series = weeks.map(w => {
      const rows = metrics.filter(m => m.week === w);
      return { week: w, views: rows.reduce((s, r) => s + r.views, 0), clicks: rows.reduce((s, r) => s + r.clicks, 0), followers: rows.reduce((s, r) => s + r.followers, 0), orders: rows.reduce((s, r) => s + r.orders, 0) };
    });
    const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10); // giờ Việt Nam
    const upcoming = posts.filter(p => p.publishAt && p.publishAt >= today && p.status !== 'published').sort((a, b) => a.publishAt.localeCompare(b.publishAt)).slice(0, 8)
      .map(p => ({ id: p.id, title: p.title, platform: p.platform, publishAt: p.publishAt, status: p.status }));
    let sales = null;
    try { const r = ctx.salesReport(); sales = { today: r.today, week: r.week }; } catch { /* không có báo cáo bán hàng */ }
    const accs = [...accounts.values()];
    return {
      posts: { total: posts.length, byStatus }, upcoming,
      products: { total: products.length, active: products.filter(p => p.status === 'active').length, soldout: products.filter(p => p.status === 'soldout').length },
      users: { characters: Object.keys(saves).length, accounts: accs.length, online: online.size, banned: Object.values(saves).filter(d => d && d.banned).length },
      series, sales: ctx.gameOn ? sales : null, gameOn: !!ctx.gameOn,
      blog: (() => {
        const rl = reviewList();
        const cmsUp = list('post').filter(x => x.platform === 'web' && ['scheduled', 'published'].includes(x.status) && x.publishAt > today)
          .map(x => ({ title: x.title, date: x.publishAt, source: 'cms', state: x.status === 'published' ? 'scheduled' : x.status, id: x.id }));
        return {
          cms: list('post').filter(x => x.status === 'published' && x.platform === 'web' && (!x.publishAt || x.publishAt <= today)).length,
          repo: rl.filter(x => x.live).length,
          pending: rl.filter(x => x.state === 'pending').sort((a, b) => a.deadline.localeCompare(b.deadline)).map(x => ({ slug: x.slug, title: x.title, date: x.date, deadline: x.deadline, rev: x.rev })),
          working: rl.filter(x => x.state === 'changes' || x.state === 'approved').map(x => ({ slug: x.slug, title: x.title, date: x.publishOn, state: x.state })),
          upcoming: [...rl.filter(x => x.state === 'scheduled').map(x => ({ slug: x.slug, title: x.title, date: x.publishOn, source: 'repo', state: 'scheduled' })), ...cmsUp].sort((a, b) => a.date.localeCompare(b.date)),
        };
      })(),
    };
  }

  // ---- Duyệt bài của đội nội dung (bài trong repo, web/content/blog) ----
  // Đội viết bài với status: review và ngày đăng dự kiến. Giang góp ý, bấm Duyệt hoặc Yêu cầu sửa ở /quan-tri.
  // Duyệt kèm góp ý: đội sửa theo góp ý rồi mới đổi status: scheduled. Bài chỉ lên web khi đã duyệt, đội đã lên lịch,
  // và đã qua ngày đăng, đồng thời ngày đăng cách ngày duyệt ít nhất 7 ngày (duyệt trước 1 tuần).
  const DAY = 86400e3;
  const vnToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  function reviewState(p, today = vnToday()) {
    const r = store.review.get(p.slug) || null;
    const rev = p.rev || 1;
    const needsFix = !!(r && r.decision === 'changes' && rev <= r.rev);
    if (!p.status) { // bài cũ, trước khi có quy trình duyệt: đăng theo ngày; vẫn nhận góp ý sửa
      const live = p.date <= today;
      return { state: needsFix ? 'changes' : live ? 'published' : 'scheduled', live, publishOn: p.date, deadline: '', review: r };
    }
    const deadline = addDays(p.date, -7);
    if (r && r.decision === 'approved') {
      // Duyệt sau ngày đăng: bài đã tự đăng rồi, giữ nguyên trên web.
      if (r.approvedOn >= p.date) return { state: 'published', live: true, publishOn: p.date, deadline, review: r };
      const publishOn = p.date > addDays(r.approvedOn, 7) ? p.date : addDays(r.approvedOn, 7);
      if (p.status === 'scheduled') return { state: today >= publishOn ? 'published' : 'scheduled', live: today >= publishOn, publishOn, deadline, review: r };
      return { state: 'approved', live: false, publishOn, deadline, review: r }; // đội đang sửa theo góp ý
    }
    // Đến ngày đăng mà Giang chưa duyệt (và không có yêu cầu sửa đang chờ) thì bài tự đăng.
    if (!needsFix && today >= p.date) return { state: 'auto', live: true, publishOn: p.date, deadline, review: r };
    return { state: needsFix ? 'changes' : 'pending', live: false, publishOn: p.date, deadline, review: r };
  }
  const repoAll = () => (ctx.repoPosts ? ctx.repoPosts() : []);
  function reviewList() {
    const today = vnToday();
    return repoAll().map(p => {
      const st = reviewState(p, today);
      return { slug: p.slug, title: p.title, description: p.description, date: p.date, tag: p.tag, keywords: p.keywords, cover: p.cover || '', status: p.status, rev: p.rev || 1,
        minutes: p.minutes, html: content.clean(p.html), state: st.state, live: st.live, publishOn: st.publishOn, deadline: st.deadline,
        comments: st.review ? st.review.comments : [], approvedOn: st.review && st.review.decision === 'approved' ? st.review.approvedOn : '' };
    }).sort((a, b) => b.date.localeCompare(a.date));
  }
  function decide(b, user) {
    const slug = str(b.slug, 120), action = oneOf(b.action, ['comment', 'approve', 'changes'], ''), text = str(b.text, 4000);
    const p = repoAll().find(x => x.slug === slug);
    if (!p) return { error: 'Không tìm thấy bài.' };
    if (!action) return { error: 'Thao tác không hợp lệ.' };
    if (action !== 'approve' && !text) return { error: 'Hãy ghi góp ý.' };
    const old = store.review.get(slug) || { slug, decision: null, rev: 0, approvedOn: '', comments: [] };
    const it = { ...old, comments: [...(old.comments || [])] };
    if (text || action !== 'comment') it.comments.push({ at: Date.now(), user, rev: p.rev || 1, kind: action, text });
    if (it.comments.length > 200) it.comments = it.comments.slice(-200);
    if (action === 'approve') { it.decision = 'approved'; it.rev = p.rev || 1; it.approvedOn = vnToday(); }
    if (action === 'changes') { it.decision = 'changes'; it.rev = p.rev || 1; it.approvedOn = ''; }
    const saved = put('review', slug, it);
    return { value: { ...saved, ...reviewState(p) } };
  }
  // Cho đội nội dung (đọc bằng khoá riêng, xem server.js): bài nào đã duyệt, cần sửa, góp ý gì
  function reviewFeed() {
    return reviewList().filter(x => x.status || x.comments.length).map(({ html, description, keywords, cover, minutes, ...x }) => x);
  }

  // ---- Định tuyến ----
  async function handle(req, res, p) {
    // API công khai cho trang web (blog, cửa hàng, hồ sơ người chơi). Chỉ GET, chỉ dữ liệu đã công bố.
    if (p.startsWith('/api/public/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, req, 405, { error: 'Method not allowed' });
      if (p === '/api/public/posts') return json(res, req, 200, list('post').filter(x => x.status === 'published' && x.platform === 'web')
        .map(({ id, title, slug, lang, topic, publishAt, body, seoTitle, seoDesc, keywords, mediaUrl }) => ({ id, title, slug, lang, topic, publishAt, body, seoTitle, seoDesc, keywords, mediaUrl })));
      if (p === '/api/public/products') return json(res, req, 200, list('product').filter(x => x.status !== 'hidden')
        .map(({ id, name, category, price, status, description, imageUrl }) => ({ id, name, category, price, status, description, imageUrl })));
      if (p === '/api/public/profile') {
        let name = ''; try { name = (new URL(req.url, 'http://x').searchParams.get('name') || '').toLowerCase().slice(0, 40); } catch { /* bỏ qua */ }
        const d = Object.values(saves).find(x => x && x.name && x.name.toLowerCase() === name && !x.banned);
        if (!d) return json(res, req, 404, { error: 'Không tìm thấy' });
        return json(res, req, 200, { name: d.name, title: d.title || '', role: oneOf(d.role, ROLES, 'player'), bio: d.bio || '', status: d.status || '', likes: (d.likes || []).length, look: d.look });
      }
      return json(res, req, 404, { error: 'Not found' });
    }

    // API quản trị
    const write = req.method === 'POST';
    if (!write && req.method !== 'GET') return json(res, req, 405, { error: 'Method not allowed' });
    if (write && (!sameOrigin(req) || req.headers['x-cms'] !== '1')) return json(res, req, 403, { error: 'Yêu cầu không hợp lệ.' });
    const ip = ipOf(req);

    if (p === '/api/cms/login' && write) {
      if (authBlocked(ip)) return json(res, req, 429, { error: 'Thử sai quá nhiều lần, hãy đợi vài phút.' });
      const r = await readBody(req);
      if (!r.v) return json(res, req, 400, { error: 'Dữ liệu không hợp lệ.' });
      let user = null;
      const key = str(r.v.key, 200);
      if (key) {
        const ok = adminKey.length >= 12 && key.length === adminKey.length && crypto.timingSafeEqual(Buffer.from(key), Buffer.from(adminKey));
        if (ok) user = 'ADMIN_KEY';
      } else {
        const u = str(r.v.user, 40).toLowerCase(), pass = typeof r.v.pass === 'string' ? r.v.pass.slice(0, 200) : '';
        const acc = accounts.get(u);
        const hash = (await scrypt(pass, acc ? acc.salt : dummySalt)).toString('hex'); // luôn băm để thời gian trả lời không lộ tên nào có thật
        if (acc && adminUsers.has(u) && crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(acc.hash))) user = acc.user;
      }
      if (!user) { authFail(ip); return json(res, req, 401, { error: 'Sai thông tin, hoặc tài khoản này không phải quản trị viên.' }); }
      const sid = crypto.randomBytes(32).toString('hex');
      adminSessions.set(sid, { user, exp: Date.now() + SESSION_MS });
      return json(res, req, 200, { ok: true, user }, { 'Set-Cookie': cookie(req, sid, SESSION_MS / 1000) });
    }

    const admin = adminOf(req);
    if (!admin) return json(res, req, 401, { error: 'Cần đăng nhập.' });

    if (p === '/api/cms/me') return json(res, req, 200, { user: admin.user, gameOn: !!ctx.gameOn });
    if (p === '/api/cms/ops' && !write) return json(res, req, 200, ctx.opsStatus ? await ctx.opsStatus() : {});
    if (p === '/api/cms/media' && !write) return json(res, req, 200, listMedia());
    if (p === '/api/cms/feedback' && !write) return json(res, req, 200, ctx.feedback ? { items: ctx.feedback.list(), ...ctx.feedback.status() } : { items: [] });
    if (p === '/api/cms/feedback/read' && write && ctx.feedback) { const r = await readBody(req); return json(res, req, r.v && ctx.feedback.markRead(str(r.v.id, 40)) ? 200 : 404, { ok: true }); }
    if (p.startsWith('/api/cms/feedback/file/') && !write && ctx.feedback) {
      const [, id, name] = p.slice('/api/cms/feedback/file'.length).split('/');
      const f = ctx.feedback.file(id || '', name || '');
      if (!f) return json(res, req, 404, { error: 'Không có ảnh.' });
      res.writeHead(200, { 'Content-Type': f.type, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src 'self'" });
      return void fs.createReadStream(f.file).pipe(res);
    }
    if (p === '/api/cms/upload' && write) return upload(req, res);
    if (p === '/api/cms/review' && !write) return json(res, req, 200, reviewList());
    if (p === '/api/cms/review/decide' && write) {
      const r = await readBody(req);
      if (!r.v) return json(res, req, 400, { error: 'Dữ liệu không hợp lệ.' });
      const out = decide(r.v, admin.user);
      return out.error ? json(res, req, 400, out) : json(res, req, 200, out.value);
    }
    if (p === '/api/cms/logout' && write) {
      const m = ADMIN_RE.exec(String(req.headers.cookie || '')); if (m) adminSessions.delete(m[1]);
      return json(res, req, 200, { ok: true }, { 'Set-Cookie': cookie(req, '0'.repeat(64), 0) });
    }
    if (p === '/api/cms/overview') return json(res, req, 200, overview());
    if (p.startsWith('/api/cms/users') && !ctx.gameOn) return json(res, req, 404, { error: 'Game đang tắt.' });
    if (p === '/api/cms/users' && !write) { let q = ''; try { q = new URL(req.url, 'http://x').searchParams.get('q') || ''; } catch { /* bỏ qua */ } return json(res, req, 200, users(q.slice(0, 40))); }

    const m = /^\/api\/cms\/(posts|products|metrics|users)(?:\/(save|delete))?$/.exec(p);
    if (!m) return json(res, req, 404, { error: 'Not found' });
    const kind = { posts: 'post', products: 'product', metrics: 'metric', users: 'user' }[m[1]];
    if (!write) return json(res, req, 200, kind === 'post' ? list(kind).map(x => (x.format === 'html' ? x : { ...x, bodyHtml: content.mdToHtml(x.body) })) : list(kind));
    const r = await readBody(req);
    if (r.tooBig) return json(res, req, 413, { error: 'Nội dung quá dài.' });
    if (!r.v) return json(res, req, 400, { error: 'Dữ liệu không hợp lệ.' });
    const b = r.v;

    if (kind === 'user') {
      if (m[2] !== 'save') return json(res, req, 404, { error: 'Not found' });
      const out = saveUser(b);
      return out.error ? json(res, req, 400, out) : json(res, req, 200, out.value);
    }
    const id = typeof b.id === 'string' && /^[0-9a-zA-Z_-]{1,40}$/.test(b.id) ? b.id : null;
    if (m[2] === 'delete') return json(res, req, remove(kind, id || '') ? 200 : 404, { ok: !!id });
    if (m[2] !== 'save') return json(res, req, 404, { error: 'Not found' });
    const old = id ? store[kind].get(id) : null;
    if (id && !old && kind !== 'metric') return json(res, req, 404, { error: 'Không tìm thấy mục cần sửa.' });
    const out = kind === 'post' ? cleanPost(b, old) : kind === 'product' ? cleanProduct(b, old) : cleanMetric(b);
    if (out.error) return json(res, req, 400, out);
    if (kind === 'post') { // đường dẫn bài viết không được trùng
      const reserved = new Set(ctx.repoPosts ? ctx.repoPosts().map(x => x.slug) : []);
      const dup = reserved.has(out.value.slug) || list('post').find(x => x.slug === out.value.slug && x.id !== id);
      if (dup) out.value.slug = `${out.value.slug}-${newId().slice(0, 4)}`;
    }
    return json(res, req, 200, put(kind, out.id || id || newId(), out.value));
  }

  // ---- Ảnh, video ----
  const UP_DIR = path.join(dataDir, 'uploads');
  function upload(req, res) {
    const declared = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (!UPLOAD_TYPES[declared]) { req.resume(); return json(res, req, 415, { error: 'Chỉ nhận ảnh JPG, PNG, WebP, GIF, AVIF hoặc video MP4, WebM.' }); }
    const max = UPLOAD_MAX[declared.split('/')[0]];
    if (Number(req.headers['content-length']) > max) { req.resume(); return json(res, req, 413, { error: `File quá lớn (tối đa ${Math.round(max / 1048576)} MB).` }); }
    const month = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
    const dir = path.join(UP_DIR, month), name = crypto.randomBytes(10).toString('hex');
    try { fs.mkdirSync(dir, { recursive: true }); } catch { /* đã có */ }
    const tmp = path.join(dir, name + '.part');
    const out = fs.createWriteStream(tmp, { flags: 'wx', mode: 0o640 });
    let size = 0, head = Buffer.alloc(0), failed = false;
    const fail = (code, error) => { if (failed) return; failed = true; out.destroy(); fs.rm(tmp, { force: true }, () => {}); req.resume(); json(res, req, code, { error }); };
    req.on('data', d => {
      size += d.length;
      if (size > max) return fail(413, `File quá lớn (tối đa ${Math.round(max / 1048576)} MB).`);
      if (head.length < 16) head = Buffer.concat([head, d.slice(0, 16)]);
      if (!out.write(d)) { req.pause(); out.once('drain', () => req.resume()); }
    });
    req.on('error', () => fail(400, 'Tải lên bị ngắt.'));
    req.on('end', () => {
      if (failed) return;
      out.end(() => {
        const type = sniff(head);
        if (!type || type.split('/')[0] !== declared.split('/')[0]) return fail(415, 'Nội dung file không đúng loại ảnh hoặc video.');
        const file = name + '.' + UPLOAD_TYPES[type];
        fs.rename(tmp, path.join(dir, file), e => {
          if (e) return fail(500, 'Không lưu được file.');
          json(res, req, 200, { url: `/uploads/${month}/${file}`, type, size });
        });
      });
    });
  }
  function listMedia() {
    const items = [];
    try {
      for (const month of fs.readdirSync(UP_DIR).filter(x => /^\d{4}-\d{2}$/.test(x)).sort().reverse()) {
        for (const f of fs.readdirSync(path.join(UP_DIR, month))) {
          if (!/^[0-9a-f]{20}\.(?:webp|jpe?g|png|gif|avif|mp4|webm)$/.test(f)) continue;
          const st = fs.statSync(path.join(UP_DIR, month, f));
          items.push({ url: `/uploads/${month}/${f}`, size: st.size, at: st.mtimeMs, video: /\.(mp4|webm)$/.test(f) });
        }
        if (items.length > 200) break;
      }
    } catch { /* chưa có thư mục */ }
    return items.sort((a, b) => b.at - a.at).slice(0, 120);
  }

  return {
    posts: () => list('post'),
    reviewState, reviewFeed,
    handle,
    matches: p => p.startsWith('/api/cms/') || p.startsWith('/api/public/'),
    products: () => list('product'),
  };
};
module.exports.ROLES = ROLES;
