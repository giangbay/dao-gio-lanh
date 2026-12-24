// Trang quản trị Cafe 448 (/quan-tri) và trang tham số (/quan-tri/object): bài viết (trình soạn thảo, ảnh, video),
// duyệt bài của đội nội dung, góp ý của khách, lịch trình và kết nối, sản phẩm, số liệu mạng xã hội;
// người dùng (hồ sơ trong game) chỉ hiện khi bật game (GAME=1).
// server.js gọi createCms(ctx) một lần rồi chuyển mọi yêu cầu /api/cms/* và /api/public/* sang handle().
//
// Dữ liệu (SQLite, file data/game.db, xem SCHEMA bên dưới):
// - Mỗi loại dữ liệu một bảng riêng có cột rõ ràng (cms_post, cms_product, cms_metric), thay cho bảng JSON chung cũ.
// - Chỉ mục khớp đúng các thao tác của giao diện: lọc theo trạng thái/nền tảng, sắp theo ngày, lịch đăng, tìm kiếm.
// - Tìm bài viết bằng FTS5, bỏ dấu tiếng Việt ("ca phe" tìm ra "cà phê").
// - Danh sách trả theo trang kèm số đếm từng bộ lọc (facets), nên bảng nghìn dòng vẫn nhẹ.
// - cms_object: tham số chỉnh trực quan (thương hiệu, mục tiêu, Cafe 448 trong game, giao diện).
// - cms_audit: nhật ký ai sửa gì, hiện ở Tổng quan.
// - cms_review: góp ý và quyết định duyệt cho bài blog của đội nội dung (bài nằm trong repo, web/content/blog).
// - Dữ liệu từ bảng cũ `cms` được chuyển sang tự động một lần; bảng cũ đổi tên thành cms_v1_backup để giữ lại.
// Không có SQLite thì dùng data/cms.json, cùng giao diện truy vấn.
//
// Bảo mật:
// - Chỉ tài khoản có tên trong ADMIN_USERS (đăng nhập bằng mật khẩu game) hoặc người có ADMIN_KEY mới vào được.
// - Phiên quản trị là cookie dgl_admin ngẫu nhiên 256 bit, HttpOnly, SameSite=Strict, hết hạn sau 12 giờ.
// - Mọi yêu cầu ghi (POST) phải cùng nguồn (Origin/Host) và có header X-CMS: 1, chống giả mạo yêu cầu (CSRF).
// - Đăng nhập sai bị khoá theo IP chung với đăng nhập game và trang /admin.
// - Câu SQL chỉ ghép tên cột từ danh sách cố định; mọi giá trị người dùng đi qua tham số `?`.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const content = require('./content.js');
const MAX_BODY = 640 * 1024;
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
const MEDIA = ['article', 'video', 'image']; // loại bài: bài viết, video, ảnh (đếm mục tiêu tuần)
const POST_STATUS = ['idea', 'draft', 'review', 'scheduled', 'published'];
const PRODUCT_STATUS = ['active', 'hidden', 'soldout'];
const ROLES = ['player', 'vip', 'staff', 'dj'];
const TOPICS = ['cafe', 'drink', 'menu', 'space', 'event', 'cooking', 'life', 'other'];
const LANGS = ['vi', 'en'];
const AUDIT_KEEP = 5000;

// Làm sạch dữ liệu nhập: cắt độ dài, bỏ ký tự điều khiển. Nội dung bài viết lưu dạng văn bản thô (Markdown),
// khi hiển thị trên web phải escape, không bao giờ chèn thẳng làm HTML.
const CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g;
const str = (v, max) => (typeof v === 'string' ? v.replace(CTRL, '').trim().slice(0, max) : '');
const int = (v, min, max) => { const n = Math.round(Number(v)); return Math.min(max, Math.max(min, Number.isFinite(n) ? n : 0)); }; // thiếu hoặc sai = 0
const oneOf = (v, list, def) => (list.includes(v) ? v : def);
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const slugify = s => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
const isUrl = s => { try { const u = new URL(s); return u.protocol === 'https:' || u.protocol === 'http:'; } catch { return false; } };
const newId = () => crypto.randomBytes(8).toString('hex');
const ID_RE = /^[0-9a-zA-Z_-]{1,40}$/;
const vnDay = (t = Date.now()) => new Date(t + 7 * 3600000).toISOString().slice(0, 10); // ngày theo giờ Việt Nam
const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const mondayOf = day => addDays(day, -((new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7));

// Chữ thuần của bài HTML: thêm dấu cách sau mỗi khối (đoạn, tiêu đề, dòng) để các từ không dính nhau
const htmlText = html => content.textOf(String(html || '').replace(/<\/(?:p|h[1-6]|li|div|blockquote|figcaption|td|th|pre)>|<br\s*\/?>/gi, '$& '));
function cleanPost(b, old) {
  const title = str(b.title, 200);
  if (!title) return { error: 'Bài viết cần có tiêu đề.' };
  const publishAt = str(b.publishAt, 10);
  if (publishAt && !isDate(publishAt)) return { error: 'Ngày đăng phải có dạng YYYY-MM-DD.' };
  // format: cách viết nội dung. 'html' từ trình soạn thảo (đã lọc an toàn), 'md' là Markdown của bài cũ.
  const format = b.format === 'html' ? 'html' : 'md';
  const body = format === 'html' ? content.clean(typeof b.body === 'string' ? b.body.slice(0, 400000) : '') : str(b.body, 60000);
  const cover = str(b.mediaUrl, 500);
  return { value: {
    title,
    slug: slugify(str(b.slug, 120) || title) || newId(),
    lang: oneOf(b.lang, LANGS, 'vi'),
    platform: oneOf(b.platform, PLATFORMS, 'web'),
    media: oneOf(b.media, MEDIA, 'article'),
    topic: oneOf(b.topic, TOPICS, 'other'),
    status: oneOf(b.status, POST_STATUS, 'draft'),
    publishAt: isDate(publishAt) ? publishAt : '',
    format, body,
    bodyText: (format === 'html' ? htmlText(body) : body).slice(0, 60000), // chữ thuần: đoạn trích và tìm kiếm
    seoTitle: str(b.seoTitle, 70),
    seoDesc: str(b.seoDesc, 170),
    keywords: str(b.keywords, 300),
    mediaUrl: content.isLocalMedia(cover) || (isUrl(cover) && cover.startsWith('https://')) ? cover : '', // ảnh bìa
    created: old ? old.created : Date.now(),
  } };
}
// Góp ý và quyết định duyệt cho một bài của đội nội dung (khoá là đường dẫn bài)
function cleanReview(b) {
  const comments = (Array.isArray(b.comments) ? b.comments : []).slice(-200).filter(c => c && typeof c === 'object')
    .map(c => ({ at: int(c.at, 0, 1e15), user: str(c.user, 60), rev: int(c.rev, 1, 1e4), kind: oneOf(c.kind, ['comment', 'approve', 'changes'], 'comment'), text: str(c.text, 4000) }));
  return { value: {
    decision: oneOf(b.decision, ['approved', 'changes'], ''),
    rev: int(b.rev, 0, 1e4),
    approvedOn: isDate(String(b.approvedOn || '')) ? b.approvedOn : '',
    comments,
  } };
}
function cleanProduct(b, old) {
  const name = str(b.name, 120);
  if (!name) return { error: 'Sản phẩm cần có tên.' };
  if (['price', 'stock', 'gamePrice'].some(k => Number(b[k]) < 0)) return { error: 'Giá và tồn kho không được âm.' };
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

// ---- Mô tả bảng: dùng chung cho SQLite và kho JSON dự phòng ----
// cols: [thuộc tính JS, cột SQL, kiểu]. filters/sorts/bulk chỉ nhận đúng các thuộc tính liệt kê ở đây.
const ENT = {
  post: {
    table: 'cms_post', clean: cleanPost, label: 'bài viết', name: 'title',
    cols: [['id', 'id', 't'], ['title', 'title', 't'], ['slug', 'slug', 't'], ['lang', 'lang', 't'], ['platform', 'platform', 't'], ['media', 'media', 't'],
      ['topic', 'topic', 't'], ['status', 'status', 't'], ['publishAt', 'publish_at', 'd'], ['format', 'format', 't'], ['body', 'body', 't'], ['bodyText', 'body_text', 't'],
      ['seoTitle', 'seo_title', 't'], ['seoDesc', 'seo_desc', 't'], ['keywords', 'keywords', 't'], ['mediaUrl', 'media_url', 't'], ['created', 'created', 'i'], ['updated', 'updated', 'i']],
    list: ['id', 'title', 'slug', 'lang', 'platform', 'media', 'topic', 'status', 'publishAt', 'seoTitle', 'seoDesc', 'keywords', 'mediaUrl', 'created', 'updated'],
    excerpt: 'bodyText', search: ['title', 'keywords', 'bodyText'], fts: true,
    filters: { status: POST_STATUS, platform: PLATFORMS, topic: TOPICS, media: MEDIA, lang: LANGS },
    sorts: ['updated', 'publishAt', 'title', 'status', 'created'], facets: ['status', 'platform', 'media', 'topic'],
    bulk: { status: POST_STATUS, platform: PLATFORMS, topic: TOPICS, media: MEDIA },
  },
  product: {
    table: 'cms_product', clean: cleanProduct, label: 'sản phẩm', name: 'name',
    cols: [['id', 'id', 't'], ['name', 'name', 't'], ['category', 'category', 't'], ['price', 'price', 'i'], ['stock', 'stock', 'i'], ['status', 'status', 't'],
      ['description', 'description', 't'], ['imageUrl', 'image_url', 't'], ['gamePrice', 'game_price', 'i'], ['created', 'created', 'i'], ['updated', 'updated', 'i']],
    search: ['name', 'category', 'description'],
    filters: { status: PRODUCT_STATUS, category: null },
    sorts: ['updated', 'name', 'price', 'stock', 'category'], facets: ['status', 'category'],
    bulk: { status: PRODUCT_STATUS },
  },
  metric: {
    table: 'cms_metric', clean: cleanMetric, label: 'số liệu', name: 'week',
    cols: [['id', 'id', 't'], ['week', 'week', 't'], ['platform', 'platform', 't'], ['posts', 'posts', 'i'], ['views', 'views', 'i'], ['followers', 'followers', 'i'],
      ['newFollowers', 'new_followers', 'i'], ['clicks', 'clicks', 'i'], ['orders', 'orders', 'i'], ['note', 'note', 't'], ['updated', 'updated', 'i']],
    search: ['note'],
    filters: { platform: PLATFORMS, week: null },
    sorts: ['week', 'platform', 'views', 'clicks', 'updated'], facets: ['platform'],
    bulk: {},
  },
  review: { // không có trang danh sách riêng: đọc, ghi qua /api/cms/review
    table: 'cms_review', clean: cleanReview, label: 'góp ý duyệt bài', name: 'id',
    cols: [['id', 'id', 't'], ['decision', 'decision', 't'], ['rev', 'rev', 'i'], ['approvedOn', 'approved_on', 'd'], ['comments', 'comments', 'j'], ['updated', 'updated', 'i']],
    search: [], filters: {}, sorts: ['updated'], facets: [], bulk: {},
  },
};
for (const E of Object.values(ENT)) { E.col = Object.fromEntries(E.cols.map(([p, c]) => [p, c])); E.type = Object.fromEntries(E.cols.map(([p, , t]) => [p, t])); }

const SCHEMA = `
CREATE TABLE IF NOT EXISTS cms_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS cms_post (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'vi',
  platform TEXT NOT NULL DEFAULT 'web',
  media TEXT NOT NULL DEFAULT 'article',
  topic TEXT NOT NULL DEFAULT 'other',
  status TEXT NOT NULL DEFAULT 'draft',
  publish_at TEXT CHECK (publish_at IS NULL OR publish_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  format TEXT NOT NULL DEFAULT 'md',
  body TEXT NOT NULL DEFAULT '',
  body_text TEXT NOT NULL DEFAULT '',
  seo_title TEXT NOT NULL DEFAULT '',
  seo_desc TEXT NOT NULL DEFAULT '',
  keywords TEXT NOT NULL DEFAULT '',
  media_url TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS cms_post_slug ON cms_post (slug);
CREATE INDEX IF NOT EXISTS cms_post_status ON cms_post (status, publish_at);
CREATE INDEX IF NOT EXISTS cms_post_platform ON cms_post (platform, media);
CREATE INDEX IF NOT EXISTS cms_post_updated ON cms_post (updated);
CREATE INDEX IF NOT EXISTS cms_post_calendar ON cms_post (publish_at) WHERE publish_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS cms_product (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Hàng Nga',
  price INTEGER NOT NULL DEFAULT 0 CHECK (price >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  status TEXT NOT NULL DEFAULT 'active',
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  game_price INTEGER NOT NULL DEFAULT 0 CHECK (game_price >= 0),
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cms_product_status ON cms_product (status, category);
CREATE INDEX IF NOT EXISTS cms_product_updated ON cms_product (updated);

CREATE TABLE IF NOT EXISTS cms_metric (
  id TEXT PRIMARY KEY,
  week TEXT NOT NULL,
  platform TEXT NOT NULL,
  posts INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  followers INTEGER NOT NULL DEFAULT 0,
  new_followers INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  orders INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL,
  UNIQUE (week, platform)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS cms_metric_platform ON cms_metric (platform, week);

CREATE TABLE IF NOT EXISTS cms_object (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL CHECK (json_valid(value)),
  updated INTEGER NOT NULL,
  updated_by TEXT
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS cms_review (
  id TEXT PRIMARY KEY, -- đường dẫn (slug) của bài trong web/content/blog
  decision TEXT NOT NULL DEFAULT '' CHECK (decision IN ('', 'approved', 'changes')),
  rev INTEGER NOT NULL DEFAULT 0,
  approved_on TEXT,
  comments TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(comments)),
  updated INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS cms_audit (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  who TEXT NOT NULL,
  action TEXT NOT NULL,
  kind TEXT NOT NULL,
  ref TEXT,
  summary TEXT
);
CREATE INDEX IF NOT EXISTS cms_audit_at ON cms_audit (at);

-- View để xem nhanh bằng công cụ SQLite (DB Browser, sqlite3): tổng số liệu theo tuần và phễu bài viết.
CREATE VIEW IF NOT EXISTS cms_v_metric_week AS
  SELECT week, SUM(posts) AS posts, SUM(views) AS views, SUM(followers) AS followers, SUM(new_followers) AS new_followers,
         SUM(clicks) AS clicks, SUM(orders) AS orders FROM cms_metric GROUP BY week;
CREATE VIEW IF NOT EXISTS cms_v_post_pipeline AS
  SELECT status, media, platform, COUNT(*) AS n, MIN(publish_at) AS first_date, MAX(publish_at) AS last_date
  FROM cms_post GROUP BY status, media, platform;
`;
// Bảng tìm kiếm toàn văn không lưu nội dung (contentless), chữ đ đổi thành d trước khi đánh chỉ mục, các dấu khác do
// bộ tách từ unicode61 bỏ đi. Nhờ vậy gõ "ca phe den" vẫn tìm ra "Cà phê đen".
const F = c => `replace(replace(${c}, 'đ', 'd'), 'Đ', 'D')`;
const FTS = `
CREATE VIRTUAL TABLE IF NOT EXISTS cms_post_fts USING fts5(title, keywords, body, content='', tokenize='unicode61 remove_diacritics 2');
DROP TRIGGER IF EXISTS cms_post_ai; DROP TRIGGER IF EXISTS cms_post_ad; DROP TRIGGER IF EXISTS cms_post_au;
CREATE TRIGGER cms_post_ai AFTER INSERT ON cms_post BEGIN
  INSERT INTO cms_post_fts (rowid, title, keywords, body) VALUES (new.rowid, ${F('new.title')}, ${F('new.keywords')}, ${F('new.body_text')});
END;
CREATE TRIGGER cms_post_ad AFTER DELETE ON cms_post BEGIN
  INSERT INTO cms_post_fts (cms_post_fts, rowid, title, keywords, body) VALUES ('delete', old.rowid, ${F('old.title')}, ${F('old.keywords')}, ${F('old.body_text')});
END;
CREATE TRIGGER cms_post_au AFTER UPDATE ON cms_post BEGIN
  INSERT INTO cms_post_fts (cms_post_fts, rowid, title, keywords, body) VALUES ('delete', old.rowid, ${F('old.title')}, ${F('old.keywords')}, ${F('old.body_text')});
  INSERT INTO cms_post_fts (rowid, title, keywords, body) VALUES (new.rowid, ${F('new.title')}, ${F('new.keywords')}, ${F('new.body_text')});
END;
`;
const FTS_FILL = `INSERT INTO cms_post_fts (cms_post_fts) VALUES ('delete-all');
INSERT INTO cms_post_fts (rowid, title, keywords, body) SELECT rowid, ${F('title')}, ${F('keywords')}, ${F('body_text')} FROM cms_post;`;
const SCHEMA_VERSION = '3'; // 3: thêm loại bài (media), cách viết (format), chữ thuần (body_text), bảng cms_review

// ---- Tham số chỉnh trực quan ở /quan-tri/object ----
// Mỗi tham số có kiểu (giao diện vẽ đúng điều khiển), giới hạn và giá trị mặc định. Máy chủ kiểm tra lại mọi giá trị.
const OBJECT_SCHEMA = [
  { id: 'brand', title: 'Thương hiệu', icon: 'bi-shop', desc: 'Hiện trên trang quản trị và trả ra ở /api/public/site cho website.', fields: [
    { key: 'brand.name', type: 'text', label: 'Tên quán', def: 'Cafe 448', max: 60, pub: true },
    { key: 'brand.hotline', type: 'text', label: 'Hotline', def: '0348 211 711', max: 20, pub: true },
    { key: 'brand.address', type: 'text', label: 'Địa chỉ', def: '448 Tây Sơn, Đống Đa, Hà Nội', max: 120, pub: true },
    { key: 'brand.accent', type: 'color', label: 'Màu nhấn', def: '#e0a43a', pub: true, swatches: ['#e0a43a', '#c8553d', '#2f9e77', '#3b82f6', '#8b5cf6', '#ec4899'] },
  ] },
  { id: 'goals', title: 'Mục tiêu nội dung mỗi tuần', icon: 'bi-bullseye', desc: 'Vòng tiến độ ở Tổng quan đếm bài có ngày đăng trong tuần và trạng thái Đã đăng.', fields: [
    { key: 'goals.articles', type: 'range', label: 'Bài viết và ảnh', def: 7, min: 0, max: 30, step: 1, unit: 'bài' },
    { key: 'goals.videos', type: 'range', label: 'Video', def: 3, min: 0, max: 14, step: 1, unit: 'video' },
    { key: 'goals.views', type: 'number', label: 'Lượt xem mỗi tuần', def: 10000, min: 0, max: 1e9, step: 500, unit: 'lượt' },
  ] },
  { id: 'game', title: 'Cafe 448 trong game', icon: 'bi-controller', desc: 'Chỉ có tác dụng khi bật game (GAME=1). Áp dụng ngay cho người đang chơi, không cần khởi động lại máy chủ.', fields: [
    { key: 'game.cafeOpen', type: 'switch', label: 'Quán đang mở cửa', def: true, hint: 'Tắt thì người chơi không gọi món được, Linh báo quán tạm nghỉ.' },
    { key: 'game.cafeMaxQty', type: 'range', label: 'Số ly tối đa mỗi đơn', def: 6, min: 1, max: 12, step: 1, unit: 'ly' },
    { key: 'game.cafePrepSec', type: 'range', label: 'Thời gian pha ly đầu', def: 7, min: 2, max: 30, step: 1, unit: 'giây' },
    { key: 'game.phoneFee', type: 'range', label: 'Phí giao khi đặt qua điện thoại', def: 1, min: 0, max: 5, step: 1, unit: 'vàng', hint: '1 vàng = 10.000₫. Người đang chơi thấy giá mới sau khi vào lại.' },
    { key: 'game.startGold', type: 'range', label: 'Vàng tặng nhân vật mới', def: 10, min: 0, max: 100, step: 5, unit: 'vàng' },
    { key: 'game.welcome', type: 'textarea', label: 'Thông báo khi vào game', def: '', max: 200, hint: 'Để trống nếu không cần. Hiện trong khung chat khi người chơi vào đảo.' },
  ] },
  { id: 'ui', title: 'Giao diện quản trị', icon: 'bi-palette', desc: 'Áp dụng cho trang quản trị trên mọi máy.', fields: [
    { key: 'ui.theme', type: 'select', label: 'Chế độ màu', def: 'auto', options: { auto: 'Theo máy', light: 'Sáng', dark: 'Tối' } },
    { key: 'ui.chartAnimation', type: 'switch', label: 'Hiệu ứng biểu đồ', def: true },
    { key: 'ui.animationMs', type: 'range', label: 'Thời lượng hiệu ứng', def: 1100, min: 0, max: 3000, step: 100, unit: 'ms' },
    { key: 'ui.easing', type: 'select', label: 'Kiểu chuyển động', def: 'easeOutQuart', options: { easeOutQuart: 'Mượt', easeOutBack: 'Bật nhẹ', easeOutElastic: 'Đàn hồi', easeOutBounce: 'Nảy', linear: 'Đều' } },
    { key: 'ui.curve', type: 'range', label: 'Độ cong đường biểu đồ', def: 0.4, min: 0, max: 0.5, step: 0.05 },
    { key: 'ui.pageSize', type: 'range', label: 'Số dòng mỗi trang', def: 20, min: 10, max: 100, step: 10, unit: 'dòng' },
  ] },
];
const OBJ_FIELDS = new Map(OBJECT_SCHEMA.flatMap(g => g.fields.map(f => [f.key, f])));
const OBJ_DEFAULTS = Object.fromEntries([...OBJ_FIELDS].map(([k, f]) => [k, f.def]));
// strict = khi lưu: số ngoài khoảng bị từ chối; khi đọc giá trị đã lưu thì kéo về trong khoảng.
function cleanObject(f, v, strict) {
  switch (f.type) {
    case 'switch': return typeof v === 'boolean' ? v : undefined;
    case 'color': return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : undefined;
    case 'select': return typeof v === 'string' && Object.prototype.hasOwnProperty.call(f.options, v) ? v : undefined;
    case 'range': case 'number': {
      if (typeof v !== 'number' && !(typeof v === 'string' && v.trim())) return undefined;
      const n = Number(v); if (!Number.isFinite(n) || (strict && (n < f.min || n > f.max))) return undefined;
      const step = f.step || 1, c = Math.min(f.max, Math.max(f.min, Math.round(n / step) * step));
      return Number(c.toFixed(4));
    }
    default: return typeof v === 'string' ? str(v, f.max || 200) : undefined;
  }
}
const objectHint = f => ({
  switch: 'Chỉ bật hoặc tắt.', color: 'Mã màu dạng #rrggbb.', select: 'Chọn một giá trị trong danh sách.',
  range: `Từ ${f.min} đến ${f.max}.`, number: `Từ ${f.min} đến ${f.max}.`,
}[f.type] || 'Chữ không hợp lệ.');

// ---- Kho dữ liệu SQLite ----
function sqlRepo(db) {
  // Bản 2 cũ: cột format chứa loại bài (article/video/image). Bản 3 chuyển sang cột media, format là cách viết (md/html).
  const postCols = db.prepare("PRAGMA table_info('cms_post')").all().map(c => c.name);
  if (postCols.length && !postCols.includes('media')) {
    db.exec(`ALTER TABLE cms_post ADD COLUMN media TEXT NOT NULL DEFAULT 'article';
      ALTER TABLE cms_post ADD COLUMN body_text TEXT NOT NULL DEFAULT '';
      DROP TRIGGER IF EXISTS cms_post_au;
      UPDATE cms_post SET media = CASE WHEN format IN ('article', 'video', 'image') THEN format ELSE 'article' END,
        format = CASE WHEN format = 'html' THEN 'html' ELSE 'md' END, body_text = body;
      DROP INDEX IF EXISTS cms_post_platform; DROP VIEW IF EXISTS cms_v_post_pipeline;`);
  }
  db.exec(SCHEMA);
  let fts = false;
  const cache = new Map();
  const st = sql => { let s = cache.get(sql); if (!s) { s = db.prepare(sql); cache.set(sql, s); } return s; };
  try {
    db.exec(FTS); fts = true;
    if (!st("SELECT 1 FROM cms_meta WHERE key = 'fts' AND value = ?").get(SCHEMA_VERSION)) { // lần đầu: đánh chỉ mục các bài đã có
      db.exec(FTS_FILL);
      st("INSERT INTO cms_meta (key, value) VALUES ('fts', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(SCHEMA_VERSION);
    }
  } catch (e) { console.warn('SQLite không có FTS5, tìm bài viết bằng LIKE:', e && e.message); }
  const tx = fn => { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch { /* đã huỷ */ } throw e; } };
  const parse = v => { try { return JSON.parse(v); } catch { return []; } };
  const fromRow = (E, r) => { if (!r) return null; const o = {}; for (const [p, c, t] of E.cols) if (c in r) o[p] = t === 'd' ? (r[c] || '') : t === 'j' ? parse(r[c]) : r[c]; if ('excerpt' in r) o.excerpt = r.excerpt; return o; };
  const toArg = (t, v) => (t === 'd' ? (v || null) : t === 'i' ? (Number(v) || 0) : t === 'j' ? JSON.stringify(v ?? []) : String(v ?? ''));

  function whereSql(E, where = {}) {
    const parts = [], args = [];
    for (const [p, cond] of Object.entries(where)) {
      const c = E.col[p]; if (!c) continue;
      if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
        if ('ne' in cond) { parts.push(`(${c} IS NULL OR ${c} <> ?)`); args.push(cond.ne); }
        if ('gte' in cond) { parts.push(`${c} >= ?`); args.push(cond.gte); }
        if ('lte' in cond) { parts.push(`${c} <= ?`); args.push(cond.lte); }
        if ('in' in cond) { parts.push(`${c} IN (${cond.in.map(() => '?').join(',') || 'NULL'})`); args.push(...cond.in); }
      } else { parts.push(`${c} = ?`); args.push(cond); }
    }
    return { parts, args };
  }
  function searchSql(E, q) {
    const words = fold(q).match(/[\p{L}\p{N}]+/gu) || [];
    if (!words.length) return null;
    if (E.fts && fts) return { sql: `rowid IN (SELECT rowid FROM ${E.table}_fts WHERE ${E.table}_fts MATCH ?)`, args: [words.slice(0, 8).map(w => `"${w}"*`).join(' ')] };
    const like = '%' + q.replace(/[\\%_]/g, m => '\\' + m) + '%';
    return { sql: '(' + E.search.map(p => `${E.col[p]} LIKE ? ESCAPE '\\'`).join(' OR ') + ')', args: E.search.map(() => like) };
  }
  function build(E, o, skip) {
    const w = whereSql(E, Object.fromEntries(Object.entries(o.where || {}).filter(([k]) => k !== skip)));
    const s = o.q ? searchSql(E, o.q) : null;
    if (s) { w.parts.push(s.sql); w.args.push(...s.args); }
    return { sql: w.parts.length ? ' WHERE ' + w.parts.join(' AND ') : '', args: w.args };
  }
  return {
    kind: 'sqlite', fts,
    query(kind, o = {}) {
      const E = ENT[kind], W = build(E, o);
      const cols = (o.full || !E.list ? E.cols.map(([, c]) => c) : E.list.map(p => E.col[p])).join(', ') + (E.excerpt && !o.full ? `, substr(${E.col[E.excerpt]}, 1, 180) AS excerpt` : '');
      const sort = E.col[o.sort] || 'updated', dir = o.dir === 'asc' ? 'ASC' : 'DESC';
      const per = int(o.per || 20, 1, 500), page = int(o.page || 1, 1, 1e6);
      const total = st(`SELECT COUNT(*) AS n FROM ${E.table}${W.sql}`).get(...W.args).n;
      const rows = st(`SELECT ${cols} FROM ${E.table}${W.sql} ORDER BY ${sort} ${dir} NULLS LAST, id LIMIT ? OFFSET ?`).all(...W.args, per, (page - 1) * per).map(r => fromRow(E, r));
      const facets = {};
      for (const f of o.facets || []) {
        const FW = build(E, o, f);
        facets[f] = Object.fromEntries(st(`SELECT ${E.col[f]} AS v, COUNT(*) AS n FROM ${E.table}${FW.sql} GROUP BY ${E.col[f]}`).all(...FW.args).map(r => [r.v ?? '', r.n]));
      }
      return { rows, total, page, per, facets };
    },
    get(kind, id) { const E = ENT[kind]; return fromRow(E, st(`SELECT * FROM ${E.table} WHERE id = ?`).get(id)); },
    find(kind, prop, value) { const E = ENT[kind]; return fromRow(E, st(`SELECT * FROM ${E.table} WHERE ${E.col[prop]} = ? LIMIT 1`).get(value)); },
    group(kind, { by = [], sum = [], where, order, limit } = {}) {
      const E = ENT[kind], W = whereSql(E, where);
      const sel = [...by.map(p => `${E.col[p]} AS "${p}"`), 'COUNT(*) AS n', ...sum.map(p => `COALESCE(SUM(${E.col[p]}), 0) AS "${p}"`)].join(', ');
      const ord = order && E.col[order[0]] ? ` ORDER BY ${E.col[order[0]]} ${order[1] === 'desc' ? 'DESC' : 'ASC'}` : '';
      return st(`SELECT ${sel} FROM ${E.table}${W.parts.length ? ' WHERE ' + W.parts.join(' AND ') : ''}${by.length ? ' GROUP BY ' + by.map(p => E.col[p]).join(', ') : ''}${ord}${limit ? ' LIMIT ' + int(limit, 1, 1000) : ''}`)
        .all(...W.args).map(r => ({ ...r, ...Object.fromEntries(by.filter(p => E.type[p] === 'd').map(p => [p, r[p] || ''])) }));
    },
    put(kind, id, value) {
      const E = ENT[kind], it = { ...value, id, updated: Date.now() };
      const cs = E.cols.map(([, c]) => c);
      st(`INSERT INTO ${E.table} (${cs.join(', ')}) VALUES (${cs.map(() => '?').join(', ')}) ON CONFLICT(id) DO UPDATE SET ${cs.filter(c => c !== 'id').map(c => `${c} = excluded.${c}`).join(', ')}`)
        .run(...E.cols.map(([p, , t]) => toArg(t, it[p])));
      return it;
    },
    remove(kind, id) { return st(`DELETE FROM ${ENT[kind].table} WHERE id = ?`).run(id).changes > 0; },
    tx,
    objects() { return Object.fromEntries(st('SELECT key, value FROM cms_object').all().map(r => { try { return [r.key, JSON.parse(r.value)]; } catch { return [r.key, undefined]; } })); },
    setObjects(vals, who) { const now = Date.now(); tx(() => { for (const [k, v] of Object.entries(vals)) st('INSERT INTO cms_object (key, value, updated, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated = excluded.updated, updated_by = excluded.updated_by').run(k, JSON.stringify(v), now, who); }); },
    objectsMeta() { return Object.fromEntries(st('SELECT key, updated, updated_by FROM cms_object').all().map(r => [r.key, { updated: r.updated, by: r.updated_by }])); },
    audit(e) {
      st('INSERT INTO cms_audit (at, who, action, kind, ref, summary) VALUES (?, ?, ?, ?, ?, ?)').run(e.at, e.who, e.action, e.kind, e.ref || null, e.summary || null);
      if (Math.random() < 0.02) st('DELETE FROM cms_audit WHERE id <= (SELECT id FROM cms_audit ORDER BY id DESC LIMIT 1 OFFSET ?)').run(AUDIT_KEEP);
    },
    recent(n) { return st('SELECT at, who, action, kind, ref, summary FROM cms_audit ORDER BY id DESC LIMIT ?').all(n); },
    schema() { // cấu trúc database cho trang /object: bảng, cột, chỉ mục, số dòng
      const objs = st("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name LIKE 'cms\\_%' ESCAPE '\\' AND name NOT LIKE 'cms_post_fts_%' ORDER BY type, name").all();
      const tables = objs.filter(o => o.type === 'table').map(t => ({
        name: t.name, virtual: /VIRTUAL TABLE/i.test(t.sql || ''), withoutRowid: /WITHOUT ROWID/i.test(t.sql || ''),
        rows: st(`SELECT COUNT(*) AS n FROM "${t.name.replace(/"/g, '')}"`).get().n,
        columns: /VIRTUAL/i.test(t.sql || '') ? [] : db.prepare(`PRAGMA table_info("${t.name.replace(/"/g, '')}")`).all().map(c => ({ name: c.name, type: c.type, pk: !!c.pk, notnull: !!c.notnull, def: c.dflt_value })),
        indexes: objs.filter(o => o.type === 'index' && o.tbl_name === t.name).map(i => ({ name: i.name, sql: i.sql })),
      }));
      return { engine: 'SQLite ' + st('SELECT sqlite_version() AS v').get().v, fts, version: SCHEMA_VERSION, tables,
        views: objs.filter(o => o.type === 'view').map(v => ({ name: v.name, sql: v.sql })), triggers: objs.filter(o => o.type === 'trigger').map(v => v.name) };
    },
    migrate() { // bảng cms (kind, id, data JSON) của phiên bản 1 -> các bảng mới
      const old = st("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'cms'").get();
      let moved = 0;
      if (old) tx(() => {
        for (const r of db.prepare('SELECT kind, id, data, updated FROM cms').all()) {
          const E = ENT[r.kind]; if (!E) continue;
          let d; try { d = JSON.parse(r.data); } catch { continue; }
          const out = E.clean(d, d); if (out.error) continue;
          const it = { ...out.value, id: r.id }; this.put(r.kind, r.id, it); st(`UPDATE ${E.table} SET updated = ? WHERE id = ?`).run(r.updated, r.id); moved++;
        }
        db.exec('ALTER TABLE cms RENAME TO cms_v1_backup');
      });
      st("INSERT INTO cms_meta (key, value) VALUES ('schema', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(SCHEMA_VERSION);
      return moved;
    },
  };
}

// Bài đọc từ file JSON cũ: bản 1 có format md/html, bản 2 dùng format cho loại bài. Đưa về dạng bản 3.
function upPost(it) {
  const o = { ...it };
  if (MEDIA.includes(o.format)) { o.media = o.media || o.format; o.format = 'md'; }
  o.media = MEDIA.includes(o.media) ? o.media : 'article';
  o.format = o.format === 'html' ? 'html' : 'md';
  if (typeof o.bodyText !== 'string') o.bodyText = o.format === 'html' ? htmlText(o.body) : String(o.body || '');
  return o;
}

// ---- Kho dữ liệu JSON (khi máy không có SQLite): cùng các hàm như sqlRepo ----
function memRepo(dataDir) {
  const FILE = path.join(dataDir, 'cms.json');
  const data = Object.fromEntries(Object.keys(ENT).map(k => [k, new Map()]));
  let objs = {}, objMeta = {}, log = [];
  try {
    if (fs.existsSync && fs.existsSync(FILE)) {
      const all = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {};
      for (const k of Object.keys(ENT)) for (const it of all[k] || []) if (it && typeof it.id === 'string') data[k].set(it.id, k === 'post' ? upPost(it) : k === 'review' ? { ...cleanReview(it).value, id: it.id, updated: it.updated || 0 } : it);
      objs = all.object || {}; objMeta = all.objectMeta || {}; log = Array.isArray(all.audit) ? all.audit.slice(-AUDIT_KEEP) : [];
    }
  } catch (e) { console.warn('Không đọc được data/cms.json:', e && e.message); }
  let t = 0;
  const save = () => {
    if (!fs.renameSync) return; // bản chơi thử trong trình duyệt
    clearTimeout(t);
    t = setTimeout(() => {
      try {
        fs.mkdirSync(dataDir, { recursive: true });
        fs.writeFileSync(FILE + '.tmp', JSON.stringify({ ...Object.fromEntries(Object.keys(ENT).map(k => [k, [...data[k].values()]])), object: objs, objectMeta: objMeta, audit: log }));
        fs.renameSync(FILE + '.tmp', FILE);
      } catch (e) { console.error('Lưu data/cms.json thất bại', e); }
    }, 300);
  };
  const match = (v, cond) => {
    if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
      if ('ne' in cond && v === cond.ne) return false;
      if ('gte' in cond && !(v !== '' && v != null && v >= cond.gte)) return false;
      if ('lte' in cond && !(v !== '' && v != null && v <= cond.lte)) return false;
      if ('in' in cond && !cond.in.includes(v)) return false;
      return true;
    }
    return v === cond;
  };
  const filter = (kind, o, skip) => {
    const E = ENT[kind], words = o.q ? fold(o.q).match(/[\p{L}\p{N}]+/gu) || [] : [];
    return [...data[kind].values()].filter(it => Object.entries(o.where || {}).every(([k, c]) => k === skip || !E.col[k] || match(it[k], c))
      && (!words.length || words.every(w => E.search.some(p => fold(it[p]).includes(w)))));
  };
  const cmp = (a, b) => (a === b ? 0 : a === '' || a == null ? 1 : b === '' || b == null ? -1 : a < b ? -1 : 1);
  return {
    kind: 'json', fts: false,
    query(kind, o = {}) {
      const E = ENT[kind], all = filter(kind, o), sort = E.col[o.sort] ? o.sort : 'updated', sign = o.dir === 'asc' ? 1 : -1;
      all.sort((a, b) => { const c = cmp(a[sort], b[sort]); return c && (a[sort] === '' || b[sort] === '' ? c : c * sign) || cmp(a.id, b.id); });
      const per = int(o.per || 20, 1, 500), page = int(o.page || 1, 1, 1e6);
      const rows = all.slice((page - 1) * per, page * per).map(it => {
        if (o.full || !E.list) return { ...it };
        const r = Object.fromEntries(E.list.map(p => [p, it[p]])); if (E.excerpt) r.excerpt = String(it[E.excerpt] || '').slice(0, 180); return r;
      });
      const facets = {};
      for (const f of o.facets || []) { const m = {}; for (const it of filter(kind, o, f)) m[it[f] ?? ''] = (m[it[f] ?? ''] || 0) + 1; facets[f] = m; }
      return { rows, total: all.length, page, per, facets };
    },
    get(kind, id) { const it = data[kind].get(id); return it ? { ...it } : null; },
    find(kind, prop, value) { for (const it of data[kind].values()) if (it[prop] === value) return { ...it }; return null; },
    group(kind, { by = [], sum = [], where, order, limit } = {}) {
      const m = new Map();
      for (const it of filter(kind, { where })) {
        const key = JSON.stringify(by.map(p => it[p]));
        let g = m.get(key); if (!g) { g = { ...Object.fromEntries(by.map(p => [p, it[p] ?? ''])), n: 0, ...Object.fromEntries(sum.map(p => [p, 0])) }; m.set(key, g); }
        g.n++; for (const p of sum) g[p] += Number(it[p]) || 0;
      }
      let out = [...m.values()];
      if (order) out.sort((a, b) => cmp(a[order[0]], b[order[0]]) * (order[1] === 'desc' ? -1 : 1));
      return limit ? out.slice(0, limit) : out;
    },
    put(kind, id, value) { const it = { ...value, id, updated: Date.now() }; data[kind].set(id, it); save(); return { ...it }; },
    remove(kind, id) { const ok = data[kind].delete(id); if (ok) save(); return ok; },
    tx: fn => fn(),
    objects: () => ({ ...objs }),
    setObjects(vals, who) { const now = Date.now(); for (const [k, v] of Object.entries(vals)) { objs[k] = v; objMeta[k] = { updated: now, by: who }; } save(); },
    objectsMeta: () => ({ ...objMeta }),
    audit(e) { log.push(e); if (log.length > AUDIT_KEEP) log.splice(0, log.length - AUDIT_KEEP); save(); },
    recent: n => log.slice(-n).reverse(),
    schema: () => ({ engine: 'JSON (data/cms.json)', fts: false, version: SCHEMA_VERSION, views: [], triggers: [],
      tables: Object.entries(ENT).map(([k, E]) => ({ name: E.table, rows: data[k].size, columns: E.cols.map(([p, c, t]) => ({ name: c, type: t === 'i' ? 'INTEGER' : 'TEXT', pk: p === 'id', notnull: true })), indexes: [] })) }),
    migrate: () => 0,
  };
}

module.exports = function createCms(ctx) {
  const { db, dataDir, accounts, saves, online, adminUsers, adminKey, scrypt, dummySalt, authBlocked, authFail, ipOf, securityHeaders, isHttps } = ctx;

  let R;
  try { R = db ? sqlRepo(db) : memRepo(dataDir); } catch (e) { console.warn('Không dựng được bảng quản trị trong SQLite, dùng file JSON:', e && e.message); R = memRepo(dataDir); }
  try { const n = R.migrate(); if (n) console.log(`📦 Đã chuyển ${n} mục quản trị sang các bảng mới (bảng cũ giữ ở cms_v1_backup)`); } catch (e) { console.error('Chuyển dữ liệu quản trị thất bại', e); }

  // ---- Tham số ----
  let objCache = null; // đọc bảng cms_object một lần, xoá bộ đệm mỗi khi lưu
  const objectValues = () => objCache || (objCache = (() => { const stored = R.objects(); return Object.fromEntries([...OBJ_FIELDS].map(([k, f]) => { const v = cleanObject(f, stored[k]); return [k, v === undefined ? f.def : v]; })); })());
  const pick = (vals, prefix) => Object.fromEntries(Object.entries(vals).filter(([k]) => k.startsWith(prefix + '.')).map(([k, v]) => [k.slice(prefix.length + 1), v]));
  const applyGame = () => { try { if (ctx.applyGameConfig) ctx.applyGameConfig(pick(objectValues(), 'game')); } catch (e) { console.error('Áp tham số game thất bại', e); } };
  applyGame();

  const audit = (who, action, kind, ref, summary) => { try { R.audit({ at: Date.now(), who, action, kind, ref, summary: summary ? String(summary).slice(0, 200) : null }); } catch (e) { console.error('Ghi nhật ký thất bại', e); } };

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
  const params = req => { try { return new URL(req.url, 'http://x').searchParams; } catch { return new URLSearchParams(); } };

  // ---- Danh sách có trang, lọc, sắp xếp, tìm kiếm ----
  function listQuery(kind, sp) {
    const E = ENT[kind], where = {};
    for (const [f, allowed] of Object.entries(E.filters)) {
      const v = str(sp.get(f) || '', 60);
      if (v && (!allowed || allowed.includes(v))) where[f] = v;
    }
    if (kind === 'post') {
      const from = str(sp.get('from') || '', 10), to = str(sp.get('to') || '', 10);
      if (isDate(from) || isDate(to)) where.publishAt = { ...(isDate(from) ? { gte: from } : {}), ...(isDate(to) ? { lte: to } : {}) };
    }
    if (kind === 'product' && sp.get('low') === '1') where.stock = { lte: 3 };
    return R.query(kind, {
      q: str(sp.get('q') || '', 80), where,
      sort: E.sorts.includes(sp.get('sort')) ? sp.get('sort') : (kind === 'metric' ? 'week' : 'updated'),
      dir: sp.get('dir') === 'asc' ? 'asc' : 'desc',
      page: int(sp.get('page') || 1, 1, 1e6), per: int(sp.get('per') || objectValues()['ui.pageSize'], 1, 200),
      facets: E.facets,
    });
  }

  // ---- Người dùng: tài khoản + nhân vật trong game ----
  const accOfToken = () => new Map([...accounts.values()].filter(a => a.token).map(a => [a.token, a]));
  const onlineTokens = () => new Set([...online.values()].map(c => c.d.token));
  function userRow(d, acc, on) {
    return {
      token: d.token, name: d.name || '', account: acc ? acc.user : null, admin: !!(acc && adminUsers.has(acc.user.toLowerCase())),
      gold: d.gold | 0, role: oneOf(d.role, ROLES, 'player'), title: d.title || '', bio: d.bio || '', banned: !!d.banned,
      likes: (d.likes || []).length, online: on.has(d.token), lastSeen: d.lastSeen || 0, created: acc ? acc.created : 0,
      status: d.status || '', drinks: d.drinks | 0,
    };
  }
  function users(sp) {
    const accs = accOfToken(), on = onlineTokens(), key = fold(str(sp.get('q') || '', 40));
    const role = oneOf(sp.get('role'), ROLES, ''), state = sp.get('state');
    const base = Object.values(saves).filter(d => d && d.name && (!key || fold(d.name).includes(key) || (accs.get(d.token) && fold(accs.get(d.token).user).includes(key))))
      .map(d => userRow(d, accs.get(d.token), on));
    const facets = { role: {}, state: { online: 0, banned: 0, account: 0 } };
    for (const u of base) {
      if (!state || (state === 'online' ? u.online : state === 'banned' ? u.banned : !!u.account)) facets.role[u.role] = (facets.role[u.role] || 0) + 1;
      if (!role || u.role === role) { if (u.online) facets.state.online++; if (u.banned) facets.state.banned++; if (u.account) facets.state.account++; }
    }
    const rows = base.filter(u => (!role || u.role === role) && (!state || (state === 'online' ? u.online : state === 'banned' ? u.banned : state === 'account' ? !!u.account : true)));
    const sort = ['lastSeen', 'gold', 'name', 'likes', 'drinks'].includes(sp.get('sort')) ? sp.get('sort') : 'lastSeen', sign = sp.get('dir') === 'asc' ? 1 : -1;
    rows.sort((a, b) => (a[sort] > b[sort] ? 1 : a[sort] < b[sort] ? -1 : 0) * sign);
    const per = int(sp.get('per') || objectValues()['ui.pageSize'], 1, 200), page = int(sp.get('page') || 1, 1, 1e6);
    return { rows: rows.slice((page - 1) * per, page * per), total: rows.length, page, per, facets };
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
    return { value: userRow(d, accOfToken().get(token), onlineTokens()) };
  }

  // ---- Tổng quan: mọi con số lấy bằng truy vấn gộp (GROUP BY) trên chỉ mục ----
  function overview() {
    const today = vnDay(), mon = mondayOf(today), sun = addDays(mon, 6), vals = objectValues();
    const status = R.group('post', { by: ['status'] });
    const thisWeek = { publishAt: { gte: mon, lte: sun } };
    const done = R.group('post', { by: ['media'], where: { ...thisWeek, status: 'published' } });
    const planned = R.group('post', { by: ['media'], where: { ...thisWeek, status: { ne: 'published' } } });
    const cnt = (rows, kind) => rows.filter(r => (kind === 'video' ? r.media === 'video' : r.media !== 'video')).reduce((s, r) => s + r.n, 0);
    const series = R.group('metric', { by: ['week'], sum: ['views', 'clicks', 'followers', 'newFollowers', 'orders', 'posts'], order: ['week', 'desc'], limit: 12 }).reverse();
    const firstWeek = series.length ? series[0].week : today;
    const heatFrom = addDays(mon, -7 * 11);
    let sales = null;
    if (ctx.gameOn) try { const r = ctx.salesReport(); sales = { today: r.today, week: r.week, top: r.top, cats: r.cats }; } catch { /* không có báo cáo bán hàng */ }
    return {
      today, week: { from: mon, to: sun },
      posts: { total: status.reduce((s, r) => s + r.n, 0), byStatus: Object.fromEntries(POST_STATUS.map(s => [s, (status.find(r => r.status === s) || { n: 0 }).n])) },
      goals: {
        articles: { done: cnt(done, 'article'), planned: cnt(planned, 'article'), target: vals['goals.articles'] },
        videos: { done: cnt(done, 'video'), planned: cnt(planned, 'video'), target: vals['goals.videos'] },
        views: { done: series.length && series[series.length - 1].week === mon ? series[series.length - 1].views : 0, target: vals['goals.views'] },
      },
      platforms: R.group('post', { by: ['platform'] }).map(r => ({ platform: r.platform, n: r.n })),
      topics: R.group('post', { by: ['topic'] }).map(r => ({ topic: r.topic, n: r.n })),
      reach: R.group('metric', { by: ['platform'], sum: ['views', 'clicks', 'newFollowers'], where: { week: { gte: firstWeek } } }),
      heat: { from: heatFrom, days: R.group('post', { by: ['publishAt'], where: { publishAt: { gte: heatFrom, lte: sun } } }).map(r => [r.publishAt, r.n]) },
      upcoming: R.query('post', { where: { publishAt: { gte: today }, status: { ne: 'published' } }, sort: 'publishAt', dir: 'asc', per: 6 }).rows
        .map(({ id, title, platform, media, publishAt, status: s }) => ({ id, title, platform, media, publishAt, status: s })),
      products: Object.fromEntries(R.group('product', { by: ['status'], sum: ['stock'] }).map(r => [r.status, { n: r.n, stock: r.stock }])),
      lowStock: R.query('product', { where: { status: 'active', stock: { lte: 3 } }, sort: 'stock', dir: 'asc', per: 5 }).rows.map(({ id, name, stock }) => ({ id, name, stock })),
      users: { characters: Object.keys(saves).length, accounts: accounts.size, online: online.size, banned: Object.values(saves).filter(d => d && d.banned).length },
      series, sales, gameOn: !!ctx.gameOn, activity: R.recent(10), store: R.kind, blog: blogOverview(today),
      feedbackUnread: (() => { try { return ctx.feedback ? ctx.feedback.list().filter(x => !x.read).length : 0; } catch { return 0; } })(),
    };
  }
  // Blog trên website: bài đã lên, bài của đội chờ Giang duyệt, bài đội đang sửa, bài sắp đăng
  function blogOverview(today) {
    const rl = reviewList();
    const web = allRows('post', { where: { platform: 'web', status: { in: ['scheduled', 'published'] } } });
    const cmsUp = web.filter(x => x.publishAt > today)
      .map(x => ({ title: x.title, date: x.publishAt, source: 'cms', state: 'scheduled', id: x.id }));
    return {
      cms: web.filter(x => x.status === 'published' && (!x.publishAt || x.publishAt <= today)).length,
      repo: rl.filter(x => x.live).length,
      pending: rl.filter(x => x.state === 'pending').sort((a, b) => a.deadline.localeCompare(b.deadline)).map(x => ({ slug: x.slug, title: x.title, date: x.date, deadline: x.deadline, rev: x.rev })),
      working: rl.filter(x => x.state === 'changes' || x.state === 'approved').map(x => ({ slug: x.slug, title: x.title, date: x.publishOn, state: x.state })),
      upcoming: [...rl.filter(x => x.state === 'scheduled').map(x => ({ slug: x.slug, title: x.title, date: x.publishOn, source: 'repo', state: 'scheduled' })), ...cmsUp].sort((a, b) => a.date.localeCompare(b.date)),
    };
  }
  // Mọi dòng khớp điều kiện (đọc từng trang 500 dòng)
  function allRows(kind, o = {}) {
    const out = [];
    for (let page = 1; ; page++) {
      const r = R.query(kind, { ...o, sort: 'updated', dir: 'desc', per: 500, page, full: true });
      out.push(...r.rows);
      if (out.length >= r.total || !r.rows.length) return out;
    }
  }

  // ---- Duyệt bài của đội nội dung (bài trong repo, web/content/blog) ----
  // Đội viết bài với status: review và ngày đăng dự kiến. Giang góp ý, bấm Duyệt hoặc Yêu cầu sửa ở /quan-tri.
  // Duyệt kèm góp ý: đội sửa theo góp ý rồi mới đổi status: scheduled. Bài chỉ lên web khi đã duyệt, đội đã lên lịch,
  // và đã qua ngày đăng, đồng thời ngày đăng cách ngày duyệt ít nhất 7 ngày (duyệt trước 1 tuần).
  function reviewState(p, today = vnDay()) {
    const r = R.get('review', p.slug);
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
    const today = vnDay();
    return repoAll().map(p => {
      const st = reviewState(p, today);
      return { slug: p.slug, title: p.title, description: p.description, date: p.date, tag: p.tag, keywords: p.keywords, cover: p.cover || '', status: p.status, rev: p.rev || 1,
        minutes: p.minutes, html: content.clean(p.html), state: st.state, live: st.live, publishOn: st.publishOn, deadline: st.deadline,
        comments: st.review ? st.review.comments : [], approvedOn: st.review && st.review.decision === 'approved' ? st.review.approvedOn : '' };
    }).sort((a, b) => b.date.localeCompare(a.date));
  }
  function decide(b, who) {
    const slug = str(b.slug, 120), action = oneOf(b.action, ['comment', 'approve', 'changes'], ''), text = str(b.text, 4000);
    const p = repoAll().find(x => x.slug === slug);
    if (!p) return { code: 404, error: 'Không tìm thấy bài.' };
    if (!action) return { error: 'Thao tác không hợp lệ.' };
    if (action !== 'approve' && !text) return { error: 'Hãy ghi góp ý.' };
    const old = R.get('review', slug) || { decision: '', rev: 0, approvedOn: '', comments: [] };
    const it = { ...old, comments: [...(old.comments || [])] };
    if (text || action !== 'comment') it.comments.push({ at: Date.now(), user: who, rev: p.rev || 1, kind: action, text });
    if (action === 'approve') { it.decision = 'approved'; it.rev = p.rev || 1; it.approvedOn = vnDay(); }
    if (action === 'changes') { it.decision = 'changes'; it.rev = p.rev || 1; it.approvedOn = ''; }
    const saved = R.put('review', slug, cleanReview(it).value);
    audit(who, action === 'comment' ? 'comment' : action, 'review', slug, (action === 'approve' ? 'Duyệt bài: ' : action === 'changes' ? 'Yêu cầu sửa: ' : 'Góp ý: ') + p.title);
    return { value: { ...saved, slug, ...reviewState(p) } };
  }
  // Cho đội nội dung (đọc bằng khoá riêng, xem server.js): bài nào đã duyệt, cần sửa, góp ý gì
  function reviewFeed() {
    return reviewList().filter(x => x.status || x.comments.length).map(({ html, description, keywords, cover, minutes, ...x }) => x);
  }

  // ---- Ảnh, video tải lên cho bài viết ----
  const UP_DIR = path.join(dataDir, 'uploads');
  function upload(req, res, who) {
    const declared = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (!UPLOAD_TYPES[declared]) { req.resume(); return json(res, req, 415, { error: 'Chỉ nhận ảnh JPG, PNG, WebP, GIF, AVIF hoặc video MP4, WebM.' }); }
    const max = UPLOAD_MAX[declared.split('/')[0]];
    if (Number(req.headers['content-length']) > max) { req.resume(); return json(res, req, 413, { error: `File quá lớn (tối đa ${Math.round(max / 1048576)} MB).` }); }
    const month = vnDay().slice(0, 7);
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
          audit(who, 'upload', 'media', `/uploads/${month}/${file}`, `Tải lên ${type.startsWith('video') ? 'video' : 'ảnh'} ${Math.round(size / 1024)} KB`);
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

  // ---- Ghi: một mục, xoá, hàng loạt ----
  function saveItem(kind, b, who) {
    const E = ENT[kind];
    const id = typeof b.id === 'string' && ID_RE.test(b.id) ? b.id : null;
    const old = id ? R.get(kind, id) : null;
    if (id && !old && kind !== 'metric') return { code: 404, error: 'Không tìm thấy mục cần sửa.' };
    const out = E.clean(old ? { ...old, ...b } : b, old); // sửa một phần: ô không gửi lên giữ giá trị cũ
    if (out.error) return { code: 400, error: out.error };
    const newKey = out.id || id || newId();
    if (kind === 'post') { // đường dẫn bài viết không được trùng, kể cả với bài của đội nội dung trong repo
      const dup = R.find('post', 'slug', out.value.slug);
      if ((dup && dup.id !== newKey) || repoAll().some(x => x.slug === out.value.slug)) out.value.slug = `${out.value.slug}-${newId().slice(0, 4)}`;
    }
    const it = R.put(kind, newKey, out.value);
    audit(who, old ? 'update' : 'create', kind, newKey, kind === 'metric' ? `Số liệu ${it.platform} tuần ${it.week}` : it[E.name]);
    return { value: it };
  }
  function bulk(kind, b, who) {
    const E = ENT[kind];
    const ids = Array.isArray(b.ids) ? [...new Set(b.ids.filter(x => typeof x === 'string' && ID_RE.test(x)))].slice(0, 200) : [];
    if (!ids.length) return { code: 400, error: 'Chưa chọn mục nào.' };
    if (b.action === 'delete') {
      const n = R.tx(() => ids.reduce((s, id) => s + (R.remove(kind, id) ? 1 : 0), 0));
      audit(who, 'delete', kind, null, `Xoá ${n} ${E.label}`);
      return { value: { changed: n } };
    }
    const field = typeof b.field === 'string' && Object.prototype.hasOwnProperty.call(E.bulk, b.field) ? b.field : null;
    if (b.action !== 'set' || !field || !E.bulk[field].includes(b.value)) return { code: 400, error: 'Thao tác không hợp lệ.' };
    const n = R.tx(() => ids.reduce((s, id) => {
      const old = R.get(kind, id); if (!old) return s;
      const out = E.clean({ ...old, [field]: b.value }, old); if (out.error) return s;
      R.put(kind, id, out.value); return s + 1;
    }, 0));
    audit(who, 'bulk', kind, null, `Đổi ${field} = ${b.value} cho ${n} ${E.label}`);
    return { value: { changed: n } };
  }
  function saveObjects(b, who) {
    const input = b && typeof b.values === 'object' && b.values ? b.values : {};
    const clean = {}, errors = {};
    for (const [k, v] of Object.entries(input).slice(0, 100)) {
      const f = OBJ_FIELDS.get(k); if (!f) continue;
      const c = cleanObject(f, v, true);
      if (c === undefined) errors[k] = objectHint(f); else clean[k] = c;
    }
    if (Object.keys(errors).length) return { code: 400, error: 'Có tham số không hợp lệ.', errors };
    const before = objectValues(), changed = Object.keys(clean).filter(k => JSON.stringify(before[k]) !== JSON.stringify(clean[k]));
    if (changed.length) {
      R.setObjects(Object.fromEntries(changed.map(k => [k, clean[k]])), who); objCache = null;
      audit(who, 'objects', 'object', null, `Đổi ${changed.length} tham số: ${changed.map(k => OBJ_FIELDS.get(k).label).join(', ')}`);
      if (changed.some(k => k.startsWith('game.'))) applyGame();
    }
    return { value: { changed, values: objectValues(), meta: R.objectsMeta() } };
  }

  // ---- Định tuyến ----
  async function handle(req, res, p) {
    // API công khai cho trang web (blog, cửa hàng, hồ sơ người chơi, thông tin quán). Chỉ GET, chỉ dữ liệu đã công bố.
    if (p.startsWith('/api/public/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, req, 405, { error: 'Method not allowed' });
      if (p === '/api/public/posts') return json(res, req, 200, R.query('post', { where: { status: 'published', platform: 'web' }, sort: 'publishAt', dir: 'desc', per: 200, full: true }).rows
        .map(({ id, title, slug, lang, topic, publishAt, body, seoTitle, seoDesc, keywords, mediaUrl }) => ({ id, title, slug, lang, topic, publishAt, body, seoTitle, seoDesc, keywords, mediaUrl })));
      if (p === '/api/public/products') return json(res, req, 200, R.query('product', { where: { status: { ne: 'hidden' } }, sort: 'name', dir: 'asc', per: 500, full: true }).rows
        .map(({ id, name, category, price, status, description, imageUrl }) => ({ id, name, category, price, status, description, imageUrl })));
      if (p === '/api/public/site') { const v = objectValues(); return json(res, req, 200, Object.fromEntries([...OBJ_FIELDS.values()].filter(f => f.pub).map(f => [f.key.split('.')[1], v[f.key]]))); }
      if (p === '/api/public/profile') {
        const name = (params(req).get('name') || '').toLowerCase().slice(0, 40);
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
      audit(user, 'login', 'session', null, 'Đăng nhập trang quản trị');
      return json(res, req, 200, { ok: true, user }, { 'Set-Cookie': cookie(req, sid, SESSION_MS / 1000) });
    }

    const admin = adminOf(req);
    if (!admin) return json(res, req, 401, { error: 'Cần đăng nhập.' });
    const who = admin.user, sp = params(req);

    if (p === '/api/cms/me') return json(res, req, 200, { user: who, gameOn: !!ctx.gameOn, ui: pick(objectValues(), 'ui'), brand: pick(objectValues(), 'brand') });
    if (p === '/api/cms/ops' && !write) return json(res, req, 200, ctx.opsStatus ? await ctx.opsStatus() : {});
    if (p === '/api/cms/media' && !write) return json(res, req, 200, listMedia());
    if (p === '/api/cms/upload' && write) return upload(req, res, who);
    if (p === '/api/cms/feedback' && !write) return json(res, req, 200, ctx.feedback ? { items: ctx.feedback.list(), ...ctx.feedback.status() } : { items: [] });
    if (p === '/api/cms/feedback/read' && write && ctx.feedback) { const r = await readBody(req); return json(res, req, r.v && ctx.feedback.markRead(str(r.v.id, 40)) ? 200 : 404, { ok: true }); }
    if (p.startsWith('/api/cms/feedback/file/') && !write && ctx.feedback) {
      const [, id, name] = p.slice('/api/cms/feedback/file'.length).split('/');
      const f = ctx.feedback.file(id || '', name || '');
      if (!f) return json(res, req, 404, { error: 'Không có ảnh.' });
      res.writeHead(200, { 'Content-Type': f.type, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src 'self'" });
      return void fs.createReadStream(f.file).pipe(res);
    }
    if (p === '/api/cms/review' && !write) return json(res, req, 200, reviewList());
    if (p === '/api/cms/review/decide' && write) {
      const r = await readBody(req);
      if (!r.v) return json(res, req, 400, { error: 'Dữ liệu không hợp lệ.' });
      const out = decide(r.v, who);
      return out.error ? json(res, req, out.code || 400, { error: out.error }) : json(res, req, 200, out.value);
    }
    if (p === '/api/cms/logout' && write) {
      const m = ADMIN_RE.exec(String(req.headers.cookie || '')); if (m) adminSessions.delete(m[1]);
      return json(res, req, 200, { ok: true }, { 'Set-Cookie': cookie(req, '0'.repeat(64), 0) });
    }
    if (p === '/api/cms/overview' && !write) return json(res, req, 200, overview());
    if (p === '/api/cms/activity' && !write) return json(res, req, 200, R.recent(int(sp.get('limit') || 30, 1, 200)));
    if (p === '/api/cms/schema' && !write) return json(res, req, 200, R.schema());
    if (p === '/api/cms/objects' && !write) return json(res, req, 200, { groups: OBJECT_SCHEMA, values: objectValues(), defaults: OBJ_DEFAULTS, meta: R.objectsMeta() });
    if (p.startsWith('/api/cms/users') && !ctx.gameOn) return json(res, req, 404, { error: 'Game đang tắt.' });
    if (p === '/api/cms/users' && !write) return json(res, req, 200, users(sp));

    const m = /^\/api\/cms\/(posts|products|metrics|users|objects)(?:\/(get|save|delete|bulk))?$/.exec(p);
    if (!m) return json(res, req, 404, { error: 'Not found' });
    const kind = { posts: 'post', products: 'product', metrics: 'metric', users: 'user', objects: 'object' }[m[1]];
    if (!write) {
      if (kind === 'user' || kind === 'object') return json(res, req, 404, { error: 'Not found' });
      if (m[2] === 'get') {
        const it = R.get(kind, String(sp.get('id') || ''));
        if (!it) return json(res, req, 404, { error: 'Không tìm thấy.' });
        return json(res, req, 200, kind === 'post' && it.format !== 'html' ? { ...it, bodyHtml: content.mdToHtml(it.body) } : it); // bài Markdown cũ: trình soạn thảo mở bản HTML
      }
      if (m[2]) return json(res, req, 405, { error: 'Method not allowed' });
      return json(res, req, 200, listQuery(kind, sp));
    }
    const r = await readBody(req);
    if (r.tooBig) return json(res, req, 413, { error: 'Nội dung quá dài.' });
    if (!r.v) return json(res, req, 400, { error: 'Dữ liệu không hợp lệ.' });
    const b = r.v;
    const reply = out => (out.error ? json(res, req, out.code || 400, { error: out.error, errors: out.errors }) : json(res, req, 200, out.value));

    if (kind === 'object') return m[2] === 'save' ? reply(saveObjects(b, who)) : json(res, req, 404, { error: 'Not found' });
    if (kind === 'user') {
      if (m[2] !== 'save') return json(res, req, 404, { error: 'Not found' });
      const out = saveUser(b);
      if (!out.error) audit(who, 'update', 'user', out.value.name, `Sửa hồ sơ ${out.value.name}`);
      return reply(out);
    }
    if (m[2] === 'bulk') return reply(bulk(kind, b, who));
    if (m[2] === 'delete') {
      const id = typeof b.id === 'string' && ID_RE.test(b.id) ? b.id : '';
      const old = id ? R.get(kind, id) : null;
      if (!old || !R.remove(kind, id)) return json(res, req, 404, { ok: false });
      audit(who, 'delete', kind, id, old[ENT[kind].name]);
      return json(res, req, 200, { ok: true });
    }
    if (m[2] === 'save') return reply(saveItem(kind, b, who));
    return json(res, req, 404, { error: 'Not found' });
  }

  return {
    handle,
    matches: p => p.startsWith('/api/cms/') || p.startsWith('/api/public/'),
    posts: () => allRows('post'),
    products: () => allRows('product'),
    reviewState, reviewFeed,
    store: R.kind,
  };
};
module.exports.ROLES = ROLES;
module.exports.OBJECT_SCHEMA = OBJECT_SCHEMA;
module.exports._repos = { sqlRepo, memRepo }; // cho test/cms.js so sánh hai kho dữ liệu
