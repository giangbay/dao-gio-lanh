// Góp ý của khách (trang /gop-y): tên, số điện thoại, nội dung, tối đa 2 ảnh.
// - Lưu mỗi góp ý trong DATA_DIR/feedback/<id>/ (data.json + ảnh), trang /quan-tri đọc ở mục Góp ý.
// - Gửi mail tới FEEDBACK_TO (mặc định toidencafe@gmail.com) qua Gmail SMTP khi máy chủ có
//   GMAIL_USER và GMAIL_APP_PASSWORD (mật khẩu ứng dụng, đặt trong DATA_DIR/pos.env). Thiếu thì chỉ lưu.
// Chống lạm dụng: cùng nguồn, ô bẫy cho bot, giới hạn 5 lần/giờ mỗi IP, ảnh nhận diện theo byte đầu.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const MAX_BODY = 7 * 1024 * 1024;
const IMG_MAX = 3 * 1024 * 1024;
const IMG_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g;
const str = (v, max) => (typeof v === 'string' ? v.replace(CTRL, '').trim().slice(0, max) : '');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ID_RE = /^\d{8}-[0-9a-f]{12}$/;

function sniff(b) {
  if (b.length < 12) return '';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return '';
}
// Số điện thoại Việt Nam: bỏ khoảng trắng, dấu chấm, gạch; +84/84 đổi thành 0; 10 chữ số bắt đầu bằng 0
function normPhone(v) {
  let d = String(v || '').replace(/[\s.\-()]/g, '');
  if (d.startsWith('+84')) d = '0' + d.slice(3); else if (/^84\d{9}$/.test(d)) d = '0' + d.slice(2);
  return /^0\d{9}$/.test(d) ? d : '';
}
const fmtPhone = d => d.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
const vnTime = t => new Date(t + 7 * 3600e3).toISOString().replace('T', ' ').slice(0, 16);

module.exports = function createFeedback({ dataDir, ipOf, securityHeaders, env = process.env }) {
  const DIR = path.join(dataDir, 'feedback');
  const TO = env.FEEDBACK_TO || 'toidencafe@gmail.com';
  const recent = new Map(); // ip -> [thời điểm gửi]
  setInterval(() => { const t = Date.now() - 3600e3; for (const [k, v] of recent) { const n = v.filter(x => x > t); if (n.length) recent.set(k, n); else recent.delete(k); } }, 600000).unref?.();

  let transport = null;
  function mailer() {
    if (transport !== null) return transport;
    if (!env.GMAIL_USER || !env.GMAIL_APP_PASSWORD) return (transport = false);
    try {
      transport = require('nodemailer').createTransport({ service: 'gmail', auth: { user: env.GMAIL_USER, pass: String(env.GMAIL_APP_PASSWORD).replace(/\s/g, '') } });
    } catch (e) { console.error('Không tạo được bộ gửi mail', e && e.message); transport = false; }
    return transport;
  }

  function reply(req, res, code, obj) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...securityHeaders(req) });
    res.end(JSON.stringify(obj));
  }
  function readBody(req) {
    return new Promise(resolve => {
      if (Number(req.headers['content-length']) > MAX_BODY) { req.resume(); return resolve({ tooBig: true }); }
      let size = 0; const chunks = [];
      req.on('data', d => { size += d.length; if (size <= MAX_BODY) chunks.push(d); });
      req.on('end', () => { if (size > MAX_BODY) return resolve({ tooBig: true }); try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8')); resolve(v && typeof v === 'object' && !Array.isArray(v) ? { v } : { bad: true }); } catch { resolve({ bad: true }); } });
      req.on('error', () => resolve({ bad: true }));
    });
  }
  function sameOrigin(req) {
    try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
  }

  function save(rec, imgs) {
    const dir = path.join(DIR, rec.id);
    fs.mkdirSync(dir, { recursive: true });
    imgs.forEach((im, i) => fs.writeFileSync(path.join(dir, `${i + 1}.${IMG_TYPES[im.type]}`), im.buf));
    fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify(rec));
  }
  function update(id, patch) {
    const f = path.join(DIR, id, 'data.json');
    try { const rec = { ...JSON.parse(fs.readFileSync(f, 'utf8')), ...patch }; fs.writeFileSync(f, JSON.stringify(rec)); return rec; } catch { return null; }
  }

  async function sendMail(rec, imgs) {
    const t = mailer();
    if (!t) return { mailed: false, mailError: 'Chưa cấu hình GMAIL_USER / GMAIL_APP_PASSWORD' };
    const phone = fmtPhone(rec.phone);
    const html = `<div style="font-family:Arial,sans-serif;max-width:560px;color:#1f2a24">
<h2 style="margin:0 0 4px">Góp ý mới cho Cafe 448</h2>
<p style="color:#667;margin:0 0 16px;font-size:13px">Gửi từ cafe448.com/gop-y · ${esc(vnTime(rec.at))} (giờ Việt Nam)</p>
<table style="font-size:14px;border-collapse:collapse;width:100%">
<tr><td style="padding:6px 0;color:#667;width:120px">Tên</td><td style="padding:6px 0"><b>${esc(rec.name)}</b></td></tr>
<tr><td style="padding:6px 0;color:#667">Số điện thoại</td><td style="padding:6px 0"><a href="tel:${esc(rec.phone)}">${esc(phone)}</a></td></tr>
</table>
<p style="color:#667;font-size:13px;margin:16px 0 4px">Nội dung góp ý</p>
<div style="background:#f6f3ea;border-radius:8px;padding:12px 14px;font-size:14px;line-height:1.6;white-space:pre-wrap">${esc(rec.message)}</div>
${imgs.length ? `<p style="color:#667;font-size:13px;margin:16px 0 6px">Ảnh khách gửi kèm (${imgs.length})</p>${imgs.map((_, i) => `<img src="cid:anh${i + 1}" width="240" style="border-radius:8px;margin-right:8px">`).join('')}` : ''}
<p style="font-size:13px;color:#667;margin-top:16px">Bấm vào số điện thoại để gọi lại cho khách. Góp ý cũng được lưu trong trang quản trị, mục Góp ý.</p></div>`;
    const text = `Góp ý mới cho Cafe 448 (${vnTime(rec.at)})\nTên: ${rec.name}\nSố điện thoại: ${phone}\nNội dung:\n${rec.message}\nẢnh gửi kèm: ${imgs.length}`;
    try {
      await t.sendMail({
        from: `"Website Cafe 448" <${env.GMAIL_USER}>`, to: TO, subject: `Góp ý mới từ khách · ${rec.name} · ${phone}`, text, html,
        attachments: imgs.map((im, i) => ({ filename: `anh-khach-${i + 1}.${IMG_TYPES[im.type]}`, content: im.buf, contentType: im.type, cid: `anh${i + 1}` })),
      });
      return { mailed: true, mailError: '' };
    } catch (e) {
      console.error('Gửi mail góp ý thất bại', e && e.message);
      return { mailed: false, mailError: String(e && e.message || e).slice(0, 200) };
    }
  }

  async function submit(req, res) {
    if (req.method !== 'POST') return reply(req, res, 405, { error: 'Method not allowed' });
    if (!sameOrigin(req) || req.headers['x-feedback'] !== '1') return reply(req, res, 403, { error: 'Yêu cầu không hợp lệ.' });
    const ip = ipOf(req), now = Date.now();
    const mine = (recent.get(ip) || []).filter(x => x > now - 3600e3);
    if (mine.length >= 5) return reply(req, res, 429, { error: 'Bạn đã gửi nhiều góp ý trong một giờ. Hãy thử lại sau hoặc gọi hotline 0348 211 711.' });
    const r = await readBody(req);
    if (r.tooBig) return reply(req, res, 413, { error: 'Ảnh quá lớn. Mỗi ảnh tối đa 3 MB.' });
    if (!r.v) return reply(req, res, 400, { error: 'Dữ liệu không hợp lệ.' });
    const b = r.v;
    if (str(b.website, 200)) return reply(req, res, 200, { ok: true }); // ô bẫy: người thật không thấy ô này
    const name = str(b.name, 80), phone = normPhone(b.phone), message = str(b.message, 3000);
    const errors = {};
    if (!name) errors.name = 'Hãy cho quán biết tên của bạn.';
    if (!phone) errors.phone = 'Số điện thoại chưa đúng (10 số, ví dụ 0912 345 678).';
    if (message.length < 5) errors.message = 'Hãy viết góp ý của bạn (ít nhất vài chữ).';
    const raw = Array.isArray(b.images) ? b.images : [];
    if (raw.length > 2) errors.images = 'Chỉ gửi được tối đa 2 ảnh.';
    const imgs = [];
    for (const s of raw.slice(0, 2)) {
      const m = typeof s === 'string' && /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(s);
      const buf = m ? Buffer.from(m[1], 'base64') : null;
      const type = buf ? sniff(buf) : '';
      if (!type || !IMG_TYPES[type]) { errors.images = 'Ảnh phải là JPG, PNG hoặc WEBP.'; break; }
      if (buf.length > IMG_MAX) { errors.images = 'Mỗi ảnh tối đa 3 MB.'; break; }
      imgs.push({ buf, type });
    }
    if (Object.keys(errors).length) return reply(req, res, 400, { error: 'Bạn kiểm tra lại các ô được đánh dấu nhé.', errors });
    mine.push(now); recent.set(ip, mine);
    const day = vnTime(now).slice(0, 10).replace(/-/g, '');
    const rec = { id: `${day}-${crypto.randomBytes(6).toString('hex')}`, at: now, name, phone, message, images: imgs.map((im, i) => `${i + 1}.${IMG_TYPES[im.type]}`), mailed: false, mailError: '', read: false };
    try { save(rec, imgs); } catch (e) { console.error('Lưu góp ý thất bại', e); return reply(req, res, 500, { error: 'Chưa gửi được, bạn thử lại sau ít phút nhé.' }); }
    reply(req, res, 200, { ok: true });
    const m1 = await sendMail(rec, imgs);
    update(rec.id, m1);
  }

  function list() {
    const out = [];
    try {
      for (const id of fs.readdirSync(DIR).filter(x => ID_RE.test(x)).sort().reverse().slice(0, 300)) {
        try { out.push(JSON.parse(fs.readFileSync(path.join(DIR, id, 'data.json'), 'utf8'))); } catch { /* bỏ bản hỏng */ }
      }
    } catch { /* chưa có góp ý */ }
    return out.sort((a, b) => b.at - a.at);
  }
  function file(id, name) {
    if (!ID_RE.test(id) || !/^[12]\.(?:jpg|png|webp)$/.test(name)) return null;
    const f = path.join(DIR, id, name);
    return fs.existsSync(f) ? { file: f, type: Object.keys(IMG_TYPES).find(k => IMG_TYPES[k] === name.split('.')[1]) } : null;
  }
  const markRead = id => (ID_RE.test(id) ? update(id, { read: true }) : null);
  const status = () => ({ to: TO, mailReady: !!(env.GMAIL_USER && env.GMAIL_APP_PASSWORD) });

  return { submit, list, file, markRead, status, matches: p => p === '/api/feedback' };
};
module.exports.normPhone = normPhone;
