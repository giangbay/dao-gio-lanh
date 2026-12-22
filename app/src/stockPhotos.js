// Ảnh minh hoạ từ Unsplash. Món chưa có ảnh thật lưu đường dẫn hình vẽ /minh-hoa/<tên>.svg trong cơ sở dữ liệu;
// khi hiện ra, website thay bằng ảnh cùng tên ở /photos/minh-hoa và luôn ghi rõ là ảnh minh hoạ.
import photos from "./stockPhotos.json" with { type: "json" };

const DRAWING = /^\/minh-hoa\/([\w-]+)\.svg$/;
const STOCK_FILE = /^\/photos\/minh-hoa\/([\w-]+)-\d+\.webp$/;

export const STOCK_PHOTOS = Object.fromEntries(
  Object.entries(photos).map(([key, { ratio, widths, alt, by, link }]) => {
    const [across, down] = ratio.split(":").map(Number);
    const width = widths.at(-1);
    return [key, { key, folder: "minh-hoa", widths, width, height: Math.round((width * down) / across), alt, by, link }];
  }),
);

export function stockSrc(key, wanted = 800) {
  const { widths } = STOCK_PHOTOS[key];
  return `/photos/minh-hoa/${key}-${widths.find((width) => width >= wanted) ?? widths.at(-1)}.webp`;
}

/** Ảnh để hiện ra trang: đổi hình vẽ thành ảnh minh hoạ cùng tên, ảnh khác giữ nguyên. */
export function displayImage(url, wanted = 800) {
  const key = DRAWING.exec(url ?? "")?.[1];
  return key && STOCK_PHOTOS[key] ? stockSrc(key, wanted) : url;
}

/** Ảnh minh hoạ ứng với một đường dẫn đang hiện, hoặc undefined nếu là ảnh thật. */
export const stockPhotoOf = (url) => STOCK_PHOTOS[STOCK_FILE.exec(url ?? "")?.[1]];
