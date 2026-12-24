import { STOCK_PHOTOS, stockPhotoOf, stockSrc } from "../../data/stockPhotos.js";
import { focusStyle } from "../../utils/photoFocus.js";

const srcSet = ({ key, widths }) => widths.map((width) => `${stockSrc(key, width)} ${width}w`).join(", ");

/** Ảnh minh hoạ theo tên trong src/data/stockPhotos.json. */
export function StockPhoto({ name, alt, sizes = "(max-width: 760px) 100vw, 50vw", loading = "lazy", style, ...rest }) {
  const photo = STOCK_PHOTOS[name];
  return (
    <img
      src={stockSrc(name, 800)}
      srcSet={srcSet(photo)}
      sizes={sizes}
      width={photo.width}
      height={photo.height}
      alt={alt ?? photo.alt}
      loading={loading}
      decoding="async"
      style={{ ...focusStyle(stockSrc(name)), ...style }}
      {...rest}
    />
  );
}

/** Ảnh của một món: ảnh thật quán tải lên, hoặc ảnh minh hoạ với nhiều cỡ để tải nhanh. */
export function DrinkPhoto({ item, sizes = "(max-width: 760px) 50vw, 280px", loading = "lazy", style, ...rest }) {
  const photo = stockPhotoOf(item.image);
  return (
    <img
      src={item.image}
      {...(photo ? { srcSet: srcSet(photo), sizes } : {})}
      width="800"
      height="1000"
      alt={item.imageAlt}
      loading={loading}
      decoding="async"
      style={{ ...focusStyle(item.image), ...style }}
      {...rest}
    />
  );
}
