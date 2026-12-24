// Dàn trang bài viết theo kiểu tạp chí: chọn khuôn, chia bài theo đề mục, xếp câu trích, ảnh và món vào từng phần.
import { slugifyMenuName } from "../menuSlug.js";
import { PHOTOS } from "../photos.js";
import { STOCK_PHOTOS, stockPhotoOf } from "../data/stockPhotos.js";

const VOID_TAGS = new Set(["br", "hr", "img", "source"]);
const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };
export const textOf = (html) =>
  html.replace(/<[^>]+>/g, " ").replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (code) => ENTITIES[code]).replace(/\s+/g, " ").trim();

const SOURCES = /^nguồn tham khảo/i;
/** Phần dặn ai nên uống ít, ai nên hỏi bác sĩ: được đặt trong khung riêng để không bị đọc lướt. */
const CARE = /(?:uống|ăn) ít|hỏi bác sĩ|cẩn thận|thận trọng|cân nhắc|để ý|cần lưu ý|mốc thấp hơn|không nên ăn/i;

/** Vị trí các đề mục lớn. Chỉ tính đề mục nằm ngoài cùng, để không cắt đôi một khung hay một trích dẫn. */
function headingPositions(html) {
  const positions = [];
  let depth = 0;
  for (const match of html.matchAll(/<(\/?)([a-z][a-z0-9]*)\b[^>]*>/gi)) {
    const name = match[2].toLowerCase();
    if (match[1]) depth -= 1;
    else if (!VOID_TAGS.has(name)) {
      if (depth === 0 && name === "h2") positions.push(match.index);
      depth += 1;
    }
  }
  return positions;
}

const wrapTables = (html) => html.replaceAll("<table", '<div class="prose-table" tabindex="0" role="group" aria-label="Bảng"><table').replaceAll("</table>", "</table></div>");

/** Chia bài thành phần mở đầu và các phần theo đề mục. html đã được máy chủ lọc, thẻ luôn đóng đủ. */
export function splitArticle(html) {
  const cuts = headingPositions(html);
  const used = new Set();
  const sections = cuts.map((start, index) => {
    const chunk = html.slice(start, cuts[index + 1] ?? html.length);
    const title = textOf(chunk.slice(0, chunk.indexOf("</h2>")));
    const base = `muc-${slugifyMenuName(title) || index + 1}`;
    let id = base;
    for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`;
    used.add(id);
    return {
      id,
      title,
      text: textOf(chunk),
      isSources: SOURCES.test(title),
      isCare: CARE.test(title),
      isWide: chunk.includes("<table"),
      html: wrapTables(chunk.replace(/^<h2\b/, `<h2 id="${id}"`)),
    };
  });
  return { lead: wrapTables(html.slice(0, cuts[0] ?? html.length)).trim(), sections };
}

/** Ảnh thật cho bài về quán: ảnh thứ hai ở đầu bài, và ảnh đặt cạnh đúng phần đang nói tới (theo số thứ tự phần). */
const SHOP_PHOTOS = {
  "cafe-448-tay-son-o-dau": { second: "bien-hieu", beside: { 2: "may-xay", 3: "tang-1" } },
  "khong-gian-cafe-448-tay-son": { second: "tang-1", beside: { 0: "quay-bar", 1: "sofa" } },
  "menu-bang-gia-cafe-448": { second: "may-xay", beside: { 5: "quay-bar" } },
};
export const shopPhoto = (key) => Object.values(PHOTOS).find((photo) => photo.key === key);
export const shopPhotosOf = (slug) => SHOP_PHOTOS[slug] ?? { beside: {} };

/**
 * Ba khuôn đầu bài:
 * - "quan": bài có ảnh thật của quán, nền đêm, ảnh đứng.
 * - "mon": bài nói về đúng một món, ảnh lớn nằm cạnh tiêu đề.
 * - "cam-nang": bài so sánh, hướng dẫn nhiều món, tiêu đề chạy rộng rồi tới ảnh ngang.
 */
export function layoutOf(post) {
  if (post.cover && !stockPhotoOf(post.cover)) return "quan";
  return post.items?.length === 1 ? "mon" : "cam-nang";
}

/**
 * Xếp ảnh và câu trích vào bài. Mỗi bài có ít nhất ba ảnh: ảnh đầu bài, một ảnh đứng cạnh đoạn chữ, một ảnh ngang giữa bài.
 * Phần có bảng cần cả bề ngang nên không đặt ảnh cạnh chữ.
 */
export function arrange(post, { sections }) {
  const body = sections.filter((section) => !section.isSources);
  const beside = shopPhotosOf(post.slug).beside;
  const wide = STOCK_PHOTOS[`giua-${post.slug}`];
  const small = STOCK_PHOTOS[`them-${post.slug}`];
  const isPlain = (index) => body[index] && !body[index].isCare && !beside[index];

  // Ảnh ngang đứng trước một phần ở khoảng giữa bài, tránh dính vào bảng ngay trên hoặc dưới nó.
  const middle = Math.max(1, Math.round(body.length / 2));
  const wideAt = wide && body.length > 1
    ? [middle, middle + 1, middle - 1].find((index) => index > 0 && body[index] && !body[index].isWide && !body[index - 1].isWide) ?? Math.min(middle, body.length - 1)
    : undefined;
  // Ảnh đứng nằm cạnh phần đủ chữ để ôm lấy ảnh, ưu tiên phần đầu bài và không sát ảnh ngang.
  const roomy = body.map((section, index) => index).filter((index) => isPlain(index) && !body[index].isWide);
  const smallAt = small
    ? roomy.find((index) => body[index].text.length > 420 && index !== wideAt) ?? roomy.toSorted((a, b) => body[b].text.length - body[a].text.length)[0] ?? 0
    : undefined;
  // Câu trích đứng ngay sau phần có câu đó.
  const quoted = post.quote ? body.findIndex((section) => section.text.includes(post.quote)) : -1;
  const quoteAt = !post.quote ? undefined : quoted < 0 ? 0 : quoted;
  return { beside, quoteAt, wide: wideAt === undefined ? undefined : wide, wideAt, small, smallAt };
}
