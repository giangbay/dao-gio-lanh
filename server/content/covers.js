// Ảnh bìa cho bài không khai báo cover: ảnh thật của quán hoặc hình vẽ theo chủ đề.
import { STOCK_PHOTOS, stockSrc } from "../../src/data/stockPhotos.js";
import { slugify } from "./text.js";

const photo = (name, alt) => ({ cover: `/photos/web/${name}-800.webp`, coverAlt: alt });
const stock = (key) => ({ cover: stockSrc(key, 800), coverAlt: STOCK_PHOTOS[key].alt });
// Luật đứng trước được dùng trước. Bài về quán dùng ảnh thật, bài về đồ uống dùng ảnh minh hoạ.
// Mỗi luật có vài ảnh: bài sau lấy ảnh chưa bài nào dùng, để danh sách bài viết không lặp hình.
const RULES = [
  [/khong-gian|cho-ngoi|tang-2/, [photo("tang-2", "Tầng 2 của Cafe 448 với tường gạch và cây hoa đào"), photo("sofa", "Sofa xanh ở tầng 2 Cafe 448"), photo("hoa-dao", "Cây hoa đào giữa tầng 2 Cafe 448")]],
  [/o-dau|duong-den|dia-chi/, [photo("mat-tien", "Mặt tiền Cafe 448 ở số 448 Tây Sơn"), photo("bien-hieu", "Biển hiệu Cafe 448 Tây Sơn sáng đèn")]],
  [/menu-bang-gia/, [photo("quay-pha-che", "Quầy pha chế ở tầng 1 Cafe 448"), photo("may-xay", "Máy xay cà phê trên quầy bar Cafe 448")]],
  [/nhom|di-dong-nguoi/, [stock("ban-ca-phe"), stock("hen-nhau-o-quan")]],
  [/caffeine|buoi-toi/, [stock("coc-am"), stock("tra-do-am-tay")]],
  [/duoi-|tro-xuong|gia-re/, [stock("nuoc-mua-he"), stock("cam-chanh-cat-lat")]],
  [/coldbrew|cold-brew/, [stock("u-lanh"), stock("pha-ca-phe-loc")]],
  [/sinh-to/, [stock("ba-ly-xay"), stock("sinh-to-viet-quat-tuoi")]],
  [/nuoc-ep|nuoc-dua|nuoc-chanh/, [stock("hai-ly-nuoc-ep"), stock("ly-nuoc-vang-ban-go"), stock("cam-chanh-cat-lat")]],
  [/sua-chua|huong-duong/, [stock("hat-huong-duong"), stock("sua-chua-va-tao")]],
  [/tra-gung|tra-hoa-cuc|ngay-lanh/, [stock("tra-gung-chanh"), stock("tra-do-am-tay"), stock("rot-tra-nong")]],
  [/(^|-)tra-/, [stock("khay-tra"), stock("rot-tra-nong"), stock("hu-tra-kho")]],
  [/uong-gi|theo-gio|buoi-sang/, [stock("tach-buoi-sang"), stock("ca-phe-va-banh")]],
  [/^ca-phe-muoi-la|kem/, [stock("ca-phe-kem-ly-nho")]],
  [/^bac-xiu/, [stock("ca-phe-va-banh"), stock("ca-phe-kem-ly-nho")]],
  [/ca-phe|bac-xiu/, [stock("hai-ly-ca-phe"), stock("pha-ca-phe-loc"), stock("ca-phe-kem-ly-nho"), stock("ca-phe-va-banh")]],
  [/menu|bang-gia|do-uong/, [stock("hen-nhau-o-quan"), stock("nuoc-mua-he")]],
];
const ANY = [photo("quay-bar", "Quầy bar ở tầng 1 Cafe 448"), ...RULES.flatMap(([, covers]) => covers)];

/** Chia ảnh bìa cho mọi bài, bài cũ chọn trước nên bài mới không làm đổi ảnh của bài đã đăng. */
export function assignCovers(posts) {
  const used = new Set(posts.map(({ cover }) => cover).filter(Boolean));
  const covers = new Map();
  for (const post of [...posts].sort((a, b) => a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug))) {
    if (post.cover) {
      covers.set(post.slug, { cover: post.cover, coverAlt: post.title });
      continue;
    }
    // Bài có ảnh chọn riêng: khai báo tên "bia-<đường dẫn bài>" trong src/data/stockPhotos.json.
    if (STOCK_PHOTOS[`bia-${post.slug}`]) {
      covers.set(post.slug, stock(`bia-${post.slug}`));
      continue;
    }
    const haystack = `${post.slug} ${slugify(post.tag || "")}`;
    const fitting = RULES.find(([pattern]) => pattern.test(haystack))?.[1] ?? [];
    const chosen = [...fitting, ...ANY].find(({ cover }) => !used.has(cover)) ?? fitting[0] ?? ANY[0];
    used.add(chosen.cover);
    covers.set(post.slug, chosen);
  }
  return covers;
}
