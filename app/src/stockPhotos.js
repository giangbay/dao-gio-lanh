// Ảnh minh hoạ từ các kho ảnh cho dùng thương mại (Unsplash, Burst, freestocks, Foodiesfeed). Món chưa có ảnh thật lưu đường dẫn hình vẽ /minh-hoa/<tên>.svg trong cơ sở dữ liệu;
// khi hiện ra, website thay bằng ảnh cùng tên ở /photos/minh-hoa và luôn ghi rõ là ảnh minh hoạ.
import photos from "./stockPhotos.json" with { type: "json" };

const DRAWING = /^\/minh-hoa\/([\w-]+)\.svg$/;
/** Tên hình vẽ của nhóm món trong cơ sở dữ liệu, ứng với ảnh nào ở /photos/minh-hoa. */
export const GROUP_DRAWINGS = {
  "nhom-coffee": "menu-ca-phe",
  "nhom-juice": "menu-nuoc-ep",
  "nhom-smoothie": "menu-sinh-to",
  "nhom-tea": "menu-tra",
  "nhom-yogurt": "menu-sua-chua",
};
const STOCK_FILE = /^\/photos\/minh-hoa\/([\w-]+)-\d+\.webp$/;

export const STOCK_PHOTOS = Object.fromEntries(
  Object.entries(photos).map(([key, { ratio, widths, alt, by, link, source = "Unsplash", tone, slides }]) => {
    const [across, down] = ratio.split(":").map(Number);
    const width = widths.at(-1);
    return [key, { key, folder: "minh-hoa", widths, width, height: Math.round((width * down) / across), alt, by, link, source, tone, slides }];
  }),
);

export function stockSrc(key, wanted = 800) {
  const { widths } = STOCK_PHOTOS[key];
  return `/photos/minh-hoa/${key}-${widths.find((width) => width >= wanted) ?? widths.at(-1)}.webp`;
}

/** Ảnh để hiện ra trang: đổi hình vẽ thành ảnh minh hoạ cùng tên, ảnh khác giữ nguyên. */
export function displayImage(url, wanted = 800) {
  const drawing = DRAWING.exec(url ?? "")?.[1];
  const key = GROUP_DRAWINGS[drawing] ?? drawing;
  return key && STOCK_PHOTOS[key] ? stockSrc(key, wanted) : url;
}

/** Ghi nguồn dưới ảnh: tên tác giả và kho ảnh; kho không ghi tên tác giả thì chỉ ghi tên kho. */
export const creditOf = ({ by, source }) => (by.toLowerCase().startsWith(source.toLowerCase()) ? by : `${by}, ${source}`);

/** Ảnh minh hoạ ứng với một đường dẫn đang hiện, hoặc undefined nếu là ảnh thật. */
export const stockPhotoOf = (url) => STOCK_PHOTOS[STOCK_FILE.exec(url ?? "")?.[1]];
