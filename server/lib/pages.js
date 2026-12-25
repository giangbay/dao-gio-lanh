// Trang HTML cho người đọc và máy tìm kiếm: máy chủ dựng sẵn nội dung, trình duyệt nối tiếp từ đó.
import { resolve } from "node:path";
import express from "express";
import { keepAssets } from "./assets.js";
import { BUILD_DIR, loadBuild } from "./build.js";
import { postCards, postDetail } from "../content/posts.js";
import { asyncRoute } from "./http.js";
import { APP_ROOT, ASSETS_DIR } from "./paths.js";

const CACHE_MS = 30_000;
const PRIVATE_PAGES = /^\/(?:admin|login|reset-password|ho-so|chat|shifts|orders|payroll|dat-mon|hoa-don|tai-ban)(?:\/|$)/;
// Thêm vào màn hình chính như một ứng dụng: máy tính bảng ở quán mở màn hình gọi món, nhân viên mở khu quản lý.
const manifestOf = (path) => (/^\/(hoa-don|tai-ban)/.test(path) ? null : path === "/dat-mon" ? "/goi-mon.webmanifest" : "/quan-ly.webmanifest");
// Dữ liệu từng trang cần, theo đường dẫn API mà trang đó gọi.
const PAGE_DATA = {
  "/": ["/menu", "/blog"],
  "/menu": ["/menu"],
  "/shop": ["/menu"],
  "/story": ["/menu"],
  "/visit": ["/menu"],
  "/blog": ["/blog"],
};

export async function createPages({ getMenu, getSite }) {
  const { template, renderHead, renderData, renderApp, groupOfPath, pageMeta, menuItemMeta, postMeta, notFoundMeta, getMenuItemPath } =
    await loadBuild();
  const loaders = { "/menu": getMenu, "/blog": postCards };
  const cache = new Map();

  async function describe(path) {
    const data = { "/site": await getSite() };
    if (groupOfPath(path)) {
      Object.assign(data, { "/menu": await getMenu(), "/blog": postCards() });
      const meta = pageMeta(path, data);
      return { status: meta.noindex ? 404 : 200, meta, data };
    }
    const slug = /^\/(menu|shop|blog)\/([^/]+)$/.exec(path);
    if (slug?.[1] === "blog") {
      const detail = postDetail(slug[2]);
      if (!detail) return { status: 404, meta: notFoundMeta(path), data };
      return { status: 200, meta: postMeta(detail.post), data: { ...data, [path]: detail, "/menu": await getMenu() } };
    }
    if (slug) {
      data["/menu"] = await getMenu();
      const item = data["/menu"].find((entry) => getMenuItemPath(entry).split("/").at(-1) === slug[2]);
      if (!item) return { status: 404, meta: notFoundMeta(path), data };
      if (getMenuItemPath(item) !== path) return { redirect: getMenuItemPath(item) };
      data["/blog"] = postCards();
      return { status: 200, meta: menuItemMeta(item), data };
    }
    for (const resource of PAGE_DATA[path] ?? []) data[resource] = await loaders[resource]();
    const meta = pageMeta(path, data);
    const isKnown = PAGE_DATA[path] || !meta.title.startsWith("Không tìm thấy");
    return { status: isKnown ? 200 : 404, meta, data };
  }

  const fill = (meta, app, data) =>
    template
      .replace(/<!--head-->[\s\S]*?<!--\/head-->/, () => renderHead(meta))
      .replace("<!--app-->", () => app)
      .replace("<!--data-->", () => data);

  async function build(path) {
    const { redirect, status, meta, data } = await describe(path);
    return redirect ? { redirect } : { status, html: fill(meta, renderApp(path, data), renderData(data)) };
  }

  async function getPage(path) {
    const hit = cache.get(path);
    if (hit && hit.expires > Date.now()) return hit.page;
    const page = await build(path);
    // Không giữ trang 404: ai đó quét địa chỉ lung tung thì bộ nhớ không phình ra.
    if (page.status === 200) cache.set(path, { page, expires: Date.now() + CACHE_MS });
    return page;
  }

  const router = express.Router();
  const built = resolve(BUILD_DIR, "client/assets");
  const forever = { immutable: true, maxAge: "1y", index: false, redirect: false };
  const kept = keepAssets(built, ASSETS_DIR);
  if (kept) router.use("/assets", express.static(kept, forever));
  router.use("/assets", express.static(built, forever), (_request, response) => {
    // File của bản đã quá cũ: trả 404 thay vì trang HTML để trình duyệt không nhớ nhầm.
    response.status(404).end();
  });
  router.use(express.static(resolve(APP_ROOT, "public"), { index: false, maxAge: "1d", redirect: false }));
  router.get("*", asyncRoute(async (request, response) => {
    const { path } = request;
    // index.html luôn được hỏi lại để người dùng nhận bản mới ngay.
    response.setHeader("Cache-Control", "no-cache");
    if (PRIVATE_PAGES.test(path)) {
      response.setHeader("X-Robots-Tag", "noindex");
      const manifest = manifestOf(path);
      const html = fill(pageMeta(path) ?? notFoundMeta(path), "", "");
      response.type("html").send(manifest ? html.replace("</head>", `<link rel="manifest" href="${manifest}" /></head>`) : html);
      return;
    }
    const page = await getPage(path);
    if (page.redirect) response.redirect(301, page.redirect);
    else response.status(page.status).type("html").send(page.html);
  }));
  return { router, clearCache: () => cache.clear() };
}
