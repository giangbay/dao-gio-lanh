import { CAFE } from "./cafe.js";

export const BEVERAGE_CATEGORIES = CAFE.menu.map(({ id, title, sub }) => ({
  value: id,
  label: title,
  englishLabel: sub,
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

// Món chưa có ảnh thật dùng hình vẽ, và luôn được ghi rõ là hình minh hoạ.
export function getCategoryIllustration(category) {
  return isShopCategory(category)
    ? "/minh-hoa/nhom-coffee.svg"
    : `/minh-hoa/nhom-${category}.svg`;
}

export function isIllustration(url) {
  return typeof url === "string" && /^(\/photos)?\/minh-hoa\//.test(url);
}
