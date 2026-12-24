import { CAFE } from "./data/cafe.js";

// Địa chỉ của từng nhóm món: /menu/tra, /menu/ca-phe… Đã lên Google thì đừng đổi.
const SLUGS = { coffee: "ca-phe", juice: "nuoc-ep", smoothie: "sinh-to", tea: "tra", yogurt: "sua-chua" };

export const BEVERAGE_CATEGORIES = CAFE.menu.map(({ id, title, sub }) => ({
  value: id,
  label: title,
  englishLabel: sub,
  slug: SLUGS[id],
  path: `/menu/${SLUGS[id]}`,
  photo: `menu-${SLUGS[id]}`, // ảnh nhỏ trên thanh nhóm
  headPhoto: `dau-${SLUGS[id]}`, // ảnh đầu trang riêng của nhóm
  storyPhoto: `chuyen-${SLUGS[id]}`, // ảnh cạnh chuyện của nhóm
}));

export const SHOP_CATEGORIES = [
  { value: "coffee-goods", label: "Cà phê hạt" },
  { value: "drinkware", label: "Ly & bình" },
  { value: "coffee-tools", label: "Dụng cụ pha" },
];

export const MENU_CATEGORIES = [...BEVERAGE_CATEGORIES, ...SHOP_CATEGORIES];

export function isShopCategory(value) {
  return SHOP_CATEGORIES.some((category) => category.value === value);
}

export function getMenuCategoryLabel(value) {
  return MENU_CATEGORIES.find((category) => category.value === value)?.label ?? "";
}

export const getMenuCategory = (value) => MENU_CATEGORIES.find((category) => category.value === value);

// Món chưa có ảnh thật dùng hình vẽ, và luôn được ghi rõ là hình minh hoạ. Đường dẫn này nằm trong cơ sở dữ liệu
// nên giữ nguyên tên cũ; khi hiện ra, stockPhotos.js thay bằng ảnh của nhóm.
export function getCategoryIllustration(category) {
  return isShopCategory(category)
    ? "/minh-hoa/nhom-coffee.svg"
    : `/minh-hoa/nhom-${category}.svg`;
}

export function isIllustration(url) {
  return typeof url === "string" && /^(\/photos)?\/minh-hoa\//.test(url);
}
