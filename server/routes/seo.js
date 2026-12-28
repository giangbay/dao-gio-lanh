// sitemap.xml, RSS, robots.txt và các địa chỉ cũ của cafe448.com.
import express from "express";
import { SITE_NAME, SITE_URL } from "../../src/data/cafe.js";
import { getMenuItemPath } from "../../src/menuSlug.js";
import { BEVERAGE_CATEGORIES, isShopCategory } from "../../src/menuCategories.js";
import { INDEXABLE_PAGES } from "../../src/utils/seo.js";
import { hasStory, productGuide } from "../../src/data/productGuides.js";
import { GROUP_DRAWINGS } from "../../src/data/stockPhotos.js";
import { postCards } from "../content/posts.js";
import { asyncRoute } from "../lib/http.js";
import { escapeHtml } from "../services/mailer.js";

// Ngày trang nhóm món và chữ của từng món (productGuides.json) đổi nhiều lần gần nhất. Google dựa vào ngày này để biết
// trang đã khác lần đọc trước mà quay lại. Chỉ đổi khi nội dung thật sự đổi, đừng để tự nhảy theo ngày hôm nay.
const MENU_PAGES_UPDATED = "2026-12-23";

/** Các địa chỉ mời Google lập chỉ mục. Món chưa có phần giới thiệu và cửa hàng chưa có hàng thì chưa. */
export function sitemapEntries(items) {
  const posts = postCards();
  const hasShop = items.some((item) => isShopCategory(item.category));
  return [
    ...INDEXABLE_PAGES.filter((path) => path !== "/shop" || hasShop).map((path) => ({
      path,
      lastmod: path === "/blog" ? posts[0]?.date : undefined,
    })),
    ...BEVERAGE_CATEGORIES.filter(({ value }) => items.some((item) => item.category === value)).map(({ path }) => ({ path, lastmod: MENU_PAGES_UPDATED })),
    ...items.filter(hasStory).map((item) => ({
      path: getMenuItemPath(item),
      lastmod: productGuide(item) ? MENU_PAGES_UPDATED : undefined,
    })),
    ...posts.map((post) => ({ path: `/blog/${post.slug}`, lastmod: post.updated || post.date })),
  ];
}

export function createSeoRouter({ getMenu }) {
  const router = express.Router();

  // Địa chỉ của website trước.
  router.get(["/quan-tri", "/quan-tri.html"], (_request, response) => response.redirect(302, "/admin"));
  // Trang tham số của bản quản trị cũ nằm ở /object; nay ở /admin/object.
  router.get(["/object", "/quan-tri/object"], (_request, response) => response.redirect(302, "/admin/object"));
  router.get(["/dao-gio-lanh", "/index.html"], (_request, response) => response.redirect(301, "/"));
  // Ảnh của nhóm món từng có tên nửa Anh nửa Việt (nhom-tea). Bài đã chia sẻ còn trỏ tới tên cũ.
  router.get(/^\/photos\/minh-hoa\/(nhom-[a-z]+)(-\d+\.webp)$/, (request, response, next) => {
    const name = GROUP_DRAWINGS[request.params[0]];
    if (name) response.redirect(301, `/photos/minh-hoa/${name}${request.params[1]}`);
    else next();
  });
  // Mỗi trang một địa chỉ: bỏ dấu / ở cuối. Gộp các dấu / ở đầu để không chuyển hướng ra trang khác.
  router.get(/.\/+$/, (request, response, next) => {
    if (request.path.startsWith("/api/")) return next();
    const [, query] = request.originalUrl.split("?", 2);
    response.redirect(301, `/${request.path.replace(/^\/+|\/+$/g, "")}${query ? `?${query}` : ""}`);
  });

  router.get("/sitemap.xml", asyncRoute(async (_request, response) => {
    const urls = sitemapEntries(await getMenu()).map(({ path, lastmod }) =>
      `<url><loc>${escapeHtml(SITE_URL + path)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`);
    response.setHeader("Cache-Control", "no-cache");
    response.type("application/xml").send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`,
    );
  }));

  router.get("/blog/rss.xml", (_request, response) => {
    const items = postCards().slice(0, 30).map((post) => {
      const link = escapeHtml(`${SITE_URL}/blog/${post.slug}`);
      const published = new Date(`${post.date}T${post.time ?? "08:00"}:00+07:00`).toUTCString();
      return `<item><title>${escapeHtml(post.title)}</title><link>${link}</link><guid>${link}</guid><pubDate>${published}</pubDate><description>${escapeHtml(post.description)}</description></item>`;
    });
    response.setHeader("Cache-Control", "no-cache");
    response.type("application/rss+xml").send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Blog ${SITE_NAME}</title><link>${SITE_URL}/blog</link><description>Bài viết của ${SITE_NAME}</description><language>vi</language>\n${items.join("\n")}\n</channel></rss>\n`,
    );
  });

  router.get("/robots.txt", (_request, response) => {
    response.type("text/plain").send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /quan-tri\nDisallow: /object\nDisallow: /api/\nSitemap: ${SITE_URL}/sitemap.xml\n`,
    );
  });
  return router;
}
