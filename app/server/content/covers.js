// Ảnh bìa cho bài không khai báo cover: ảnh thật của quán hoặc hình vẽ theo chủ đề.
import { getCategoryIllustration } from "../../src/menuCategories.js";
import { slugify } from "./text.js";

const photo = (name, alt) => ({ cover: `/photos/web/${name}-800.webp`, coverAlt: alt });
const drawing = (category, alt) => ({ cover: getCategoryIllustration(category), coverAlt: `Hình minh hoạ: ${alt}` });
const RULES = [
  [/khong-gian|cho-ngoi|tang-2/, photo("tang-2", "Tầng 2 của Cafe 448 với tường gạch và cây hoa đào")],
  [/o-dau|duong-den|dia-chi/, photo("mat-tien", "Mặt tiền Cafe 448 ở số 448 Tây Sơn")],
  [/nhom|di-dong-nguoi/, photo("sofa", "Sofa và bàn gỗ ở tầng 2 Cafe 448")],
  [/sinh-to/, drawing("smoothie", "ly sinh tố")],
  [/nuoc-ep|nuoc-dua|nuoc-chanh/, drawing("juice", "ly nước ép")],
  [/sua-chua|huong-duong/, drawing("yogurt", "bát sữa chua")],
  [/(^|-)tra-|caffeine/, drawing("tea", "ly trà")],
  [/ca-phe|coldbrew|cold-brew|bac-xiu/, drawing("coffee", "tách cà phê")],
  [/menu|bang-gia|uong-gi|do-uong/, photo("quay-pha-che", "Quầy pha chế ở tầng 1 Cafe 448")],
];
const FALLBACK = photo("quay-bar", "Quầy bar ở tầng 1 Cafe 448");

export function coverFor({ cover, title, slug, tag }) {
  if (cover) return { cover, coverAlt: title };
  const haystack = `${slug} ${slugify(tag || "")}`;
  return RULES.find(([pattern]) => pattern.test(haystack))?.[1] ?? FALLBACK;
}
