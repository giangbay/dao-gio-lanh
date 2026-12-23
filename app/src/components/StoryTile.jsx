import { Link } from "react-router-dom";
import { shopPhoto } from "../article.js";
import { formatDate } from "../format.js";
import { photoSrcSet } from "../photos.js";
import { stockPhotoOf, stockSrc } from "../stockPhotos.js";

const srcSetOf = (cover) => {
  const stock = stockPhotoOf(cover);
  if (stock) return stock.widths.map((width) => `${stockSrc(stock.key, width)} ${width}w`).join(", ");
  const shop = shopPhoto(/^\/photos\/web\/([\w-]+)-\d+\.webp$/.exec(cover)?.[1]);
  return shop ? photoSrcSet(shop) : undefined;
};

const SIZES = {
  lead: "(max-width: 860px) 100vw, 860px",
  tall: "(max-width: 860px) 100vw, 560px",
  mid: "(max-width: 700px) 100vw, 340px",
  side: "(max-width: 700px) 34vw, 160px",
};

/**
 * Một bài trong trang tạp chí. size: "lead" bài chính, "tall" ảnh đứng, "mid" ảnh trên chữ dưới,
 * "side" ảnh nhỏ bên trái, "text" chỉ có chữ.
 */
export default function StoryTile({ post, size = "mid", headingLevel: Heading = "h3", eager = false, showTag = false }) {
  const isBig = size === "lead" || size === "tall";
  return (
    <article className={`tile is-${size}`}>
      {size !== "text" && (
        <div className="tile-photo">
          <img src={post.cover} srcSet={srcSetOf(post.cover)} sizes={SIZES[size]} alt={post.coverAlt} width="800" height="534"
            loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async" />
        </div>
      )}
      <div className="tile-copy">
        <Heading><Link to={`/blog/${post.slug}`}>{post.title}</Link></Heading>
        {isBig && <p>{post.description}</p>}
        {size !== "text" && (
          <small>
            {showTag && post.tag && <span>{post.tag}</span>}
            {isBig && <time dateTime={post.date}>{formatDate(post.date)}</time>}
            {post.minutes ? <span>{post.minutes} phút đọc</span> : null}
          </small>
        )}
      </div>
    </article>
  );
}
