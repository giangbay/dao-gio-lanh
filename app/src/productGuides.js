// Phần giới thiệu mặc định của từng món, viết lại từ các bài blog của quán. Trang quản trị có ghi mô tả hay
// giới thiệu riêng cho món thì phần đó được dùng trước.
// Đang làm mẫu một món; duyệt xong sẽ viết cho các món còn lại.
import { getMenuCategory } from "./menuCategories.js";
import { slugifyMenuName } from "./menuSlug.js";
import { STOCK_PHOTOS, stockPhotoOf, stockSrc } from "./stockPhotos.js";

const GUIDES = {
  "nuoc-ep-chanh-leo": {
    lead: "Chua thanh, thơm, uống vào thấy tỉnh. Hợp khi bạn muốn một ly mát mà không bị no.",
    similarTitle: "Cũng chua thanh",
    similar: ["nuoc-ep-cam", "nuoc-ep-buoi", "nuoc-ep-dua"],
    about: [
      ["Vị ra sao", "Chanh leo thuộc nhóm nước ép chua thanh của quán, cùng với cam, bưởi và dứa. Đây thường là những loại quả uống vào thấy tỉnh nhất."],
      ["Hợp lúc nào", "Nước ép loãng và thanh nên uống nhanh, không bị no. Đi cùng người uống cà phê, bạn vẫn có một ly đúng vị mình."],
      ["Muốn đặc hơn", "Sinh tố xay cả thịt quả nên đặc và no hơn. Thích vị chua ngọt, bạn thử sinh tố dâu hoặc sinh tố việt quất."],
    ],
  },
};

export const productGuide = (item) => GUIDES[slugifyMenuName(item.name)];

/** Món đã có chữ để đọc, do quán viết hoặc có sẵn, thì mới mời Google lập chỉ mục. */
export const hasStory = (item) => Boolean(item.introduction || productGuide(item));

/** Các ảnh để trình chiếu: ảnh quán tải lên, không thì bộ ảnh minh hoạ của món. */
export function productPhotos(item) {
  if (item.galleryImages.length) return item.galleryImages.map(({ url, alt }) => ({ url, alt }));
  const main = stockPhotoOf(item.image);
  if (!main) return [{ url: item.image, alt: item.imageAlt }];
  return [main, ...(main.slides ?? []).map((key) => STOCK_PHOTOS[key])].map((photo) => ({ url: stockSrc(photo.key, 1200), alt: photo.alt, credit: photo }));
}

export const productTone = (item) => stockPhotoOf(item.image)?.tone;

/** Món đứng trước và sau trong cùng nhóm, vòng lại khi hết. */
export function productNeighbours(item, items) {
  const group = items.filter((entry) => entry.category === item.category);
  const at = group.findIndex((entry) => entry.id === item.id);
  if (group.length < 3) return [];
  return [group.at(at - 1), group[(at + 1) % group.length]];
}

export function similarProducts(item, items) {
  const guide = productGuide(item);
  const bySlug = (slug) => items.find((entry) => slugifyMenuName(entry.name) === slug);
  const chosen = (guide?.similar ?? []).map(bySlug).filter(Boolean);
  const group = items.filter((entry) => entry.category === item.category && entry.id !== item.id);
  return chosen.length
    ? { title: guide.similarTitle, items: chosen }
    : { title: `Cùng nhóm ${getMenuCategory(item.category)?.label.toLowerCase() ?? "món"}`, items: group.slice(0, 3) };
}
