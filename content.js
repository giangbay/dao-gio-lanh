// Nội dung bài viết: lọc HTML từ trình soạn thảo (/quan-tri) cho an toàn, đổi Markdown cũ sang HTML,
// và chuyển bài đã đăng trong /quan-tri thành dạng bài blog để máy chủ ghép với bài trong repo (web/content/blog).
'use strict';
const sanitizeHtml = require('sanitize-html');
const { marked } = require('marked');

const YT_HOSTS = ['www.youtube-nocookie.com', 'www.youtube.com', 'youtube.com'];
const isLocalMedia = s => /^\/uploads\/[0-9]{4}-[0-9]{2}\/[0-9a-f]{20}\.(?:webp|jpe?g|png|gif|avif|mp4|webm)$/.test(s);
const isSafeSrc = s => isLocalMedia(s) || /^https:\/\/[^\s"'<>]+$/.test(s);

const OPTS = {
  allowedTags: ['p', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'code', 'pre', 'a', 'ul', 'ol', 'li', 'blockquote', 'hr', 'br',
    'img', 'figure', 'figcaption', 'video', 'source', 'iframe', 'div', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading', 'decoding'],
    video: ['src', 'poster', 'controls', 'playsinline', 'preload', 'width', 'height', 'muted', 'loop'],
    source: ['src', 'type'],
    iframe: ['src', 'title', 'width', 'height', 'allowfullscreen', 'loading', 'allow', 'frameborder'],
    div: ['data-youtube-video', 'data-video'],
    th: ['colspan', 'rowspan'], td: ['colspan', 'rowspan'],
    p: ['style'], h2: ['style'], h3: ['style'], h4: ['style'],
  },
  allowedStyles: { '*': { 'text-align': [/^(?:left|right|center|justify)$/] } },
  allowedSchemes: ['https', 'mailto', 'tel'],
  allowedSchemesByTag: { a: ['https', 'http', 'mailto', 'tel'] },
  allowProtocolRelative: false,
  allowedIframeHostnames: YT_HOSTS,
  transformTags: {
    a: (tag, attr) => {
      const href = attr.href || '';
      const out = { href };
      if (attr.title) out.title = attr.title;
      if (/^https?:\/\//.test(href) && !/^https:\/\/cafe448\.com(?:\/|$)/.test(href)) { out.target = '_blank'; out.rel = 'noopener nofollow'; }
      return { tagName: 'a', attribs: out };
    },
    img: (tag, attr) => ({ tagName: 'img', attribs: { ...attr, loading: 'lazy', decoding: 'async' } }),
    video: (tag, attr) => ({ tagName: 'video', attribs: { ...attr, controls: '', playsinline: '', preload: 'metadata' } }),
    iframe: (tag, attr) => {
      // YouTube: luôn dùng tên miền không cookie
      let src = String(attr.src || '');
      try { const u = new URL(src); if (YT_HOSTS.includes(u.hostname)) { u.hostname = 'www.youtube-nocookie.com'; src = u.toString(); } } catch { src = ''; }
      return { tagName: 'iframe', attribs: { src, title: attr.title || 'Video YouTube', loading: 'lazy', allowfullscreen: 'true', allow: 'accelerometer; encrypted-media; gyroscope; picture-in-picture' } };
    },
  },
  exclusiveFilter: f => (f.tag === 'img' || f.tag === 'video' || f.tag === 'source') && f.attribs.src !== undefined && !isSafeSrc(f.attribs.src),
};

const clean = html => sanitizeHtml(String(html || ''), OPTS);
const mdToHtml = md => clean(marked.parse(String(md || '').replace(/^# /gm, '## '), { gfm: true }));
const textOf = html => sanitizeHtml(String(html || ''), { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim();

const TOPIC_LABEL = { cafe: 'Quán', drink: 'Đồ uống', menu: 'Menu', space: 'Không gian', event: 'Sự kiện', life: 'Đời sống', cooking: 'Công thức', other: '' };

// Bài trong /quan-tri (đã đăng, nền tảng web, tới ngày) -> bài blog
function cmsToPost(p, today) {
  if (!p || p.status !== 'published' || p.platform !== 'web' || !p.slug) return null;
  const date = p.publishAt || new Date((p.created || Date.now()) + 7 * 3600e3).toISOString().slice(0, 10);
  if (date > today) return null;
  const html = p.format === 'html' ? clean(p.body) : mdToHtml(p.body);
  const text = textOf(html);
  const desc = p.seoDesc || (text.length > 160 ? text.slice(0, 157).replace(/\s+\S*$/, '') + '…' : text);
  return {
    slug: p.slug, title: p.title, description: desc, date, updated: '', tag: TOPIC_LABEL[p.topic] || '', keywords: p.keywords || '',
    image: p.mediaUrl || '', cover: p.mediaUrl || '', seoTitle: p.seoTitle || '', html, minutes: Math.max(1, Math.round(text.split(' ').length / 200)), source: 'cms',
  };
}

module.exports = { clean, mdToHtml, textOf, cmsToPost, isLocalMedia, TOPIC_LABEL };
