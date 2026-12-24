// Chữ có sẵn trên trang của từng món, do đội nội dung viết từ menu và bài blog của quán (src/data/productGuides.json).
// Trang quản trị có ghi mô tả hay giới thiệu riêng cho món thì phần đó được dùng trước.
import { getCategoryIllustration, getMenuCategory, isShopCategory } from "../menuCategories.js";
import { slugifyMenuName } from "../menuSlug.js";
import GUIDES from "./productGuides.json" with { type: "json" };
import { STOCK_PHOTOS, stockPhotoOf, stockSrc } from "./stockPhotos.js";

/** Số ảnh thật tối đa cho một món; máy chủ cũng kiểm tra theo số này. */
export const MAX_PHOTOS = 5;

export const productGuide = (item) => GUIDES[slugifyMenuName(item.name)];

/** Món đã có chữ để đọc, do quán viết hoặc có sẵn, thì mới mời Google lập chỉ mục. */
export const hasStory = (item) => Boolean(item.introduction || productGuide(item));

/** Hình minh hoạ của món khi chưa có ảnh thật: hình riêng của món nếu có, không thì hình của nhóm. */
export function itemIllustration({ name, category }) {
  const slug = slugifyMenuName(name);
  return GUIDES[slug] && STOCK_PHOTOS[slug] ? `/minh-hoa/${slug}.svg` : getCategoryIllustration(category);
}

/** Món thêm topping được: đồ uống và sữa chua, trừ hạt hướng dương và đồ mang về của cửa hàng. */
export const takesTopping = (item) => !isShopCategory(item.category) && slugifyMenuName(item.name) !== "huong-duong";

const plain = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

/** Bài viết về món: bài chỉ nói riêng món này lên trước, rồi tới bài nói chung nhiều món; thiếu thì lấy bài có nhắc tên món. */
export function postsAbout(item, posts, limit = 3) {
  const slug = slugifyMenuName(item.name);
  const own = posts.filter((post) => post.items?.includes(slug)).sort((a, b) => a.items.length - b.items.length);
  const name = plain(item.name);
  const named = posts.filter((post) => !own.includes(post) && plain(`${post.title} ${post.description}`).includes(name));
  return [...own, ...named].slice(0, limit);
}

/** Các ảnh để trình chiếu: ảnh quán tải lên, không thì bộ ảnh minh hoạ của món. */
export function productPhotos(item) {
  if (item.galleryImages.length) return item.galleryImages.map(({ url, alt }) => ({ url, alt }));
  const main = stockPhotoOf(item.image);
  if (!main) return [{ url: item.image, alt: item.imageAlt }];
  return [main, ...(main.slides ?? []).map((key) => STOCK_PHOTOS[key])].map((photo) => ({ url: stockSrc(photo.key, 800), alt: photo.alt, credit: photo }));
}

export const productTone = (item) => stockPhotoOf(item.image)?.tone;

/** Món đứng trước và sau trong cùng nhóm, vòng lại khi hết. */
export function productNeighbours(item, items) {
  const group = items.filter((entry) => entry.category === item.category);
  const at = group.findIndex((entry) => entry.id === item.id);
  if (group.length < 3) return [];
  return [group.at(at - 1), group[(at + 1) % group.length]];
}

/** skip: món đã hiện ở chỗ khác trên trang (món trước, món sau), để không món nào hiện hai lần. */
export function similarProducts(item, items, skip = []) {
  const guide = productGuide(item);
  const bySlug = (slug) => items.find((entry) => slugifyMenuName(entry.name) === slug);
  const chosen = (guide?.similar ?? []).map(bySlug).filter((entry) => entry && !skip.includes(entry));
  const group = items.filter((entry) => entry.category === item.category && entry.id !== item.id && !skip.includes(entry));
  return chosen.length
    ? { title: guide.similarTitle, items: chosen }
    : { title: `Cùng nhóm ${getMenuCategory(item.category)?.label.toLowerCase() ?? "món"}`, items: group.slice(0, 3) };
}
