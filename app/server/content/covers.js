// Ảnh bìa cho bài không khai báo cover: ảnh thật của quán hoặc hình vẽ theo chủ đề.
import { STOCK_PHOTOS, stockSrc } from "../../src/stockPhotos.js";
import { slugify } from "./text.js";

const photo = (name, alt) => ({ cover: `/photos/web/${name}-800.webp`, coverAlt: alt });
const stock = (key) => ({ cover: stockSrc(key, 800), coverAlt: STOCK_PHOTOS[key].alt });
// Luật đứng trước được dùng trước. Bài về quán dùng ảnh thật, bài về đồ uống dùng ảnh minh hoạ.
const RULES = [
  [/khong-gian|cho-ngoi|tang-2/, photo("tang-2", "Tầng 2 của Cafe 448 với tường gạch và cây hoa đào")],
  [/o-dau|duong-den|dia-chi/, photo("mat-tien", "Mặt tiền Cafe 448 ở số 448 Tây Sơn")],
  [/menu-bang-gia/, photo("quay-pha-che", "Quầy pha chế ở tầng 1 Cafe 448")],
  [/nhom|di-dong-nguoi/, stock("ban-ca-phe")],
  [/caffeine|buoi-toi/, stock("coc-am")],
  [/duoi-|tro-xuong|gia-re/, stock("nuoc-mua-he")],
  [/coldbrew|cold-brew/, stock("u-lanh")],
  [/sinh-to/, stock("nhom-smoothie")],
  [/nuoc-ep|nuoc-dua|nuoc-chanh/, stock("hai-ly-nuoc-ep")],
  [/sua-chua|huong-duong/, stock("hat-huong-duong")],
  [/tra-gung|tra-hoa-cuc|ngay-lanh/, stock("tra-gung-chanh")],
  [/(^|-)tra-/, stock("khay-tra")],
  [/uong-gi|theo-gio|buoi-sang/, stock("tach-buoi-sang")],
  [/ca-phe|bac-xiu/, stock("hai-ly-ca-phe")],
  [/menu|bang-gia|do-uong/, stock("nhom-tea")],
];
const FALLBACK = photo("quay-bar", "Quầy bar ở tầng 1 Cafe 448");

export function coverFor({ cover, title, slug, tag }) {
  if (cover) return { cover, coverAlt: title };
  const haystack = `${slug} ${slugify(tag || "")}`;
  return RULES.find(([pattern]) => pattern.test(haystack))?.[1] ?? FALLBACK;
}
