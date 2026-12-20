// Bản render phía máy chủ: build ra ../ssr/render.mjs (gói kèm React, không cần cài gì thêm trên máy chủ).
// prerender.mjs dùng lúc build; server.js dùng lúc chạy để ghép thêm bài đăng từ /quan-tri.
import { renderToString } from 'react-dom/server';
import App from './App.jsx';
import { route, headHtml, jsonForScript, sitemapXml, robotsTxt, rssXml } from './seo.js';

export { sitemapXml, robotsTxt, rssXml };

// template: index.html của bản build client (có sẵn đường dẫn JS/CSS). extraHead: thẻ tải trước font.
export function renderPage(template, extraHead, path, posts) {
  const r = route(path, posts);
  const html = template
    .replace('<!--HEAD-->', headHtml({ ...r.head, extra: [extraHead, r.head.extra].filter(Boolean).join('\n') }))
    .replace('<!--APP-->', renderToString(<App page={r.page} props={r.props} />))
    .replace('<!--DATA-->', `<script id="page-data" type="application/json">${jsonForScript({ page: r.page, props: r.props })}</script>`);
  return { status: r.status || 200, html, page: r.page };
}
