// Dựng HTML trên máy chủ. Được đóng gói thành build/server/entry-server.js.
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import Root from "./Root.jsx";

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ESCAPES[character]);
/** JSON đặt trong thẻ <script>: không để "</script>" hay "<!--" trong dữ liệu đóng thẻ. */
const safeJson = (value) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

export { cafeLd, groupOfPath, INDEXABLE_PAGES, menuItemMeta, notFoundMeta, pageMeta, postMeta } from "./utils/seo.js";
export { getMenuItemPath } from "./menuSlug.js";

export function renderHead(meta) {
  const tag = (key, name, content) => `<meta ${key}="${name}" content="${escapeHtml(content)}" />`;
  return [
    `<title>${escapeHtml(meta.title)}</title>`,
    tag("name", "description", meta.description),
    tag("name", "robots", meta.noindex ? "noindex, follow" : "index, follow, max-image-preview:large"),
    `<link rel="canonical" href="${escapeHtml(meta.url)}" />`,
    tag("property", "og:site_name", "Cafe 448"),
    tag("property", "og:locale", "vi_VN"),
    tag("property", "og:type", meta.type),
    tag("property", "og:title", meta.title),
    tag("property", "og:description", meta.description),
    tag("property", "og:url", meta.url),
    tag("property", "og:image", meta.image),
    tag("name", "twitter:card", "summary_large_image"),
    ...meta.ld.map((block) => `<script type="application/ld+json">${safeJson(block)}</script>`),
  ].join("\n    ");
}

export const renderData = (data) =>
  `<script type="application/json" id="initial-data">${safeJson(data)}</script>`;

export const renderApp = (path, data) =>
  renderToString(
    <StaticRouter location={path}>
      <Root data={data} />
    </StaticRouter>,
  );
