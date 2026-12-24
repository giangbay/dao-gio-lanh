import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { CAFE, HOURS_LABEL, PHONE, SITE_NAME } from "../../src/data/cafe.js";
import { getCategoryIllustration } from "../../src/menuCategories.js";
import { slugifyMenuName } from "../../src/menuSlug.js";
import { APP_ROOT } from "../lib/paths.js";

/** Đổi menu trong cafe-data.json (giá tính theo nghìn đồng) thành các dòng của bảng menu_items. */
export function buildSeedMenu(cafe = CAFE) {
  return cafe.menu.flatMap((group) =>
    group.items.map(([name, thousands, englishName]) => {
      const drawing = `/minh-hoa/${slugifyMenuName(name)}.svg`;
      return {
        name,
        englishName,
        category: group.id,
        price: thousands * 1000,
        image: existsSync(resolve(APP_ROOT, "public", `.${drawing}`))
          ? drawing
          : getCategoryIllustration(group.id),
        imageAlt: `Hình minh hoạ ${name}`,
      };
    }),
  );
}

export const CAFE_LOCATION = {
  name: SITE_NAME,
  address: CAFE.address.street,
  city: `${CAFE.address.district}, ${CAFE.address.city}`,
  phone: PHONE.replace(/\D/g, ""),
  openingHours: `Mỗi ngày · ${HOURS_LABEL}`,
  amenities: [
    "Quầy bar chữ U ở tầng 1",
    "Sofa và bàn dài cho nhóm ở tầng 2",
    "Ban công nhìn xuống phố Tây Sơn",
  ],
};
